import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { fetchCurrentAdminAccess } from "@/lib/security";
import type { Session, User } from "@supabase/supabase-js";

export type AppRole = "admin" | "teacher" | "student";

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  role: AppRole | null;
  displayName: string;
  canAccessAdmin: boolean;
  adminAccessLoading: boolean;
  adminAccessMessage: string;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
    role: "student" | "teacher",
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ROLE_PRIORITY: AppRole[] = ["admin", "teacher", "student"];

// Supabase RPC bootstrap type
type AccountBootstrapRow = {
  display_name: string | null;
  role: AppRole | null;
};

const accountBootstrap = supabase as typeof supabase & {
  rpc: (fn: "ensure_user_account") => Promise<{
    data: AccountBootstrapRow[] | null;
    error: { message?: string } | null;
  }>;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [canAccessAdmin, setCanAccessAdmin] = useState(false);
  const [adminAccessLoading, setAdminAccessLoading] = useState(false);
  const [adminAccessMessage, setAdminAccessMessage] = useState("");
  const [loading, setLoading] = useState(true);

  // Deduplication ref: tracks which userId is currently being loaded
  // so that concurrent auth events don't trigger parallel DB calls
  const loadingForUserId = useRef<string | null>(null);

  useEffect(() => {
    // Register listener BEFORE getSession (Supabase best practice).
    // onAuthStateChange fires INITIAL_SESSION asynchronously — we use
    // getSession() only to set loading=false if there is no session at all.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);

      if (!newSession) {
        setRole(null);
        setDisplayName("");
        setCanAccessAdmin(false);
        setAdminAccessLoading(false);
        setAdminAccessMessage("");
        setLoading(false);
        loadingForUserId.current = null;
        return;
      }

      // ── Deduplication guard ───────────────────────────────────────────────
      // onAuthStateChange can fire multiple times for the same user (e.g.
      // INITIAL_SESSION then TOKEN_REFRESHED). Only allow one concurrent load.
      if (loadingForUserId.current === newSession.user.id) return;

      setLoading(true);
      loadingForUserId.current = newSession.user.id;

      // Defer to avoid Supabase auth deadlock on same-tick DB queries
      setTimeout(() => {
        void loadRoleAndProfile(newSession.user).finally(() => {
          setLoading(false);
          loadingForUserId.current = null;
        });
      }, 0);
    });

    // getSession() is called purely so we can turn off the loading spinner
    // immediately when there is no existing session. The INITIAL_SESSION event
    // from onAuthStateChange handles the "session exists" path.
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        setLoading(false);
      }
      // If data.session exists, INITIAL_SESSION event above handles it.
    });

    return () => sub.subscription.unsubscribe();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadRoleAndProfile(authUser: User) {
    try {
      // Server-side bootstrap: creates missing profile/role but never downgrades
      // an existing teacher/admin. It returns the resolved role through a
      // SECURITY DEFINER RPC, so auth does not depend on frontend RLS reads.
      const { data, error } = await accountBootstrap.rpc("ensure_user_account");
      if (error) throw error;

      const account = data?.[0];
      if (account?.display_name) {
        setDisplayName(account.display_name);
      } else {
        setDisplayName(pickDisplayName(authUser));
      }

      const resolvedRole =
        account?.role && ROLE_PRIORITY.includes(account.role) ? account.role : "student";

      if (account?.role && ROLE_PRIORITY.includes(account.role)) {
        setRole(resolvedRole);
      } else {
        setRole("student");
      }

      await refreshAdminAccess(authUser, resolvedRole);
    } catch (err) {
      console.error("[auth] loadRoleAndProfile failed:", err);
      setRole("student");
      setCanAccessAdmin(false);
      setAdminAccessLoading(false);
      setAdminAccessMessage("تعذّر تحميل صلاحيات الحساب. سجّل الدخول مرة أخرى.");
    }
  }

  async function refreshAdminAccess(authUser: User, resolvedRole: AppRole) {
    if (resolvedRole !== "admin") {
      setCanAccessAdmin(false);
      setAdminAccessLoading(false);
      setAdminAccessMessage("");
      return;
    }

    setAdminAccessLoading(true);
    const access = await fetchCurrentAdminAccess(authUser.email);
    setCanAccessAdmin(access.allowed);
    setAdminAccessMessage(access.message);
    setAdminAccessLoading(false);
  }

  function pickDisplayName(authUser: User): string {
    const md = authUser.user_metadata ?? {};
    if (typeof md.display_name === "string" && md.display_name.trim()) {
      return md.display_name.trim();
    }
    if (typeof md.full_name === "string" && md.full_name.trim()) {
      return md.full_name.trim();
    }
    if (typeof md.name === "string" && md.name.trim()) {
      return md.name.trim();
    }
    return authUser.email?.split("@")[0] ?? "طالب جديد";
  }

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      role,
      displayName,
      canAccessAdmin,
      adminAccessLoading,
      adminAccessMessage,
      loading,
      signIn: async (email, password) => {
        setLoading(true);
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setLoading(false);
          throw error;
        }
        // Eager role/profile load so UI reflects role immediately on redirect
        if (data.user) {
          loadingForUserId.current = null; // allow fresh load after signIn
          await loadRoleAndProfile(data.user);
        }
        setLoading(false);
      },
      signInWithGoogle: async () => {
        const result = await lovable.auth.signInWithOAuth("google", {
          redirect_uri: `${window.location.origin}/auth`,
        });
        if (result.error) throw result.error;
      },
      signUp: async (email, password, dn, requestedRole) => {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { display_name: dn.trim() || email.split("@")[0], role: requestedRole },
          },
        });
        if (error) throw error;
        if (data.session?.user) {
          loadingForUserId.current = null;
          await loadRoleAndProfile(data.session.user);
        }
        return { needsEmailConfirmation: !data.session };
      },
      resetPassword: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
      },
      updatePassword: async (password) => {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
      },
      signOut: async () => {
        await supabase.auth.signOut();
      },
      refreshProfile: async () => {
        if (session?.user) {
          loadingForUserId.current = null; // allow refresh
          await loadRoleAndProfile(session.user);
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, role, displayName, canAccessAdmin, adminAccessLoading, adminAccessMessage, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

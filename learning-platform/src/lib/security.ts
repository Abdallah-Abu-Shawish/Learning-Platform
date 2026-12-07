import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export type SecurityRole = "admin" | "teacher" | "student" | null;

export type AdminAccessResult = {
  allowed: boolean;
  email: string | null;
  allowlistConfigured: boolean;
  reason: "allowed" | "email_not_allowlisted" | "missing_admin_role" | "not_authenticated" | "schema_unavailable";
  message: string;
};

const ADMIN_PATHS = ["/admin"];
const TEACHER_PATHS = ["/teacher", "/curriculum/admin"];
const STUDENT_PATHS = ["/courses", "/curriculum", "/leaderboard", "/notebook", "/deck"];

export function configuredAdminEmails(): string[] {
  const env = envString("VITE_PLATFORM_ADMIN_EMAILS") || envString("VITE_ADMIN_EMAIL_ALLOWLIST");
  return (env ?? "")
    .split(/[\s,;]+/)
    .map((email) => normalizeEmail(email))
    .filter(Boolean);
}

export function isAdminEmailLocallyAllowed(email: string | null | undefined): boolean {
  const allowlist = configuredAdminEmails();
  if (allowlist.length === 0) return true;
  return allowlist.includes(normalizeEmail(email ?? ""));
}

export function defaultRouteForRole(
  role: SecurityRole,
  canAccessAdmin: boolean,
): "/admin" | "/teacher" | "/courses" {
  if (role === "admin" && canAccessAdmin) return "/admin";
  if (role === "teacher") return "/teacher";
  return "/courses";
}

export function resolveSafePostAuthRedirect(
  requestedRedirect: string | undefined,
  role: SecurityRole,
  userEmail: string | null | undefined,
  canAccessAdmin: boolean,
): string {
  const fallback = defaultRouteForRole(role, canAccessAdmin);
  const target = normalizeInternalRedirect(requestedRedirect);
  if (!target) return fallback;

  if (matchesPrefix(target, ADMIN_PATHS)) {
    return role === "admin" && canAccessAdmin && isAdminEmailLocallyAllowed(userEmail)
      ? target
      : fallback;
  }

  if (matchesPrefix(target, TEACHER_PATHS)) {
    if (role === "teacher") return target;
    if (role === "admin" && canAccessAdmin && isAdminEmailLocallyAllowed(userEmail)) return target;
    return fallback;
  }

  if (matchesPrefix(target, STUDENT_PATHS) || target === "/") return target;

  return fallback;
}

export async function fetchCurrentAdminAccess(
  email: string | null | undefined,
): Promise<AdminAccessResult> {
  if (!isAdminEmailLocallyAllowed(email)) {
    return {
      allowed: false,
      email: normalizeEmail(email ?? "") || null,
      allowlistConfigured: true,
      reason: "email_not_allowlisted",
      message: "هذا البريد غير مصرح له بدخول لوحة الإدارة.",
    };
  }

  const localFallback: AdminAccessResult = {
    allowed: false,
    email: normalizeEmail(email ?? "") || null,
    allowlistConfigured: configuredAdminEmails().length > 0,
    reason: "schema_unavailable",
    message:
      "تعذّر تأكيد صلاحية الأدمن من قاعدة البيانات. طبّق migrations ثم نفّذ reload schema.",
  };

  try {
    const adminRpc = supabase as typeof supabase & {
      rpc: (
        fn: "current_admin_access",
      ) => Promise<{ data: Json | null; error: { message?: string } | null }>;
    };
    const { data, error } = await adminRpc.rpc("current_admin_access");
    if (error) {
      const message = String(error.message ?? "").toLowerCase();
      if (message.includes("schema cache") || message.includes("could not find")) {
        return localFallback;
      }
      return {
        ...localFallback,
        allowed: false,
        message: "تعذّر تأكيد صلاحية الأدمن من قاعدة البيانات.",
      };
    }

    const record = isPlainObject(data) ? data : {};
    const reason = parseAdminReason(record.reason);
    const allowed = Boolean(record.allowed);
    return {
      allowed,
      email: typeof record.email === "string" ? record.email : normalizeEmail(email ?? "") || null,
      allowlistConfigured: Boolean(record.allowlist_configured),
      reason,
      message: adminAccessMessage(reason),
    };
  } catch {
    return localFallback;
  }
}

function normalizeInternalRedirect(value: string | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  try {
    const url = new URL(value, "https://learning-platform.local");
    if (url.origin !== "https://learning-platform.local") return null;
    const target = `${url.pathname}${url.search}${url.hash}`;
    if (target === "/auth" || target.startsWith("/auth?")) return null;
    return target;
  } catch {
    return null;
  }
}

function matchesPrefix(path: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function envString(key: string): string | undefined {
  const viteEnv =
    typeof import.meta !== "undefined"
      ? (import.meta.env as Record<string, string | undefined>)[key]
      : undefined;
  return viteEnv ?? process.env[key];
}

function isPlainObject(value: Json | null): value is Record<string, Json> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function parseAdminReason(value: unknown): AdminAccessResult["reason"] {
  if (
    value === "allowed" ||
    value === "email_not_allowlisted" ||
    value === "missing_admin_role" ||
    value === "not_authenticated"
  ) {
    return value;
  }
  return "schema_unavailable";
}

function adminAccessMessage(reason: AdminAccessResult["reason"]): string {
  if (reason === "allowed") return "";
  if (reason === "email_not_allowlisted") return "هذا البريد غير مصرح له بدخول لوحة الإدارة.";
  if (reason === "missing_admin_role") return "هذا الحساب لا يملك دور مشرف في قاعدة البيانات.";
  if (reason === "not_authenticated") return "انتهت الجلسة. سجّل الدخول مرة أخرى.";
  return "تعذّر تأكيد صلاحية الأدمن. طبّق migrations ثم نفّذ reload schema.";
}

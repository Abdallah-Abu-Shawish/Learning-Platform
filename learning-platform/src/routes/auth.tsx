import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveSafePostAuthRedirect } from "@/lib/security";
import {
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  MailCheck,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";

type AuthSearch = { redirect?: string };

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  head: () => ({
    meta: [
      { title: "تسجيل الدخول — منصة التعلم بدون إنترنت" },
      { name: "description", content: "أنشئ حسابًا أو سجّل دخولك كطالب أو معلم بأمان." },
    ],
  }),
  component: AuthPage,
});

function passwordStrength(pw: string): { score: number; label: string; tone: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["ضعيفة جدًا", "ضعيفة", "متوسطة", "جيدة", "قوية", "ممتازة"];
  const tones = ["bg-destructive", "bg-destructive", "bg-warning", "bg-warning", "bg-success", "bg-success"];
  return { score, label: labels[score], tone: tones[score] };
}

function AuthPage() {
  const {
    signIn,
    signInWithGoogle,
    signUp,
    resetPassword,
    user,
    role,
    canAccessAdmin,
    adminAccessLoading,
    loading: authLoading,
  } = useAuth();
  const navigate = useNavigate();
  const search = useSearch({ from: "/auth" });
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [selectedRole, setSelectedRole] = useState<"student" | "teacher">("student");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [authCooldownSeconds, setAuthCooldownSeconds] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (authCooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => {
      setAuthCooldownSeconds((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [authCooldownSeconds]);

  useEffect(() => {
    // Wait until auth has fully settled (loading=false) AND we have a user
    // AND the role is definitively resolved (not null — null means DB is still
    // loading). Without this guard, teachers briefly see role=null then
    // get sent to /courses before the DB returns their actual role.
    if (authLoading || adminAccessLoading || !user) return;
    if (role === null) return; // still resolving role from DB
    const target = resolveSafePostAuthRedirect(
      search.redirect,
      role,
      user.email,
      canAccessAdmin,
    );
    navigate({ to: target });
  }, [user, role, canAccessAdmin, authLoading, adminAccessLoading, navigate, search.redirect]);

  function humanizeError(msg: string): string {
    const m = msg.toLowerCase();
    if (m.includes("invalid login") || m.includes("invalid_credentials")) {
      return "البريد أو كلمة المرور غير صحيحة.";
    }
    if (m.includes("already") || m.includes("registered")) {
      return "هذا البريد مسجّل مسبقًا. جرّب تسجيل الدخول.";
    }
    if (m.includes("email not confirmed")) {
      return "لم يتم تأكيد البريد بعد. تفقّد بريدك واضغط رابط التأكيد.";
    }
    if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes")) {
      return "Supabase أوقف المحاولات مؤقتًا للحماية. انتظر دقيقة، أو استخدم بريدًا مختلفًا للاختبار.";
    }
    if (m.includes("password") && m.includes("pwned")) {
      return "كلمة المرور هذه مكشوفة في تسريبات معروفة. اختر كلمة أقوى.";
    }
    if (m.includes("weak") || m.includes("at least")) {
      return "كلمة المرور ضعيفة — استخدم 8 أحرف على الأقل مع أرقام ورموز.";
    }
    if (m.includes("network") || m.includes("fetch")) {
      return "تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة.";
    }
    return msg;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (authCooldownSeconds > 0) return;

    if (!online && mode === "signup") {
      setError("يحتاج إنشاء الحساب لاتصال إنترنت — حاول بعد عودة الاتصال.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        await signIn(email, password);
        toast.success("أهلاً بك مجددًا 👋");
      } else {
        if (password.length < 8) {
          setError("كلمة المرور يجب أن تكون 8 أحرف فأكثر.");
          setLoading(false);
          return;
        }
        const result = await signUp(
          email,
          password,
          displayName || email.split("@")[0],
          selectedRole,
        );
        if (result.needsEmailConfirmation) {
          setNotice(
            "تم إنشاء الحساب بنجاح. افتح بريدك الإلكتروني واضغط رابط التأكيد، ثم عُد لتسجيل الدخول.",
          );
          toast.success("تم إرسال رابط التأكيد إلى بريدك.");
          setMode("login");
          setPassword("");
        } else {
          toast.success("تم إنشاء الحساب بنجاح 🎉");
        }
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : "حدث خطأ غير متوقع";
      if (/rate limit|too many|security purposes/i.test(raw)) {
        setAuthCooldownSeconds(60);
      }
      setError(humanizeError(raw));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError("");
    setNotice("");
    if (!online) {
      setError("تسجيل الدخول عبر Google يحتاج إنترنت.");
      return;
    }
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(humanizeError(err instanceof Error ? err.message : "تعذر تسجيل الدخول عبر Google."));
      setGoogleLoading(false);
    }
  }

  async function handleResetPassword() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("اكتب بريدك الإلكتروني أولًا لإرسال رابط استعادة كلمة المرور.");
      return;
    }
    setResetLoading(true);
    try {
      await resetPassword(email.trim());
      setNotice("أرسلنا رابط استعادة كلمة المرور إلى بريدك الإلكتروني.");
      toast.success("تحقّق من بريدك لاستعادة كلمة المرور.");
    } catch (err) {
      setError(humanizeError(err instanceof Error ? err.message : "تعذر إرسال رابط الاستعادة."));
    } finally {
      setResetLoading(false);
    }
  }

  const strength = passwordStrength(password);

  return (
    <main
      className="learning-shell flex flex-1 items-center justify-center px-4 py-10"
      dir="rtl"
    >
      <div className="w-full max-w-md rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
            <GraduationCap className="size-7" />
          </div>
          <h1 className="text-2xl font-extrabold">
            {mode === "login" ? "أهلاً بعودتك" : "أنشئ حسابك"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "login"
              ? "تابع تعلّمك من حيث توقفت — حتى بدون إنترنت."
              : "ابدأ كطالب أو كمعلم — التقدم يُحفظ محليًا ويزامَن لاحقًا."}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-bold text-muted-foreground">
              <ShieldCheck className="size-3.5 text-primary" /> حماية HIBP
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                online
                  ? "border-success/40 bg-success/10 text-success"
                  : "border-warning/40 bg-warning/10 text-warning"
              }`}
            >
              {online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
              {online ? "متصل" : "بدون اتصال"}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === "signup" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="dn">الاسم الظاهر</Label>
                <Input
                  id="dn"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="مثال: أحمد م."
                  autoComplete="name"
                  maxLength={60}
                />
              </div>
              <div className="space-y-2">
                <Label>أنا</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["student", "teacher"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedRole(r)}
                      className={`rounded-2xl border p-3 text-sm font-bold transition-all ${
                        selectedRole === r
                          ? "border-primary bg-secondary text-secondary-foreground shadow-soft"
                          : "border-border bg-surface hover:bg-secondary"
                      }`}
                      aria-pressed={selectedRole === r}
                    >
                      {r === "student" ? "طالب" : "معلم"}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {selectedRole === "teacher"
                    ? "ستحصل على لوحة لإنشاء الدورات والدروس والاختبارات."
                    : "ستتمكن من تصفح الدورات والتقدّم بدون إنترنت."}
                </p>
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">البريد الإلكتروني</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              dir="ltr"
              autoComplete="email"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">كلمة المرور</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={mode === "signup" ? 8 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="•••••••"
                dir="ltr"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className="pl-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 left-2 flex items-center text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {mode === "signup" && password.length > 0 && (
              <div className="space-y-1">
                <div className="flex h-1.5 gap-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-full transition-colors ${
                        i < strength.score ? strength.tone : "bg-border"
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">قوة كلمة المرور: {strength.label}</p>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-2xl border border-success/40 bg-success/10 px-3 py-2 text-sm font-semibold text-success"
            >
              <MailCheck className="mt-0.5 size-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="premium"
            size="lg"
            className="w-full"
            disabled={loading || authLoading || authCooldownSeconds > 0}
          >
            {(loading || authLoading) && <Loader2 className="size-4 animate-spin" />}
            {authCooldownSeconds > 0 ? `انتظر ${authCooldownSeconds} ثانية` : mode === "login" ? "تسجيل الدخول" : (
              <>
                <Sparkles className="size-4" /> إنشاء الحساب
              </>
            )}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
          <div className="h-px flex-1 bg-border" />
          أو
          <div className="h-px flex-1 bg-border" />
        </div>

        <Button
          type="button"
          variant="soft"
          size="lg"
          className="w-full"
          onClick={() => void handleGoogle()}
          disabled={googleLoading || !online}
        >
          {googleLoading && <Loader2 className="size-4 animate-spin" />}
          المتابعة باستخدام Google
        </Button>

        {mode === "login" && (
          <button
            type="button"
            onClick={() => void handleResetPassword()}
            disabled={resetLoading}
            className="mt-4 w-full text-center text-sm font-bold text-primary hover:underline disabled:opacity-60"
          >
            {resetLoading ? "جاري الإرسال..." : "نسيت كلمة المرور؟"}
          </button>
        )}

        <div className="mt-5 text-center text-sm text-muted-foreground">
          {mode === "login" ? "ليس لديك حساب؟" : "لديك حساب بالفعل؟"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError("");
              setNotice("");
            }}
            className="font-bold text-primary hover:underline"
          >
            {mode === "login" ? "أنشئ حسابًا جديدًا" : "تسجيل الدخول"}
          </button>
        </div>
      </div>
    </main>
  );
}

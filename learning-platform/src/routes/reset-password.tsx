import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Loader2 } from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "إعادة تعيين كلمة المرور — منصة التعلم بدون إنترنت" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const canSubmit = useMemo(() => password.length >= 8 && password === confirm, [password, confirm]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
      return;
    }
    if (password !== confirm) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setLoading(true);
    try {
      await updatePassword(password);
      setDone(true);
      window.setTimeout(() => void navigate({ to: "/courses" }), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحديث كلمة المرور.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="learning-shell flex flex-1 items-center justify-center px-4 py-10" dir="rtl">
      <div className="w-full max-w-md rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
            <KeyRound className="size-7" />
          </div>
          <h1 className="text-2xl font-extrabold">إعادة تعيين كلمة المرور</h1>
          <p className="mt-1 text-sm text-muted-foreground">اختر كلمة مرور قوية لحماية حسابك.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="password">كلمة المرور الجديدة</Label>
            <Input
              id="password"
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              dir="ltr"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">تأكيد كلمة المرور</Label>
            <Input
              id="confirm"
              type="password"
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              dir="ltr"
              required
            />
          </div>

          {error && <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive">{error}</div>}
          {done && <div className="rounded-2xl border border-success/40 bg-success/10 px-3 py-2 text-sm font-semibold text-success">تم تحديث كلمة المرور بنجاح.</div>}

          <Button type="submit" variant="premium" size="lg" className="w-full" disabled={loading || !canSubmit}>
            {loading && <Loader2 className="size-4 animate-spin" />}
            حفظ كلمة المرور
          </Button>
        </form>

        <Link to="/auth" className="mt-5 block text-center text-sm font-bold text-primary hover:underline">
          العودة لتسجيل الدخول
        </Link>
      </div>
    </main>
  );
}
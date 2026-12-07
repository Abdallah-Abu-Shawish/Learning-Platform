import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { getPointsSnapshot, getRecentPointHistory, type PointsSnapshot } from "@/lib/points";
import { Award, Flame, Loader2, WalletCards } from "lucide-react";

type HistoryRow = {
  id: string;
  action_type: string;
  points_change: number;
  reason: string;
  created_at: string;
};

const ACTION_LABELS: Record<string, string> = {
  lesson_completed: "إكمال درس",
  lesson_quiz_passed: "اجتياز اختبار",
  quiz_high_score_bonus: "مكافأة 80%+",
  first_perfect_quiz: "محاولة كاملة",
  flashcards_reviewed: "مراجعة بطاقات",
  daily_learning_streak: "استمرارية يومية",
  admin_adjustment: "تعديل من الإدارة",
  student_profile_completed: "نقاط بداية الطالب",
};

export function PointsWidget({ compact = false }: { compact?: boolean }) {
  const { user, role } = useAuth();
  const [snapshot, setSnapshot] = useState<PointsSnapshot | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || role !== "student") {
      setLoading(false);
      return;
    }
    let mounted = true;
    void Promise.all([getPointsSnapshot(user.id), getRecentPointHistory(user.id, compact ? 3 : 6)])
      .then(([points, rows]) => {
        if (!mounted) return;
        setSnapshot(points);
        setHistory(rows as HistoryRow[]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [compact, role, user]);

  if (!user || role !== "student") return null;

  if (loading) {
    return (
      <div className="rounded-[2rem] border border-border bg-card p-4 shadow-panel" dir="rtl">
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      </div>
    );
  }

  const points = snapshot ?? {
    balance: 0,
    lifetimeEarned: 0,
    lifetimeSpent: 0,
    earnedToday: 0,
    currentStreak: 0,
    updatedAt: new Date().toISOString(),
  };

  return (
    <section className="rounded-[2rem] border border-border bg-card p-4 shadow-panel" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-muted-foreground">رصيد النقاط</p>
          <p className="mt-1 text-3xl font-extrabold text-brand">{points.balance}</p>
        </div>
        <div className="flex size-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
          <WalletCards className="size-6" />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-secondary/60 p-3">
          <p className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
            <Award className="size-3.5" />
            اليوم
          </p>
          <p className="mt-1 font-extrabold">+{points.earnedToday}</p>
        </div>
        <div className="rounded-2xl bg-secondary/60 p-3">
          <p className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
            <Flame className="size-3.5" />
            الاستمرارية
          </p>
          <p className="mt-1 font-extrabold">{points.currentStreak} يوم</p>
        </div>
      </div>

      {!compact && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-bold text-muted-foreground">آخر الحركات</p>
          {history.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
              لا توجد حركات نقاط بعد.
            </p>
          ) : (
            history.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">
                    {row.reason || ACTION_LABELS[row.action_type] || row.action_type}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {new Date(row.created_at).toLocaleDateString("ar")}
                  </p>
                </div>
                <span
                  className={
                    row.points_change >= 0
                      ? "font-extrabold text-success"
                      : "font-extrabold text-destructive"
                  }
                >
                  {row.points_change > 0 ? "+" : ""}
                  {row.points_change}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}

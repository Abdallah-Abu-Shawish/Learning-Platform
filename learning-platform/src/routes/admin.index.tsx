import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { useAuth, type AppRole } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { arabicErrorMessage } from "@/lib/errors";
import { awardPoints } from "@/lib/points";
import {
  BarChart3,
  BookOpen,
  Coins,
  GraduationCap,
  History,
  Loader2,
  Medal,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";

type ProfileRow = {
  user_id: string;
  display_name: string;
  created_at: string;
  student_grade_id: string | null;
  student_semester: number | null;
};

type GradeRow = {
  id: string;
  name_ar: string;
};

type RoleRow = {
  user_id: string;
  role: AppRole;
};

type SubscriptionRow = {
  teacher_id: string;
  status: string;
  plan_name: string;
  monthly_fee: number;
  currency: string;
  can_create_courses: boolean;
  can_publish: boolean;
};

type BalanceRow = {
  user_id: string;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  current_streak: number;
};

type PointRuleRow = {
  code: string;
  title_ar: string;
  points: number;
  daily_limit: number | null;
  is_active: boolean;
};

type AiCostRow = {
  feature_code: string;
  title_ar: string;
  cost_points: number;
  is_active: boolean;
};

type PointHistoryRow = {
  id: string;
  action_type: string;
  points_change: number;
  reason: string;
  created_at: string;
};

type LeaderboardPreviewRow = {
  rank: number;
  display_name: string;
  points: number;
  grade_name: string | null;
  monthly_points: number;
};

type Metrics = {
  total_users: number;
  students: number;
  teachers: number;
  admins: number;
  courses: number;
  lessons: number;
  curriculum_books: number;
  curriculum_lessons: number;
  quiz_attempts: number;
  ai_requests: number;
  total_points_earned: number;
  total_points_spent: number;
};

type ManagedUser = ProfileRow & {
  roles: AppRole[];
  gradeName: string;
  subscription: SubscriptionRow | null;
  courseCount: number;
  balance: BalanceRow | null;
};

const ROLE_OPTIONS: Exclude<AppRole, "admin">[] = ["student", "teacher"];
const SUBSCRIPTION_STATUSES = ["trial", "active", "paid", "paused", "cancelled"];
const EMPTY_METRICS: Metrics = {
  total_users: 0,
  students: 0,
  teachers: 0,
  admins: 0,
  courses: 0,
  lessons: 0,
  curriculum_books: 0,
  curriculum_lessons: 0,
  quiz_attempts: 0,
  ai_requests: 0,
  total_points_earned: 0,
  total_points_spent: 0,
};

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: "إدارة المنصة — لوحة المشرف" }] }),
  component: AdminDashboard,
});

function AdminDashboard() {
  const {
    user,
    role,
    canAccessAdmin,
    adminAccessLoading,
    adminAccessMessage,
    loading: authLoading,
    refreshProfile,
  } = useAuth();
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [grades, setGrades] = useState<GradeRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [pointRules, setPointRules] = useState<PointRuleRow[]>([]);
  const [aiCosts, setAiCosts] = useState<AiCostRow[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPreviewRow[]>([]);
  const [metrics, setMetrics] = useState<Metrics>(EMPTY_METRICS);
  const [history, setHistory] = useState<Record<string, PointHistoryRow[]>>({});
  const [courseCounts, setCourseCounts] = useState<Record<string, number>>({});
  const [adjustments, setAdjustments] = useState<
    Record<string, { amount: string; reason: string }>
  >({});
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | AppRole>("all");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [claimingAdmin, setClaimingAdmin] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) navigate({ to: "/auth", search: { redirect: "/admin" } });
  }, [authLoading, navigate, user]);

  useEffect(() => {
    if (!user || role !== "admin" || !canAccessAdmin) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAccessAdmin, role, user?.id]);

  const gradeMap = useMemo(
    () => new Map(grades.map((grade) => [grade.id, grade.name_ar])),
    [grades],
  );

  const users = useMemo<ManagedUser[]>(() => {
    return profiles
      .map((profile) => {
        const userRoles = roles
          .filter((row) => row.user_id === profile.user_id)
          .map((row) => row.role);
        return {
          ...profile,
          roles: userRoles.length ? userRoles : (["student"] as AppRole[]),
          gradeName: profile.student_grade_id
            ? (gradeMap.get(profile.student_grade_id) ?? "صف غير معروف")
            : "لم يختر الصف",
          subscription:
            subscriptions.find((subscription) => subscription.teacher_id === profile.user_id) ??
            null,
          courseCount: courseCounts[profile.user_id] ?? 0,
          balance: balances.find((balance) => balance.user_id === profile.user_id) ?? null,
        };
      })
      .filter((row) => {
        const roleMatch = roleFilter === "all" || row.roles.includes(roleFilter);
        if (!roleMatch) return false;
        const needle = query.trim().toLowerCase();
        if (!needle) return true;
        return [row.display_name, row.user_id, row.gradeName]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      });
  }, [balances, courseCounts, gradeMap, profiles, query, roleFilter, roles, subscriptions]);

  async function load() {
    setLoading(true);
    const [
      profileResult,
      gradeResult,
      roleResult,
      subscriptionResult,
      courseResult,
      balanceResult,
      pointRuleResult,
      aiCostResult,
      metricsResult,
      leaderboardResult,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("user_id, display_name, created_at, student_grade_id, student_semester")
        .order("created_at", { ascending: false }),
      supabase.from("curriculum_grades").select("id, name_ar").order("sort_order"),
      supabase.from("user_roles").select("user_id, role"),
      supabase
        .from("teacher_subscriptions")
        .select(
          "teacher_id, status, plan_name, monthly_fee, currency, can_create_courses, can_publish",
        ),
      supabase.from("courses").select("teacher_id"),
      supabase
        .from("student_point_balances")
        .select("user_id, balance, lifetime_earned, lifetime_spent, current_streak"),
      supabase
        .from("point_rules")
        .select("code, title_ar, points, daily_limit, is_active")
        .order("code"),
      supabase
        .from("ai_feature_costs")
        .select("feature_code, title_ar, cost_points, is_active")
        .order("feature_code"),
      supabase.rpc("admin_platform_metrics"),
      supabase.rpc("get_leaderboard", { _grade_id: null, _semester: null, _limit: 10 }),
    ]);

    const loadError =
      profileResult.error ??
      gradeResult.error ??
      roleResult.error ??
      subscriptionResult.error ??
      courseResult.error ??
      balanceResult.error ??
      pointRuleResult.error ??
      aiCostResult.error ??
      metricsResult.error ??
      leaderboardResult.error;

    if (loadError) {
      toast.error(
        arabicErrorMessage(
          loadError,
          "تعذّر تحميل بيانات الإدارة. تأكد من تطبيق migrations و reload schema.",
        ),
      );
      setLoading(false);
      return;
    }

    setProfiles((profileResult.data ?? []) as ProfileRow[]);
    setGrades((gradeResult.data ?? []) as GradeRow[]);
    setRoles((roleResult.data ?? []) as RoleRow[]);
    setSubscriptions((subscriptionResult.data ?? []) as SubscriptionRow[]);
    setBalances((balanceResult.data ?? []) as BalanceRow[]);
    setPointRules((pointRuleResult.data ?? []) as PointRuleRow[]);
    setAiCosts((aiCostResult.data ?? []) as AiCostRow[]);
    setMetrics(asMetrics(metricsResult.data));
    setLeaderboard((leaderboardResult.data ?? []) as LeaderboardPreviewRow[]);

    const nextCounts: Record<string, number> = {};
    (courseResult.data ?? []).forEach((course) => {
      nextCounts[course.teacher_id] = (nextCounts[course.teacher_id] ?? 0) + 1;
    });
    setCourseCounts(nextCounts);
    setLoading(false);
  }

  async function setPrimaryRole(row: ManagedUser, nextRole: Exclude<AppRole, "admin">) {
    if (row.roles.includes("admin")) {
      toast.error("لا يمكن تغيير دور المشرف من هذه القائمة.");
      return;
    }

    const label = nextRole === "teacher" ? "معلم" : "طالب";
    if (
      !confirm(
        `تأكيد تغيير دور "${row.display_name || row.user_id}" إلى ${label}؟ لن يتم حذف أي بيانات مرتبطة.`,
      )
    )
      return;

    setSavingId(row.user_id);
    const { error: deleteError } = await supabase
      .from("user_roles")
      .delete()
      .eq("user_id", row.user_id);
    if (deleteError) {
      setSavingId(null);
      toast.error(arabicErrorMessage(deleteError, "تعذّر تحديث دور المستخدم."));
      return;
    }

    const { error: insertError } = await supabase.from("user_roles").insert({
      user_id: row.user_id,
      role: nextRole,
    });

    if (insertError) toast.error(arabicErrorMessage(insertError, "تعذّر حفظ دور المستخدم."));
    else {
      toast.success("تم تحديث دور المستخدم.");
      await load();
    }
    setSavingId(null);
  }

  async function saveSubscription(row: ManagedUser, patch: Partial<SubscriptionRow>) {
    setSavingId(row.user_id);
    const current = row.subscription;
    const payload = {
      teacher_id: row.user_id,
      status: patch.status ?? current?.status ?? "trial",
      plan_name: patch.plan_name ?? current?.plan_name ?? "teacher_starter",
      monthly_fee: patch.monthly_fee ?? current?.monthly_fee ?? 0,
      currency: patch.currency ?? current?.currency ?? "JOD",
      can_create_courses: patch.can_create_courses ?? current?.can_create_courses ?? true,
      can_publish: patch.can_publish ?? current?.can_publish ?? true,
    };

    const { error } = await supabase
      .from("teacher_subscriptions")
      .upsert(payload, { onConflict: "teacher_id" });
    if (error) toast.error(arabicErrorMessage(error, "تعذّر تحديث اشتراك المعلم."));
    else {
      toast.success("تم تحديث اشتراك المعلم.");
      await load();
    }
    setSavingId(null);
  }

  async function adjustUserPoints(row: ManagedUser, quickAmount?: number) {
    const form = adjustments[row.user_id] ?? { amount: "", reason: "" };
    const amount = quickAmount ?? Number(form.amount);
    if (!Number.isFinite(amount) || amount === 0) {
      toast.error("اكتب قيمة نقاط صحيحة، موجبة للإضافة أو سالبة للخصم.");
      return;
    }

    const reason =
      quickAmount === 100
        ? "رصيد اختباري أولي للطالب"
        : form.reason.trim() || (amount > 0 ? "إضافة نقاط من الإدارة" : "خصم نقاط من الإدارة");
    if (!confirm(`تأكيد تعديل رصيد ${row.display_name || row.user_id} بمقدار ${amount} نقطة؟`))
      return;

    setSavingId(row.user_id);
    try {
      const result = await awardPoints({
        actionType: "admin_adjustment",
        reason,
        points: amount,
        targetUserId: row.user_id,
        metadata: { adjustedBy: user?.id ?? null } as Json,
      });
      toast.success(`تم تعديل الرصيد. الرصيد الحالي: ${result.balance} نقطة.`);
      setAdjustments((current) => ({ ...current, [row.user_id]: { amount: "", reason: "" } }));
      await load();
    } catch (error) {
      toast.error(arabicErrorMessage(error, "تعذّر تعديل النقاط."));
    } finally {
      setSavingId(null);
    }
  }

  async function loadPointHistory(row: ManagedUser) {
    if (history[row.user_id]) {
      setHistory((current) => {
        const next = { ...current };
        delete next[row.user_id];
        return next;
      });
      return;
    }

    const { data, error } = await supabase
      .from("points_transactions")
      .select("id, action_type, points_change, reason, created_at")
      .eq("user_id", row.user_id)
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) {
      toast.error(arabicErrorMessage(error, "تعذّر تحميل سجل النقاط."));
      return;
    }
    setHistory((current) => ({ ...current, [row.user_id]: (data ?? []) as PointHistoryRow[] }));
  }

  async function savePointRule(rule: PointRuleRow) {
    setSavingId(rule.code);
    const { error } = await supabase
      .from("point_rules")
      .update({
        title_ar: rule.title_ar,
        points: rule.points,
        daily_limit: rule.daily_limit,
        is_active: rule.is_active,
      })
      .eq("code", rule.code);
    if (error) toast.error(arabicErrorMessage(error, "تعذّر حفظ قاعدة النقاط."));
    else toast.success("تم حفظ قاعدة النقاط.");
    setSavingId(null);
  }

  async function saveAiCost(cost: AiCostRow) {
    setSavingId(cost.feature_code);
    const { error } = await supabase
      .from("ai_feature_costs")
      .update({
        title_ar: cost.title_ar,
        cost_points: cost.cost_points,
        is_active: cost.is_active,
      })
      .eq("feature_code", cost.feature_code);
    if (error) toast.error(arabicErrorMessage(error, "تعذّر حفظ تكلفة أداة AI."));
    else toast.success("تم حفظ تكلفة الأداة.");
    setSavingId(null);
  }

  async function claimInitialAdmin() {
    setClaimingAdmin(true);
    const adminBootstrap = supabase as typeof supabase & {
      rpc: (
        fn: "claim_initial_admin",
      ) => Promise<{ data: boolean | null; error: { message?: string } | null }>;
    };
    const { data, error } = await adminBootstrap.rpc("claim_initial_admin");
    if (error) {
      toast.error(arabicErrorMessage(error, "تعذّر تهيئة أول مشرف."));
      setClaimingAdmin(false);
      return;
    }
    if (!data) {
      toast.error("يوجد مشرف للمنصة بالفعل. اطلب منه منحك صلاحية الإدارة.");
      setClaimingAdmin(false);
      return;
    }
    await refreshProfile();
    toast.success("تم تهيئة حسابك كمشرف للمنصة.");
    setClaimingAdmin(false);
  }

  if (
    authLoading ||
    adminAccessLoading ||
    (user && role === null) ||
    (role === "admin" && canAccessAdmin && loading)
  ) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  if (role !== "admin" || !canAccessAdmin) {
    return (
      <main className="learning-shell flex flex-1 items-center justify-center px-4 py-10" dir="rtl">
        <section className="w-full max-w-xl rounded-[2rem] border border-border bg-card p-6 text-center shadow-panel">
          <ShieldCheck className="mx-auto size-10 text-brand" />
          <h1 className="mt-4 text-2xl font-extrabold">إدارة المنصة محمية</h1>
          <p className="mt-2 text-sm leading-7 text-muted-foreground">
            هذه الصفحة للمشرف فقط. إذا كانت هذه أول مرة يتم فيها تجهيز المنصة ولم يوجد مشرف بعد،
            يمكنك تهيئة حسابك الحالي كمشرف أول.
          </p>
          {adminAccessMessage && (
            <p className="mt-3 rounded-2xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-bold leading-6 text-warning">
              {adminAccessMessage}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button
              variant="premium"
              onClick={() => void claimInitialAdmin()}
              disabled={claimingAdmin}
            >
              {claimingAdmin ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserCog className="size-4" />
              )}
              تهيئة أول مشرف
            </Button>
            <Button variant="outline" onClick={() => navigate({ to: "/" })}>
              العودة للرئيسية
            </Button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-extrabold sm:text-4xl">
              <ShieldCheck className="size-8 text-brand" />
              إدارة المنصة
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              إدارة المستخدمين، النقاط، تكاليف AI، المنهاج الرسمي، ولوحة المتفوقين من مكان واحد.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/curriculum/admin">
              <Button variant="soft">
                <GraduationCap className="size-4" />
                إدارة المنهاج
              </Button>
            </Link>
            <Link to="/leaderboard">
              <Button variant="premium">
                <Trophy className="size-4" />
                لوحة المتفوقين
              </Button>
            </Link>
          </div>
        </div>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric icon={Users} label="إجمالي المستخدمين" value={metrics.total_users} />
          <Metric icon={UserCog} label="الطلاب" value={metrics.students} />
          <Metric icon={ShieldCheck} label="المعلمون" value={metrics.teachers} />
          <Metric
            icon={BookOpen}
            label="الدروس"
            value={metrics.lessons + metrics.curriculum_lessons}
          />
          <Metric icon={GraduationCap} label="الكتب الرسمية" value={metrics.curriculum_books} />
          <Metric icon={BarChart3} label="محاولات الاختبار" value={metrics.quiz_attempts} />
          <Metric icon={Coins} label="نقاط مكتسبة" value={metrics.total_points_earned} />
          <Metric icon={Sparkles} label="طلبات AI" value={metrics.ai_requests} />
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.6fr_0.9fr]">
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-[2rem] border border-border bg-card p-4 shadow-panel md:flex-row md:items-end">
              <div className="flex-1 space-y-2">
                <Label className="text-xs">بحث</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="بحث بالاسم، رقم المستخدم، أو الصف..."
                    className="pr-9"
                  />
                </div>
              </div>
              <div className="space-y-2 md:w-56">
                <Label className="text-xs">فلترة الدور</Label>
                <select
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value as "all" | AppRole)}
                  className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold"
                >
                  <option value="all">كل الأدوار</option>
                  <option value="student">طلاب</option>
                  <option value="teacher">معلمون</option>
                  <option value="admin">مشرفون</option>
                </select>
              </div>
            </div>

            <div className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-panel">
              <div className="hidden grid-cols-[1.15fr_0.55fr_0.55fr_0.8fr_1.35fr] gap-3 border-b border-border bg-secondary/50 px-4 py-3 text-xs font-bold text-muted-foreground xl:grid">
                <span>المستخدم</span>
                <span>الدور</span>
                <span>الصف</span>
                <span>النقاط</span>
                <span>إدارة</span>
              </div>

              {users.map((row) => (
                <UserManagementRow
                  key={row.user_id}
                  row={row}
                  saving={savingId === row.user_id}
                  adjustment={adjustments[row.user_id] ?? { amount: "", reason: "" }}
                  history={history[row.user_id] ?? null}
                  onRoleChange={setPrimaryRole}
                  onSubscriptionChange={saveSubscription}
                  onAdjustmentChange={(patch) =>
                    setAdjustments((current) => ({
                      ...current,
                      [row.user_id]: {
                        ...(current[row.user_id] ?? { amount: "", reason: "" }),
                        ...patch,
                      },
                    }))
                  }
                  onAdjust={() => void adjustUserPoints(row)}
                  onQuickStart={() => void adjustUserPoints(row, 100)}
                  onHistory={() => void loadPointHistory(row)}
                />
              ))}

              {users.length === 0 && (
                <div className="p-10 text-center text-sm text-muted-foreground">
                  لا توجد حسابات مطابقة.
                </div>
              )}
            </div>
          </div>

          <aside className="space-y-4">
            <section className="rounded-[2rem] border border-border bg-card p-5 shadow-panel">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-extrabold">أفضل الطلاب</h2>
                  <p className="text-xs text-muted-foreground">
                    معاينة عامة، والتفصيل حسب الصف في لوحة المتفوقين
                  </p>
                </div>
                <Medal className="size-6 text-brand" />
              </div>
              <div className="space-y-3">
                {leaderboard.map((row) => (
                  <div
                    key={`${row.rank}-${row.display_name}`}
                    className="rounded-2xl border border-border bg-surface p-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold">
                          {row.rank}. {row.display_name || "طالب مجتهد"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {row.grade_name ?? "صف غير محدد"}
                        </p>
                      </div>
                      <span className="rounded-full bg-brand/10 px-2 py-1 text-xs font-extrabold text-brand">
                        {row.points}
                      </span>
                    </div>
                  </div>
                ))}
                {leaderboard.length === 0 && (
                  <p className="rounded-2xl bg-secondary/60 p-4 text-center text-sm text-muted-foreground">
                    لا يوجد ترتيب بعد.
                  </p>
                )}
              </div>
            </section>

            <EconomySection
              title="قواعد كسب النقاط"
              description="عدّل قيمة القاعدة أو الحد اليومي ثم اضغط حفظ. هذه القيم تُستخدم في النظام مباشرة."
              rows={pointRules}
              savingId={savingId}
              valueKey="points"
              limitKey="daily_limit"
              idKey="code"
              valueLabel="النقاط المكتسبة"
              onChange={(code, patch) =>
                setPointRules((current) =>
                  current.map((rule) => (rule.code === code ? { ...rule, ...patch } : rule)),
                )
              }
              onSave={(row) => void savePointRule(row as PointRuleRow)}
            />

            <EconomySection
              title="تكاليف أدوات AI"
              description="هذه القيم تظهر للطالب قبل التوليد، ولا تُخصم إلا بعد نجاح توليد النتيجة."
              rows={aiCosts}
              savingId={savingId}
              valueKey="cost_points"
              idKey="feature_code"
              valueLabel="تكلفة الأداة"
              onChange={(code, patch) =>
                setAiCosts((current) =>
                  current.map((cost) =>
                    cost.feature_code === code ? { ...cost, ...patch } : cost,
                  ),
                )
              }
              onSave={(row) => void saveAiCost(row as AiCostRow)}
            />
          </aside>
        </section>
      </div>
    </main>
  );
}

function UserManagementRow({
  row,
  saving,
  adjustment,
  history,
  onRoleChange,
  onSubscriptionChange,
  onAdjustmentChange,
  onAdjust,
  onQuickStart,
  onHistory,
}: {
  row: ManagedUser;
  saving: boolean;
  adjustment: { amount: string; reason: string };
  history: PointHistoryRow[] | null;
  onRoleChange: (row: ManagedUser, role: Exclude<AppRole, "admin">) => Promise<void>;
  onSubscriptionChange: (row: ManagedUser, patch: Partial<SubscriptionRow>) => Promise<void>;
  onAdjustmentChange: (patch: Partial<{ amount: string; reason: string }>) => void;
  onAdjust: () => void;
  onQuickStart: () => void;
  onHistory: () => void;
}) {
  const isTeacher = row.roles.includes("teacher") || row.roles.includes("admin");
  const sub = row.subscription;
  const balance = row.balance?.balance ?? 0;

  return (
    <div className="border-b border-border px-4 py-4 last:border-b-0">
      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.55fr_0.55fr_0.8fr_1.35fr]">
        <div className="min-w-0">
          <p className="font-bold">{row.display_name || "مستخدم بدون اسم"}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground" dir="ltr">
            {row.user_id}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {row.roles.map((role) => (
              <RoleBadge key={role} role={role} />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs">الدور الأساسي</Label>
          {row.roles.includes("admin") ? (
            <div className="rounded-xl border border-border bg-secondary/60 px-3 py-2 text-sm font-bold">
              مشرف
            </div>
          ) : (
            <select
              value={row.roles.includes("teacher") ? "teacher" : "student"}
              onChange={(event) =>
                void onRoleChange(row, event.target.value as Exclude<AppRole, "admin">)
              }
              disabled={saving}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === "student" ? "طالب" : "معلم"}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-surface p-3">
          <p className="text-xs font-bold text-muted-foreground">الصف</p>
          <p className="mt-1 text-sm font-extrabold">{row.gradeName}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {row.student_semester ? `الفصل ${row.student_semester}` : "الفصل غير محدد"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-3">
          <p className="text-xs font-bold text-muted-foreground">الرصيد</p>
          <p className="mt-1 text-2xl font-extrabold text-brand">{balance}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            مكتسبة {row.balance?.lifetime_earned ?? 0} · مصروفة {row.balance?.lifetime_spent ?? 0}
          </p>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-[0.42fr_0.58fr] gap-2">
            <Input
              type="number"
              value={adjustment.amount}
              onChange={(event) => onAdjustmentChange({ amount: event.target.value })}
              placeholder="+10 / -5"
            />
            <Input
              value={adjustment.reason}
              onChange={(event) => onAdjustmentChange({ reason: event.target.value })}
              placeholder="سبب التعديل"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="premium" onClick={onAdjust} disabled={saving}>
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Coins className="size-3.5" />
              )}
              تعديل النقاط
            </Button>
            <Button size="sm" variant="soft" onClick={onQuickStart} disabled={saving}>
              +100 اختبار
            </Button>
            <Button size="sm" variant="soft" onClick={onHistory}>
              <History className="size-3.5" />
              السجل
            </Button>
          </div>
        </div>
      </div>

      {isTeacher && (
        <div className="mt-4 grid gap-3 rounded-2xl border border-border bg-surface p-3 md:grid-cols-4">
          <div className="space-y-2">
            <Label className="text-xs">حالة الاشتراك</Label>
            <select
              value={sub?.status ?? "trial"}
              disabled={saving}
              onChange={(event) => void onSubscriptionChange(row, { status: event.target.value })}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold"
            >
              {SUBSCRIPTION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs">الرسوم الشهرية</Label>
            <Input
              type="number"
              min={0}
              defaultValue={sub?.monthly_fee ?? 0}
              onBlur={(event) =>
                void onSubscriptionChange(row, { monthly_fee: Number(event.target.value) || 0 })
              }
            />
          </div>
          <label className="flex items-center gap-2 rounded-xl bg-secondary/50 px-3 py-2 text-sm font-bold">
            <input
              type="checkbox"
              checked={sub?.can_create_courses ?? true}
              disabled={saving}
              onChange={(event) =>
                void onSubscriptionChange(row, { can_create_courses: event.target.checked })
              }
            />
            إنشاء دورات
          </label>
          <label className="flex items-center gap-2 rounded-xl bg-secondary/50 px-3 py-2 text-sm font-bold">
            <input
              type="checkbox"
              checked={sub?.can_publish ?? true}
              disabled={saving}
              onChange={(event) =>
                void onSubscriptionChange(row, { can_publish: event.target.checked })
              }
            />
            نشر الدورات
          </label>
        </div>
      )}

      {history && (
        <div className="mt-4 rounded-2xl border border-border bg-background p-3">
          <p className="mb-2 text-xs font-extrabold text-muted-foreground">آخر حركات النقاط</p>
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary/50 px-3 py-2 text-xs"
              >
                <span className="font-bold">{item.reason || item.action_type}</span>
                <span
                  className={
                    item.points_change >= 0
                      ? "font-extrabold text-success"
                      : "font-extrabold text-destructive"
                  }
                >
                  {item.points_change > 0 ? "+" : ""}
                  {item.points_change}
                </span>
                <span className="text-muted-foreground">
                  {new Date(item.created_at).toLocaleDateString("ar")}
                </span>
              </div>
            ))}
            {history.length === 0 && (
              <p className="text-xs text-muted-foreground">لا توجد حركات نقاط بعد.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EconomySection<T extends { title_ar: string; is_active: boolean }>({
  title,
  description,
  rows,
  savingId,
  idKey,
  valueKey,
  limitKey,
  valueLabel,
  onChange,
  onSave,
}: {
  title: string;
  description: string;
  rows: T[];
  savingId: string | null;
  idKey: keyof T;
  valueKey: keyof T;
  limitKey?: keyof T;
  valueLabel: string;
  onChange: (id: string, patch: Partial<T>) => void;
  onSave: (row: T) => void;
}) {
  return (
    <section className="rounded-[2rem] border border-border bg-card p-5 shadow-panel">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-extrabold">{title}</h2>
          <p className="text-xs leading-6 text-muted-foreground">{description}</p>
        </div>
        <SlidersHorizontal className="size-5 text-brand" />
      </div>
      <div className="space-y-3">
        {rows.map((row) => {
          const id = String(row[idKey]);
          return (
            <div key={id} className="rounded-2xl border border-border bg-surface p-3">
              <div className="space-y-2">
                <Label className="text-xs">اسم القاعدة</Label>
                <Input
                  value={row.title_ar}
                  onChange={(event) => onChange(id, { title_ar: event.target.value } as Partial<T>)}
                  className="font-bold"
                />
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">{valueLabel}</Label>
                    <Input
                      type="number"
                      value={Number(row[valueKey] ?? 0)}
                      onChange={(event) =>
                        onChange(id, { [valueKey]: Number(event.target.value) || 0 } as Partial<T>)
                      }
                    />
                  </div>
                  <label className="mt-5 flex items-center gap-2 rounded-xl bg-background px-3 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={row.is_active}
                      onChange={(event) =>
                        onChange(id, { is_active: event.target.checked } as Partial<T>)
                      }
                    />
                    نشط
                  </label>
                </div>
                {limitKey && (
                  <div className="space-y-1">
                    <Label className="text-xs">حد يومي اختياري</Label>
                    <Input
                      type="number"
                      value={row[limitKey] === null ? "" : Number(row[limitKey] ?? 0)}
                      onChange={(event) =>
                        onChange(id, {
                          [limitKey]:
                            event.target.value === "" ? null : Number(event.target.value) || 0,
                        } as Partial<T>)
                      }
                      placeholder="اتركه فارغًا إذا لا يوجد حد"
                    />
                  </div>
                )}
                <Button
                  size="sm"
                  variant="premium"
                  className="w-full"
                  onClick={() => onSave(row)}
                  disabled={savingId === id}
                >
                  {savingId === id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  حفظ التعديل
                </Button>
              </div>
            </div>
          );
        })}
        {rows.length === 0 && (
          <p className="rounded-2xl bg-secondary/60 p-4 text-center text-sm text-muted-foreground">
            لا توجد بيانات هنا. تأكد من تطبيق migrations وتحديث schema cache.
          </p>
        )}
      </div>
    </section>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-[2rem] border border-border bg-card p-4 shadow-panel">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-extrabold">{value.toLocaleString("ar")}</p>
        </div>
        <div className="flex size-10 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
          <Icon className="size-5" />
        </div>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: AppRole }) {
  const label = role === "admin" ? "مشرف" : role === "teacher" ? "معلم" : "طالب";
  const tone =
    role === "admin"
      ? "border-brand/40 bg-brand/10 text-brand"
      : role === "teacher"
        ? "border-primary/40 bg-primary/10 text-primary"
        : "border-border bg-secondary text-secondary-foreground";
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`}>{label}</span>
  );
}

function asMetrics(value: Json | null): Metrics {
  if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY_METRICS;
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(EMPTY_METRICS).map((key) => [key, Number(record[key] ?? 0)]),
  ) as Metrics;
}

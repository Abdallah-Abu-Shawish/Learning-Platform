import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { offlineDb, type CachedLeaderboardEntry } from "@/offline/db";
import { arabicErrorMessage } from "@/lib/errors";
import { Award, Crown, Loader2, Medal, RefreshCw, Trophy } from "lucide-react";
import { toast } from "sonner";

type GradeRow = {
  id: string;
  name_ar: string;
};

type LeaderboardRow = {
  rank: number;
  user_id: string;
  display_name: string;
  grade_name: string | null;
  semester: number | null;
  points: number;
  weekly_points: number;
  monthly_points: number;
};

type GradeLeaderboard = {
  grade: GradeRow;
  rows: CachedLeaderboardEntry[];
};

export const Route = createFileRoute("/leaderboard")({
  head: () => ({
    meta: [
      { title: "لوحة المتفوقين — منصة التعلم" },
      {
        name: "description",
        content: "ترتيب آمن ومحفز للطلاب حسب الصف والفصل والنقاط.",
      },
    ],
  }),
  component: LeaderboardPage,
});

function LeaderboardPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [grades, setGrades] = useState<GradeRow[]>([]);
  const [selectedGrade, setSelectedGrade] = useState("");
  const [semester, setSemester] = useState("");
  const [groups, setGroups] = useState<GradeLeaderboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromCache, setFromCache] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth", search: { redirect: "/leaderboard" } });
    }
  }, [authLoading, navigate, user]);

  useEffect(() => {
    if (!user) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, selectedGrade, semester]);

  const visibleGroups = useMemo(
    () => groups.filter((group) => !selectedGrade || group.grade.id === selectedGrade),
    [groups, selectedGrade],
  );
  const totalStudents = visibleGroups.reduce((sum, group) => sum + group.rows.length, 0);

  async function load() {
    setLoading(true);
    setFromCache(false);
    const generatedAt = new Date().toISOString();

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");

      const { data: gradeRows, error: gradeError } = await supabase
        .from("curriculum_grades")
        .select("id, name_ar")
        .eq("is_active", true)
        .order("sort_order");
      if (gradeError) throw gradeError;

      const nextGrades = (gradeRows ?? []) as GradeRow[];
      const gradesToLoad = selectedGrade
        ? nextGrades.filter((grade) => grade.id === selectedGrade)
        : nextGrades;

      const loadedGroups = await Promise.all(
        gradesToLoad.map(async (grade) => {
          const { data, error } = await supabase.rpc("get_leaderboard", {
            _grade_id: grade.id,
            _semester: semester ? Number(semester) : null,
            _limit: 10,
          });
          if (error) throw error;
          return {
            grade,
            rows: ((data ?? []) as LeaderboardRow[]).map(toCachedEntry),
          };
        }),
      );

      setGrades(nextGrades);
      setGroups(loadedGroups);
      setLastUpdated(generatedAt);

      await offlineDb.curriculumGrades.bulkPut(
        nextGrades.map((grade, index) => ({
          id: grade.id,
          code: grade.id,
          nameAr: grade.name_ar,
          sortOrder: index + 1,
          downloadedAt: generatedAt,
        })),
      );
      await Promise.all(
        loadedGroups.map((group) =>
          offlineDb.leaderboardSnapshots.put({
            id: cacheKey(group.grade.id, semester),
            scope: "overall",
            gradeId: group.grade.id,
            semester: semester ? Number(semester) : undefined,
            entries: group.rows,
            generatedAt,
          }),
        ),
      );
    } catch (error) {
      const cachedGrades = await offlineDb.curriculumGrades.orderBy("sortOrder").toArray();
      const nextGrades = cachedGrades.map((grade) => ({ id: grade.id, name_ar: grade.nameAr }));
      const gradesToLoad = selectedGrade
        ? nextGrades.filter((grade) => grade.id === selectedGrade)
        : nextGrades;
      const cachedGroups = (
        await Promise.all(
          gradesToLoad.map(async (grade) => {
            const snapshot = await offlineDb.leaderboardSnapshots.get(cacheKey(grade.id, semester));
            return snapshot
              ? { grade, rows: snapshot.entries, generatedAt: snapshot.generatedAt }
              : null;
          }),
        )
      ).filter((group): group is GradeLeaderboard & { generatedAt: string } => Boolean(group));

      if (cachedGroups.length > 0) {
        setGrades(nextGrades);
        setGroups(cachedGroups);
        setLastUpdated(cachedGroups[0]?.generatedAt ?? null);
        setFromCache(true);
      } else {
        toast.error(arabicErrorMessage(error, "تعذّر تحميل لوحة المتفوقين."));
        setGrades(nextGrades);
        setGroups([]);
      }
    } finally {
      setLoading(false);
    }
  }

  if (authLoading || !user || loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-panel">
          <div className="grid gap-6 p-6 md:grid-cols-[1.25fr_0.75fr] md:p-8">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
                <Trophy className="size-4" />
                منافسة حسب الصف
              </div>
              <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">
                لوحة المتفوقين
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
                كل صف له ترتيبه الخاص حتى تكون المنافسة عادلة وواضحة. تظهر أسماء العرض فقط، ولا نكشف
                أي بيانات خاصة للطلاب.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-xs font-bold text-muted-foreground">حالة البيانات</p>
              <p className="mt-2 text-sm font-bold">
                {fromCache ? "نسخة محفوظة للعمل دون إنترنت" : "بيانات مباشرة من Supabase"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                آخر تحديث: {lastUpdated ? new Date(lastUpdated).toLocaleString("ar") : "غير متوفر"}
              </p>
              <p className="mt-2 text-xs font-bold text-muted-foreground">
                الطلاب الظاهرون: {totalStudents}
              </p>
              <Button className="mt-4 w-full" variant="soft" onClick={() => void load()}>
                <RefreshCw className="size-4" />
                تحديث الترتيب
              </Button>
            </div>
          </div>
        </section>

        <section className="rounded-[2rem] border border-border bg-card p-4 shadow-panel">
          <div className="grid gap-3 md:grid-cols-[1fr_240px_180px] md:items-end">
            <div>
              <p className="text-sm font-extrabold">فلترة الترتيب</p>
              <p className="mt-1 text-xs text-muted-foreground">
                اعرض كل الصفوف كمجموعات، أو اختر صفًا وفصلًا محددين.
              </p>
            </div>
            <select
              value={selectedGrade}
              onChange={(event) => setSelectedGrade(event.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-bold"
            >
              <option value="">كل الصفوف</option>
              {grades.map((grade) => (
                <option key={grade.id} value={grade.id}>
                  {grade.name_ar}
                </option>
              ))}
            </select>
            <select
              value={semester}
              onChange={(event) => setSemester(event.target.value)}
              className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-bold"
            >
              <option value="">كل الفصول</option>
              <option value="1">الفصل الأول</option>
              <option value="2">الفصل الثاني</option>
            </select>
          </div>
        </section>

        <section className="space-y-5">
          {visibleGroups.map((group) => (
            <GradeLeaderboardSection key={group.grade.id} group={group} />
          ))}

          {visibleGroups.length === 0 && (
            <div className="rounded-[2rem] border border-dashed border-border bg-card p-12 text-center">
              <Trophy className="mx-auto size-10 text-muted-foreground" />
              <p className="mt-3 font-bold">لا توجد بيانات ترتيب لهذا الاختيار بعد.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                سيظهر الطلاب بعد اختيار الصف وإكمال الدروس أو الحصول على نقاط من الأدمين.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function GradeLeaderboardSection({ group }: { group: GradeLeaderboard }) {
  const maxPoints = Math.max(1, ...group.rows.map((row) => row.points));

  return (
    <div className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-5 py-4">
        <div>
          <h2 className="text-xl font-extrabold">{group.grade.name_ar}</h2>
          <p className="text-xs text-muted-foreground">أفضل الطلاب داخل هذا الصف فقط</p>
        </div>
        <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-extrabold text-brand">
          {group.rows.length} طالب
        </span>
      </div>

      {group.rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          لا توجد نقاط لهذا الصف بعد.
        </div>
      ) : (
        <div className="grid gap-4 p-4 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {group.rows.slice(0, 3).map((row) => (
              <TopStudentCard key={row.userId} row={row} maxPoints={maxPoints} />
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border border-border">
            {group.rows.slice(3).map((row) => (
              <LeaderboardListRow key={row.userId} row={row} maxPoints={maxPoints} />
            ))}
            {group.rows.length <= 3 && (
              <div className="p-6 text-center text-sm text-muted-foreground">
                لا يوجد طلاب إضافيون بعد المراكز الأولى.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TopStudentCard({ row, maxPoints }: { row: CachedLeaderboardEntry; maxPoints: number }) {
  const tone =
    row.rank === 1
      ? "border-warning/50 bg-warning/10"
      : row.rank === 2
        ? "border-primary/40 bg-primary/10"
        : "border-brand/35 bg-brand/10";
  const Icon = row.rank === 1 ? Crown : row.rank === 2 ? Medal : Award;

  return (
    <div className={`rounded-2xl border p-4 ${tone}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-muted-foreground">المركز {row.rank}</p>
          <h3 className="mt-1 text-lg font-extrabold">{row.displayName}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{semesterLabel(row.semester)}</p>
        </div>
        <div className="flex size-10 items-center justify-center rounded-2xl bg-background/80">
          <Icon className="size-5 text-brand" />
        </div>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <span className="text-2xl font-extrabold text-brand">{row.points}</span>
        <span className="text-xs font-bold text-muted-foreground">نقطة</span>
      </div>
      <ProgressBar value={row.points} max={maxPoints} />
      <p className="mt-3 text-xs font-bold text-muted-foreground">
        الأسبوع: {row.weeklyPoints} · الشهر: {row.monthlyPoints}
      </p>
    </div>
  );
}

function LeaderboardListRow({
  row,
  maxPoints,
}: {
  row: CachedLeaderboardEntry;
  maxPoints: number;
}) {
  return (
    <div className="grid gap-3 border-b border-border px-4 py-3 last:border-b-0 md:grid-cols-[64px_1fr_0.7fr_1fr] md:items-center">
      <span className="flex size-9 items-center justify-center rounded-xl bg-secondary text-sm font-extrabold text-secondary-foreground">
        {row.rank}
      </span>
      <div>
        <p className="font-bold">{row.displayName}</p>
        <p className="text-xs text-muted-foreground md:hidden">{semesterLabel(row.semester)}</p>
      </div>
      <p className="hidden text-xs font-bold text-muted-foreground md:block">
        {semesterLabel(row.semester)}
      </p>
      <div>
        <p className="text-sm font-extrabold">{row.points} نقطة</p>
        <ProgressBar value={row.points} max={maxPoints} />
      </div>
    </div>
  );
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  return (
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full bg-brand transition-all"
        style={{ width: `${Math.max(6, Math.round((value / max) * 100))}%` }}
      />
    </div>
  );
}

function toCachedEntry(row: LeaderboardRow): CachedLeaderboardEntry {
  return {
    rank: row.rank,
    userId: row.user_id,
    displayName: row.display_name || "طالب مجتهد",
    gradeName: row.grade_name,
    semester: row.semester,
    points: row.points,
    weeklyPoints: row.weekly_points,
    monthlyPoints: row.monthly_points,
  };
}

function cacheKey(gradeId: string, semester: string) {
  return `leaderboard:${gradeId || "all"}:${semester || "all"}`;
}

function semesterLabel(value?: number | null) {
  if (value === 1) return "الفصل الأول";
  if (value === 2) return "الفصل الثاني";
  return "فصل غير محدد";
}

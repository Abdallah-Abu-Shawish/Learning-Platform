import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  useRouter,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { awardPoints } from "@/lib/points";
import { installConnectivitySync } from "@/sync/sync-engine";
import appCss from "../styles.css?url";
import {
  BookOpen,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Notebook,
  Trophy,
  Users,
  Wand2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";

type GradeOption = {
  id: string;
  name_ar: string;
};

type TrackOption = {
  id: string;
  grade_id: string;
  name_ar: string;
};

type StudentProfileState = {
  student_grade_id: string | null;
  student_track_id: string | null;
  student_semester: number | null;
};

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#1f6f6a" },
      { title: "منصة التعلم دون إنترنت" },
      {
        name: "description",
        content:
          "منصة تعليمية عربية offline-first للطلاب في بيئات الاتصال الضعيف، مع منهاج رسمي ونقاط وأدوات ذكاء اصطناعي.",
      },
      { name: "author", content: "Offline Learning Platform" },
      { property: "og:title", content: "منصة التعلم دون إنترنت" },
      {
        property: "og:description",
        content:
          "تعلم عربي موثوق للطلاب في بيئات الاتصال الضعيف، مع منهاج رسمي ونقاط وأدوات ذكاء اصطناعي.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icon-192.png" },
      { rel: "apple-touch-icon", href: "/icon-192.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700;800&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <AuthProvider>
      <AppFrame />
    </AuthProvider>
  );
}

function AppFrame() {
  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <StudentProfileGate>
        <Outlet />
      </StudentProfileGate>
      <Toaster position="top-center" richColors />
    </div>
  );
}

function StudentProfileGate({ children }: { children: ReactNode }) {
  const { user, role } = useAuth();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<StudentProfileState | null>(null);
  const [grades, setGrades] = useState<GradeOption[]>([]);
  const [tracks, setTracks] = useState<TrackOption[]>([]);
  const [gradeId, setGradeId] = useState("");
  const [trackId, setTrackId] = useState("");
  const [semester, setSemester] = useState<1 | 2>(1);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || role !== "student") {
      setProfile(null);
      return;
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, role]);

  const gradeTracks = useMemo(
    () => tracks.filter((track) => track.grade_id === gradeId),
    [gradeId, tracks],
  );
  const profileNeedsTrack =
    profile?.student_grade_id &&
    tracks.filter((track) => track.grade_id === profile.student_grade_id).length > 0;
  const ready =
    role !== "student" ||
    (profile?.student_grade_id &&
      profile.student_semester &&
      (!profileNeedsTrack || profile.student_track_id));

  async function load() {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [profileResult, gradesResult, tracksResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("student_grade_id, student_track_id, student_semester")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("curriculum_grades")
          .select("id, name_ar")
          .eq("is_active", true)
          .order("sort_order"),
        supabase
          .from("curriculum_tracks")
          .select("id, grade_id, name_ar")
          .eq("is_active", true)
          .order("sort_order"),
      ]);

      if (profileResult.error) throw profileResult.error;
      if (gradesResult.error) throw gradesResult.error;
      if (tracksResult.error) throw tracksResult.error;

      const nextProfile = profileResult.data ?? {
        student_grade_id: null,
        student_track_id: null,
        student_semester: null,
      };
      const nextGrades = (gradesResult.data ?? []) as GradeOption[];
      const nextTracks = (tracksResult.data ?? []) as TrackOption[];

      setProfile(nextProfile);
      setGrades(nextGrades);
      setTracks(nextTracks);
      setGradeId(nextProfile.student_grade_id ?? nextGrades[0]?.id ?? "");
      setTrackId(nextProfile.student_track_id ?? "");
      setSemester((nextProfile.student_semester as 1 | 2 | null) ?? 1);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "تعذّر تحميل إعداد الصف. تأكد من تطبيق migrations ثم أعد تحميل الصفحة.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile() {
    if (!user || !gradeId) return;
    if (gradeTracks.length > 0 && !trackId) {
      setError("اختر المسار المناسب لهذا الصف.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          student_grade_id: gradeId,
          student_track_id: gradeTracks.length > 0 ? trackId : null,
          student_semester: semester,
        })
        .eq("user_id", user.id);
      if (updateError) throw updateError;

      try {
        const points = await awardPoints({
          actionType: "student_profile_completed",
          reason: "نقاط بداية بعد اختيار الصف",
          idempotencyKey: `student-profile-completed:${user.id}`,
        });
        if (points.awarded && points.points_change > 0) {
          toast.success(`تم منحك ${points.points_change} نقطة بداية لاستخدام أدوات التعلم.`);
        }
      } catch {
        // Profile setup should not fail if starter points could not be awarded.
      }

      setProfile({
        student_grade_id: gradeId,
        student_track_id: gradeTracks.length > 0 ? trackId : null,
        student_semester: semester,
      });
      toast.success("تم حفظ الصف والفصل بنجاح.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "تعذّر حفظ إعداد الطالب.");
    } finally {
      setSaving(false);
    }
  }

  if (!user || role !== "student") return <>{children}</>;

  if (loading || role === null) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  if (ready) return <>{children}</>;

  return (
    <main className="learning-shell flex flex-1 items-center justify-center px-4 py-10" dir="rtl">
      <section className="w-full max-w-2xl rounded-[2rem] border border-border bg-card p-6 shadow-panel sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
            <GraduationCap className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold">اختر صفك الدراسي</h1>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">
              نحتاج الصف والفصل حتى نعرض المنهاج الصحيح، ونرتب لوحة المتفوقين حسب الصف، ونربط أدوات
              AI بالمحتوى المناسب.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
            {error}
          </div>
        )}

        {grades.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm leading-7 text-warning">
            لا توجد صفوف محملة من قاعدة البيانات. طبّق migrations ونفّذ reload schema ثم أعد تحميل
            الصفحة.
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-bold text-muted-foreground">الصف</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {grades.map((grade) => (
                  <button
                    key={grade.id}
                    type="button"
                    onClick={() => {
                      setGradeId(grade.id);
                      setTrackId("");
                    }}
                    className={`rounded-2xl border px-3 py-2 text-sm font-bold transition ${
                      gradeId === grade.id
                        ? "border-brand bg-brand/10 text-brand"
                        : "border-border bg-surface hover:bg-secondary"
                    }`}
                  >
                    {grade.name_ar}
                  </button>
                ))}
              </div>
            </div>

            {gradeTracks.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground">المسار</p>
                <select
                  value={trackId}
                  onChange={(event) => setTrackId(event.target.value)}
                  className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm font-bold"
                >
                  <option value="">اختر المسار</option>
                  {gradeTracks.map((track) => (
                    <option key={track.id} value={track.id}>
                      {track.name_ar}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold text-muted-foreground">الفصل</p>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary/60 p-1.5">
                {[1, 2].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSemester(value as 1 | 2)}
                    className={`rounded-xl px-3 py-2 text-sm font-bold ${
                      semester === value ? "bg-card shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    الفصل {value === 1 ? "الأول" : "الثاني"}
                  </button>
                ))}
              </div>
            </div>

            <Button
              variant="premium"
              size="lg"
              className="w-full"
              onClick={() => void saveProfile()}
              disabled={saving || !gradeId || (gradeTracks.length > 0 && !trackId)}
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <GraduationCap className="size-4" />
              )}
              حفظ وبدء التعلم
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}

function AppHeader() {
  const { user, role, displayName, signOut, canAccessAdmin, loading } = useAuth();
  const router = useRouter();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => {
      const next = navigator.onLine;
      setOnline((previous) => {
        if (previous && !next) toast.warning("انقطع الاتصال. سيتم حفظ تقدمك محليًا.");
        if (!previous && next) toast.success("عاد الاتصال. جاري مزامنة العمل المحفوظ.");
        return next;
      });
    };

    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    return installConnectivitySync((summary) => {
      if (!summary.online) return;
      if (summary.pushed > 0) toast.success(`تمت مزامنة ${summary.pushed} عملية محفوظة محليًا.`);
      if (summary.failed > 0) toast.warning("بعض العمليات لم تُزامن بعد وسيعاد المحاولة لاحقًا.");
    });
  }, [user]);

  const roleLabel =
    role === null ? "..." : role === "teacher" ? "معلم" : role === "admin" ? "مشرف" : "طالب";
  const isStudent = role === "student";
  const isTeacher = role === "teacher";
  const isAdmin = role === "admin" && canAccessAdmin;

  return (
    <header
      className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-xl"
      dir="rtl"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
            <GraduationCap className="size-5" />
          </div>
          <div className="hidden min-w-0 sm:block">
            <p className="text-xs font-semibold text-muted-foreground">Offline-First Learning</p>
            <p className="truncate text-sm font-bold leading-tight">منصة التعلم دون إنترنت</p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center justify-end gap-2">
          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold sm:inline-flex ${
              online
                ? "border-success/40 bg-success/10 text-success"
                : "border-warning/40 bg-warning/10 text-warning"
            }`}
            title={online ? "متصل بالإنترنت" : "بدون اتصال، يعمل محليًا"}
          >
            {online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
            {online ? "متصل" : "بدون اتصال"}
          </span>

          {user ? (
            <>
              {isStudent && (
                <>
                  <NavButton to="/curriculum" icon={GraduationCap} label="المنهاج" />
                  <NavButton to="/leaderboard" icon={Trophy} label="المتفوقون" />
                  <NavButton to="/courses" icon={BookOpen} label="الدورات" />
                  <NavButton to="/notebook" icon={Notebook} label="دفتري" hideBelow="md" />
                  <NavButton to="/deck" icon={Layers} label="مكتبتي" hideBelow="md" />
                </>
              )}

              {isTeacher && (
                <>
                  <NavButton
                    to="/curriculum/admin"
                    icon={GraduationCap}
                    label="المنهاج"
                    hideBelow="md"
                  />
                  <NavButton to="/leaderboard" icon={Trophy} label="المتفوقون" hideBelow="md" />
                  <NavButton to="/teacher" icon={LayoutDashboard} label="لوحة المعلم" />
                  <NavButton
                    to="/teacher/assistant"
                    icon={Wand2}
                    label="مساعد المعلم"
                    hideBelow="md"
                  />
                </>
              )}

              {isAdmin && (
                <>
                  <NavButton to="/curriculum/admin" icon={GraduationCap} label="المنهاج" />
                  <NavButton to="/leaderboard" icon={Trophy} label="المتفوقون" />
                  <NavButton to="/teacher" icon={LayoutDashboard} label="المحتوى" />
                  <NavButton to="/admin" icon={Users} label="الإدارة" />
                </>
              )}

              <span className="hidden px-2 text-xs text-muted-foreground md:inline">
                {displayName || "..."} · {loading ? "..." : roleLabel}
              </span>
              <Button
                variant="soft"
                size="sm"
                onClick={async () => {
                  await signOut();
                  toast.success("تم تسجيل الخروج بنجاح.");
                  router.navigate({ to: "/" });
                }}
                className="gap-1.5"
              >
                <LogOut className="size-4" />
                <span className="hidden sm:inline">خروج</span>
              </Button>
            </>
          ) : (
            <Link to="/auth">
              <Button variant="premium" size="sm" className="gap-1.5">
                <LogIn className="size-4" />
                دخول / تسجيل
              </Button>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function NavButton({
  to,
  icon: Icon,
  label,
  hideBelow = "sm",
}: {
  to: string;
  icon: ComponentType<{ className?: string }>;
  label: string;
  hideBelow?: "sm" | "md";
}) {
  return (
    <Link to={to as never}>
      <Button variant="ghost" size="sm" className="gap-1.5">
        <Icon className="size-4" />
        <span className={hideBelow === "md" ? "hidden md:inline" : "hidden sm:inline"}>
          {label}
        </span>
      </Button>
    </Link>
  );
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4" dir="rtl">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">الصفحة غير موجودة</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          الصفحة التي تبحث عنها غير متوفرة أو تم نقلها.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

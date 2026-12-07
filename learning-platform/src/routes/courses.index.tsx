import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BookOpen, Loader2, Sparkles, Wifi, WifiOff } from "lucide-react";
import { offlineDb, type CachedCourse } from "@/offline/db";

type CourseRow = {
  id: string;
  title: string;
  description: string;
  level_label: string;
  cover_tone: string;
  is_published: boolean;
  teacher_id: string;
  lesson_count?: number;
};

export const Route = createFileRoute("/courses/")({
  head: () => ({
    meta: [
      { title: "الدورات — منصة التعلم بدون إنترنت" },
      { name: "description", content: "تصفح الدورات المتاحة وابدأ التعلم." },
    ],
  }),
  component: CoursesPage,
});

function CoursesPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth", search: { redirect: "/courses" } });
    }
  }, [authLoading, user, navigate]);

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
    if (!user) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const { data, error: err } = await supabase
        .from("courses")
        .select("id, title, description, level_label, cover_tone, is_published, teacher_id")
        .eq("is_published", true)
        .order("updated_at", { ascending: false });
      if (err) throw err;

      const courseList = data ?? [];

      // Single batch query for all lesson counts — avoids N+1
      const { data: lessonRows } = courseList.length
        ? await supabase
            .from("lessons")
            .select("course_id")
            .in("course_id", courseList.map((c) => c.id))
        : { data: [] };

      const countMap = new Map<string, number>();
      (lessonRows ?? []).forEach((l) => {
        countMap.set(l.course_id, (countMap.get(l.course_id) ?? 0) + 1);
      });

      const mapped = courseList.map((c) => ({ ...c, lesson_count: countMap.get(c.id) ?? 0 }));
      setCourses(mapped);
      await offlineDb.courses.bulkPut(mapped.map(toCachedCourse));
    } catch (err) {
      const cachedCourses = (await offlineDb.courses.toArray()).filter((course) => course.isPublished);
      if (cachedCourses.length) {
        setCourses(cachedCourses.map(fromCachedCourse));
        setError("تعذّر الاتصال بالسحابة. يتم عرض الدورات المحفوظة محليًا.");
      } else {
        const cachedLessons = await offlineDb.lessons.toArray();
        const grouped = new Map<string, CourseRow>();
        cachedLessons.forEach((l) => {
          if (!grouped.has(l.courseId)) {
            grouped.set(l.courseId, {
              id: l.courseId,
              title: "دورة محفوظة محليًا",
              description: "متاحة بدون إنترنت",
              level_label: "محلي",
              cover_tone: "sage",
              is_published: true,
              teacher_id: "",
              lesson_count: 0,
            });
          }
          grouped.get(l.courseId)!.lesson_count = (grouped.get(l.courseId)!.lesson_count ?? 0) + 1;
        });
        setCourses(Array.from(grouped.values()));
        setError(err instanceof Error ? err.message : "تعذر تحميل الدورات.");
      }
    } finally {
      setLoading(false);
    }
  }

  function toCachedCourse(course: CourseRow): CachedCourse {
    const now = new Date().toISOString();
    return {
      id: course.id,
      teacherId: course.teacher_id,
      title: course.title,
      description: course.description,
      levelLabel: course.level_label,
      coverTone: course.cover_tone,
      isPublished: course.is_published,
      lessonCount: course.lesson_count ?? 0,
      downloadedAt: now,
      updatedAt: now,
    };
  }

  function fromCachedCourse(course: CachedCourse): CourseRow {
    return {
      id: course.id,
      teacher_id: course.teacherId,
      title: course.title,
      description: course.description,
      level_label: course.levelLabel,
      cover_tone: course.coverTone,
      is_published: course.isPublished,
      lesson_count: course.lessonCount,
    };
  }

  if (authLoading || !user) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">الدورات المتاحة</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              اختر دورة لبدء أو متابعة التعلم. كل تقدم يُحفظ محليًا أولًا.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-2 text-sm font-semibold">
            {online ? (
              <>
                <Wifi className="size-4 text-primary" /> متصل
              </>
            ) : (
              <>
                <WifiOff className="size-4 text-warning" /> بدون إنترنت — يعرض المحفوظ
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm font-semibold">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-48 animate-pulse rounded-3xl bg-muted" />
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center">
            <Sparkles className="mx-auto mb-3 size-10 text-primary" />
            <p className="text-lg font-bold">لا توجد دورات منشورة بعد.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              إذا كنت معلمًا، توجّه إلى لوحة المعلم لإنشاء دورتك الأولى.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <Link
                key={c.id}
                to="/courses/$courseId"
                params={{ courseId: c.id }}
                className="group flex flex-col justify-between rounded-3xl border border-border bg-card p-5 shadow-panel transition-all hover:-translate-y-0.5 hover:shadow-soft"
              >
                <div>
                  <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
                    <BookOpen className="size-6" />
                  </div>
                  <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground">
                    {c.level_label}
                  </span>
                  <h3 className="mt-3 text-xl font-bold leading-tight">{c.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">
                    {c.description || "دورة جاهزة للتعلم — اضغط للبدء."}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{c.lesson_count} درس</span>
                  <span className="font-bold text-primary group-hover:underline">ابدأ ←</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

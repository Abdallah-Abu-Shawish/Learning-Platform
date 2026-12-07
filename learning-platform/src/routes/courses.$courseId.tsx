import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowRight, BookOpen, Download, FileText, Loader2, PlayCircle } from "lucide-react";
import { offlineDb } from "@/offline/db";
import type { CachedCourse, CachedLesson } from "@/offline/db";

type Course = {
  id: string;
  title: string;
  description: string;
  level_label: string;
};

type Lesson = {
  id: string;
  title: string;
  summary: string;
  content_type: "text" | "pdf" | "video";
  duration_minutes: number;
  sort_order: number;
  content_text: string;
  asset_url: string | null;
  course_id: string;
  downloadable: boolean;
};

export const Route = createFileRoute("/courses/$courseId")({
  head: () => ({
    meta: [{ title: "تفاصيل الدورة — منصة التعلم بدون إنترنت" }],
  }),
  component: CourseDetail,
});

function CourseDetail() {
  const { courseId } = Route.useParams();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [fromCache, setFromCache] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth", search: { redirect: `/courses/${courseId}` } });
    }
  }, [authLoading, user, navigate, courseId]);

  useEffect(() => {
    if (!user) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, courseId]);

  async function load() {
    setLoading(true);
    setFromCache(false);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const [{ data: c }, { data: ls }, { data: prog }] = await Promise.all([
        supabase.from("courses").select("id, title, description, level_label, teacher_id, cover_tone, is_published").eq("id", courseId).maybeSingle(),
        supabase
          .from("lessons")
          .select("id, title, summary, content_type, duration_minutes, sort_order, content_text, asset_url, course_id, downloadable")
          .eq("course_id", courseId)
          .order("sort_order"),
        supabase.from("lesson_progress").select("lesson_id, progress_percent").eq("user_id", user!.id),
      ]);
      if (!c) throw new Error("not found");
      const lessonRows = (ls ?? []) as Lesson[];
      setCourse(c);
      setLessons(lessonRows);

      const now = new Date().toISOString();
      await offlineDb.courses.put({
        id: c.id,
        teacherId: c.teacher_id,
        title: c.title,
        description: c.description,
        levelLabel: c.level_label,
        coverTone: c.cover_tone,
        isPublished: c.is_published,
        lessonCount: lessonRows.length,
        downloadedAt: now,
        updatedAt: now,
      });
      if (lessonRows.length) {
        await offlineDb.lessons.bulkPut(lessonRows.map((l) => toCachedLesson(l, now)));
      }

      const localProg = await offlineDb.progress.toArray();
      const map: Record<string, number> = {};
      (prog ?? []).forEach((p) => {
        map[p.lesson_id] = p.progress_percent;
      });
      localProg.forEach((p) => {
        map[p.lessonId] = Math.max(map[p.lessonId] ?? 0, p.progressPercent);
      });
      setProgress(map);
    } catch {
      const [cachedCourse, cachedLessons, localProg] = await Promise.all([
        offlineDb.courses.get(courseId),
        offlineDb.lessons.where("courseId").equals(courseId).sortBy("updatedAt"),
        offlineDb.progress.toArray(),
      ]);
      if (cachedCourse) setCourse(fromCachedCourse(cachedCourse));
      else if (cachedLessons.length) {
        setCourse({
          id: courseId,
          title: "دورة محفوظة محليًا",
          description: "هذه الدورة متاحة من النسخة المحلية.",
          level_label: "محلي",
        });
      }
      setLessons(cachedLessons.map((lesson, index) => fromCachedLesson(lesson, index)));
      const map: Record<string, number> = {};
      localProg.forEach((p) => {
        map[p.lessonId] = p.progressPercent;
      });
      setProgress(map);
      setFromCache(true);
    } finally {
      setLoading(false);
    }
  }

  async function downloadAll() {
    setDownloadingAll(true);
    try {
      const now = new Date().toISOString();
      if (course) {
        await offlineDb.courses.put({
          id: course.id,
          teacherId: "",
          title: course.title,
          description: course.description,
          levelLabel: course.level_label,
          coverTone: "sage",
          isPublished: true,
          lessonCount: lessons.length,
          downloadedAt: now,
          updatedAt: now,
        });
      }
      const cached: CachedLesson[] = lessons.map((l) => toCachedLesson(l, now));
      await offlineDb.lessons.bulkPut(cached);
    } finally {
      setDownloadingAll(false);
    }
  }

  function toCachedLesson(lesson: Lesson, timestamp: string): CachedLesson {
    return {
      id: lesson.id,
      courseId: lesson.course_id,
      title: lesson.title,
      summary: lesson.summary,
      kind: lesson.content_type,
      body: lesson.content_text,
      assetUrl: lesson.asset_url ?? undefined,
      durationMinutes: lesson.duration_minutes,
      downloadedAt: timestamp,
      updatedAt: timestamp,
    };
  }

  function fromCachedLesson(lesson: CachedLesson, sortOrder = 0): Lesson {
    return {
      id: lesson.id,
      course_id: lesson.courseId,
      title: lesson.title,
      summary: lesson.summary,
      content_type: lesson.kind,
      duration_minutes: lesson.durationMinutes,
      sort_order: sortOrder,
      content_text: lesson.body,
      asset_url: lesson.assetUrl ?? null,
      downloadable: true,
    };
  }

  function fromCachedCourse(course: CachedCourse): Course {
    return {
      id: course.id,
      title: course.title,
      description: course.description,
      level_label: course.levelLabel,
    };
  }

  if (authLoading || !user || loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  if (!course) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 text-center" dir="rtl">
        <div>
          <p className="text-lg font-bold">الدورة غير موجودة أو غير منشورة.</p>
          <Link to="/courses" className="mt-3 inline-block text-primary font-bold">العودة للدورات</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link to="/courses" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">
          <ArrowRight className="size-4" /> كل الدورات
        </Link>

        <div className="rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-8">
          {fromCache && (
            <div className="mb-4 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-2 text-sm font-semibold">
              يتم عرض هذه الدورة من النسخة المحفوظة محليًا.
            </div>
          )}
          <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground">
            {course.level_label}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{course.title}</h1>
          <p className="mt-2 text-base leading-7 text-muted-foreground">{course.description}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button variant="premium" onClick={() => void downloadAll()} disabled={downloadingAll || lessons.length === 0}>
              {downloadingAll ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              تنزيل كل الدروس للاستخدام بدون نت
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">الدروس ({lessons.length})</h2>
          {lessons.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              لا توجد دروس في هذه الدورة بعد.
            </div>
          ) : (
            lessons.map((l, i) => {
              const Icon = l.content_type === "video" ? PlayCircle : l.content_type === "pdf" ? FileText : BookOpen;
              const pct = progress[l.id] ?? 0;
              return (
                <Link
                  key={l.id}
                  to="/lessons/$lessonId"
                  params={{ lessonId: l.id }}
                  className="flex items-start gap-4 rounded-3xl border border-border bg-card p-4 shadow-panel transition-all hover:-translate-y-0.5"
                >
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground font-bold">
                    {i + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-bold leading-6">{l.title}</h3>
                      <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground">
                        {l.duration_minutes} د
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{l.summary}</p>
                    <div className="mt-3 flex items-center gap-3">
                      <Icon className="size-4 text-primary" />
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs font-bold text-muted-foreground">{pct}%</span>
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </main>
  );
}

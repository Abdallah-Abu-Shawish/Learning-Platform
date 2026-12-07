import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { arabicErrorMessage } from "@/lib/errors";
import { offlineDb, makeClientEventId, queueSync, type CachedCourse } from "@/offline/db";
import { runOfflineFirstSync } from "@/sync/sync-engine";
import { BookOpen, Edit3, Eye, EyeOff, Loader2, Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";

type Course = {
  id: string;
  title: string;
  description: string;
  level_label: string;
  is_published: boolean;
  lesson_count?: number;
  local_pending?: boolean;
};

export const Route = createFileRoute("/teacher/")({
  head: () => ({
    meta: [{ title: "لوحة المعلم — منصة التعلم بدون إنترنت" }],
  }),
  component: TeacherDashboard,
});

function TeacherDashboard() {
  const { user, role, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [level, setLevel] = useState("عام");

  useEffect(() => {
    // Wait for auth AND role to settle before any redirect decisions.
    // role === null means it's still being resolved — never redirect in that state.
    if (authLoading) return;
    if (!user) {
      navigate({ to: "/auth", search: { redirect: "/teacher" } });
      return;
    }
    if (role === null) return;
    // Only redirect away if role is DEFINITIVELY "student".
    // Never redirect if role is null (still loading) — that caused teachers
    // to bounce to /courses during the async DB resolution window.
    if (role === "student") {
      navigate({ to: "/courses" });
    }
  }, [authLoading, user, role, navigate]);

  useEffect(() => {
    if (!user || (role !== "teacher" && role !== "admin")) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, role]);

  async function load() {
    setLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("courses")
        .select("id, title, description, level_label, cover_tone, is_published, teacher_id")
        .eq("teacher_id", user!.id)
        .order("updated_at", { ascending: false });

      if (error) throw error;

      const withCounts = await Promise.all(
        (data ?? []).map(async (c) => {
          const { count } = await supabase
            .from("lessons")
            .select("id", { count: "exact", head: true })
            .eq("course_id", c.id);
          return { ...c, lesson_count: count ?? 0 };
        }),
      );
      setCourses(withCounts);
      await offlineDb.courses.bulkPut(withCounts.map((course) => toCachedCourse(course)));
    } catch (error) {
      const cached = await offlineDb.courses.where("teacherId").equals(user!.id).toArray();
      setCourses(cached.map(fromCachedCourse));
      if (cached.length) toast.info("يتم عرض دوراتك المحفوظة محليًا.");
      else toast.error(arabicErrorMessage(error, "تعذّر تحميل دوراتك."));
    } finally {
      setLoading(false);
    }
  }

  async function createCourse() {
    if (!title.trim()) return;
    setCreating(true);
    const id = crypto.randomUUID();
    const clientUpdatedAt = new Date().toISOString();
    const payload = {
      id,
      teacher_id: user!.id,
      title: title.trim(),
      description: description.trim(),
      level_label: level.trim() || "عام",
      cover_tone: "sage",
      is_published: false,
    };

    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase.from("courses").insert(payload).select().single();
      if (error) throw error;
      await offlineDb.courses.put(toCachedCourse({ ...data, lesson_count: 0 }));
      toast.success("تم إنشاء الدورة.");
      void load();
    } catch (error) {
      await offlineDb.courses.put({
        id,
        teacherId: user!.id,
        title: payload.title,
        description: payload.description,
        levelLabel: payload.level_label,
        coverTone: payload.cover_tone,
        isPublished: payload.is_published,
        lessonCount: 0,
        downloadedAt: clientUpdatedAt,
        updatedAt: clientUpdatedAt,
        dirty: true,
      });
      await queueSync({
        clientEventId: makeClientEventId("course"),
        entityType: "course",
        entityId: id,
        operation: "upsert",
        payload: {
          id,
          teacherId: user!.id,
          title: payload.title,
          description: payload.description,
          levelLabel: payload.level_label,
          coverTone: payload.cover_tone,
          isPublished: payload.is_published,
          clientUpdatedAt,
        },
      });
      const cachedCreated = await offlineDb.courses.get(id);
      if (cachedCreated) setCourses((current) => [fromCachedCourse(cachedCreated), ...current]);
      if (navigator.onLine) {
        const summary = await runOfflineFirstSync();
        toast[summary.failed ? "warning" : "success"](
          summary.failed ? "تم حفظ الدورة محليًا وستُعاد المحاولة لاحقًا." : "تم إنشاء الدورة ومزامنتها.",
        );
      } else {
        toast.success("تم حفظ الدورة محليًا. ستُزامن عند عودة الاتصال.");
      }
    }
    setTitle("");
    setDescription("");
    setLevel("عام");
    setShowForm(false);
    setCreating(false);
  }

  function toCachedCourse(course: {
    id: string;
    teacher_id: string;
    title: string;
    description: string;
    level_label: string;
    cover_tone?: string;
    is_published: boolean;
    lesson_count?: number;
  }): CachedCourse {
    const now = new Date().toISOString();
    return {
      id: course.id,
      teacherId: course.teacher_id,
      title: course.title,
      description: course.description,
      levelLabel: course.level_label,
      coverTone: course.cover_tone ?? "sage",
      isPublished: course.is_published,
      lessonCount: course.lesson_count ?? 0,
      downloadedAt: now,
      updatedAt: now,
    };
  }

  function fromCachedCourse(course: CachedCourse): Course {
    return {
      id: course.id,
      title: course.title,
      description: course.description,
      level_label: course.levelLabel,
      is_published: course.isPublished,
      lesson_count: course.lessonCount,
      local_pending: course.dirty,
    };
  }

  async function togglePublish(c: Course) {
    const { error } = await supabase
      .from("courses")
      .update({ is_published: !c.is_published })
      .eq("id", c.id);
    if (error) toast.error(arabicErrorMessage(error, "تعذّر تحديث حالة النشر."));
    else {
      toast.success(c.is_published ? "تم إخفاء الدورة." : "تم نشر الدورة.");
      void load();
    }
  }

  async function deleteCourse(c: Course) {
    if (!confirm(`حذف الدورة "${c.title}" نهائيًا؟`)) return;
    // delete lessons first (no FK cascade)
    await supabase.from("lessons").delete().eq("course_id", c.id);
    const { error } = await supabase.from("courses").delete().eq("id", c.id);
    if (error) toast.error(arabicErrorMessage(error, "تعذّر حذف الدورة."));
    else {
      toast.success("تم الحذف.");
      void load();
    }
  }

  // Show spinner while auth is loading OR while role is still null
  // (prevents rendering teacher UI before permissions are confirmed)
  if (authLoading || (user && role === null) || loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">لوحة المعلم</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              أنشئ دوراتك، أضف الدروس، وانشرها للطلاب.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/teacher/assistant">
              <Button variant="soft"><Wand2 className="size-4" /> مساعد AI</Button>
            </Link>
            <Button variant="premium" onClick={() => setShowForm(!showForm)}>
              <Plus className="size-4" /> دورة جديدة
            </Button>
          </div>
        </div>

        {showForm && (
          <div className="rounded-3xl border border-border bg-card p-6 shadow-panel">
            <h2 className="mb-4 text-lg font-bold">إنشاء دورة جديدة</h2>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="t">عنوان الدورة</Label>
                <Input id="t" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: الفيزياء للصف العاشر" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="d">وصف مختصر</Label>
                <Textarea id="d" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="l">المستوى</Label>
                <Input id="l" value={level} onChange={(e) => setLevel(e.target.value)} placeholder="عام / ابتدائي / متوسط" />
              </div>
              <div className="flex gap-2">
                <Button variant="premium" onClick={() => void createCourse()} disabled={creating || !title.trim()}>
                  {creating && <Loader2 className="size-4 animate-spin" />}
                  حفظ الدورة
                </Button>
                <Button variant="soft" onClick={() => setShowForm(false)}>إلغاء</Button>
              </div>
            </div>
          </div>
        )}

        {courses.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center">
            <BookOpen className="mx-auto mb-3 size-10 text-primary" />
            <p className="text-lg font-bold">لا توجد دورات بعد.</p>
            <p className="mt-1 text-sm text-muted-foreground">ابدأ بإنشاء دورتك الأولى.</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {courses.map((c) => (
              <div key={c.id} className="rounded-3xl border border-border bg-card p-5 shadow-panel">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-bold">{c.title}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          c.is_published
                            ? "bg-success/15 text-success"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {c.is_published ? "منشورة" : "مسوّدة"}
                      </span>
                      {c.local_pending && (
                        <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-bold text-warning">
                          محفوظة محليًا
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{c.description || "—"}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {c.lesson_count} درس · المستوى: {c.level_label}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link to="/teacher/$courseId" params={{ courseId: c.id }}>
                      <Button variant="soft" size="sm">
                        <Edit3 className="size-4" /> إدارة الدروس
                      </Button>
                    </Link>
                    <Button variant="soft" size="sm" onClick={() => void togglePublish(c)} disabled={c.local_pending}>
                      {c.is_published ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      {c.is_published ? "إخفاء" : "نشر"}
                    </Button>
                    <Button variant="soft" size="sm" onClick={() => void deleteCourse(c)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

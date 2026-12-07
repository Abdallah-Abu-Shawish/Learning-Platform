import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { arabicErrorMessage } from "@/lib/errors";
import { offlineDb, makeClientEventId, queueSync, type CachedLesson } from "@/offline/db";
import { runOfflineFirstSync } from "@/sync/sync-engine";
import { ArrowRight, CheckCircle2, Link as LinkIcon, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

type Lesson = {
  id: string;
  title: string;
  summary: string;
  content_text: string;
  content_type: "text" | "pdf" | "video";
  asset_url: string | null;
  duration_minutes: number;
  sort_order: number;
  local_pending?: boolean;
};

type QuizQuestionDraft = {
  prompt: string;
  options: [string, string, string, string];
  correct_option: number;
  explanation: string;
};

type QuizRow = { id: string; title: string; passing_score: number };

const emptyQuestion = (): QuizQuestionDraft => ({
  prompt: "",
  options: ["", "", "", ""],
  correct_option: 0,
  explanation: "",
});

export const Route = createFileRoute("/teacher/$courseId")({
  head: () => ({ meta: [{ title: "إدارة دورة — لوحة المعلم" }] }),
  component: ManageCourse,
});

function ManageCourse() {
  const { courseId } = Route.useParams();
  const { user, role, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [courseTitle, setCourseTitle] = useState("");
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [quizLessonId, setQuizLessonId] = useState<string | null>(null);
  const [quizId, setQuizId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState("اختبار قصير");
  const [passingScore, setPassingScore] = useState(60);
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([emptyQuestion()]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizSaving, setQuizSaving] = useState(false);

  // form state
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"text" | "pdf" | "video">("text");
  const [duration, setDuration] = useState(10);
  const [assetFile, setAssetFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");

  useEffect(() => {
    // Wait for both auth AND role to settle — role===null means DB hasn't returned yet
    if (authLoading) return;
    if (!user) navigate({ to: "/auth", search: { redirect: `/teacher/${courseId}` } });
    else if (role === null) return;
    else if (role !== "teacher" && role !== "admin") {
      navigate({ to: "/courses" });
    }
  }, [authLoading, user, role, navigate, courseId]);

  useEffect(() => {
    if (!user || (role !== "teacher" && role !== "admin")) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, role, courseId]);

  async function load() {
    setLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const [{ data: c, error: courseError }, { data: ls, error: lessonsError }] = await Promise.all([
        supabase.from("courses").select("title").eq("id", courseId).maybeSingle(),
        supabase
          .from("lessons")
          .select("id, title, summary, content_text, content_type, asset_url, duration_minutes, sort_order")
          .eq("course_id", courseId)
          .order("sort_order"),
      ]);
      if (courseError || lessonsError) throw courseError ?? lessonsError;
      const rows = (ls ?? []) as Lesson[];
      setCourseTitle(c?.title ?? "");
      setLessons(rows);
      const now = new Date().toISOString();
      if (rows.length) await offlineDb.lessons.bulkPut(rows.map((lesson) => toCachedLesson(lesson, now)));
    } catch (error) {
      const [course, cachedLessons] = await Promise.all([
        offlineDb.courses.get(courseId),
        offlineDb.lessons.where("courseId").equals(courseId).toArray(),
      ]);
      setCourseTitle(course?.title ?? "دورة محفوظة محليًا");
      setLessons(cachedLessons.map((lesson, index) => fromCachedLesson(lesson, index)));
      if (cachedLessons.length) toast.info("يتم عرض الدروس المحفوظة محليًا.");
      else toast.error(arabicErrorMessage(error, "تعذّر تحميل بيانات الدورة."));
    } finally {
      setLoading(false);
    }
  }

  async function addLesson() {
    if (!title.trim()) return;
    setSaving(true);
    const id = crypto.randomUUID();
    const clientUpdatedAt = new Date().toISOString();
    let assetUrl = kind === "video" ? videoUrl.trim() || null : null;

    if (assetFile && !navigator.onLine) {
      toast.error("رفع الملفات يحتاج اتصالًا بالإنترنت. احفظ الدرس كنص الآن أو أعد المحاولة عند عودة الاتصال.");
      setSaving(false);
      return;
    }

    if (assetFile) {
      const uploaded = await uploadLessonAsset(assetFile);
      if (!uploaded) {
        setSaving(false);
        return;
      }
      assetUrl = uploaded;
    }

    const lessonPayload = {
      id,
      course_id: courseId,
      title: title.trim(),
      summary: summary.trim(),
      content_text: body.trim(),
      content_type: kind,
      asset_url: assetUrl,
      duration_minutes: duration,
      sort_order: lessons.length,
      downloadable: true,
    };

    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase.from("lessons").insert(lessonPayload).select().single();
      if (error) throw error;
      await offlineDb.lessons.put(toCachedLesson(data as Lesson, clientUpdatedAt));
      toast.success("تمت إضافة الدرس.");
      void load();
    } catch (error) {
      await offlineDb.lessons.put({
        id,
        courseId,
        title: lessonPayload.title,
        summary: lessonPayload.summary,
        kind,
        body: lessonPayload.content_text,
        assetUrl: assetUrl ?? undefined,
        durationMinutes: duration,
        downloadedAt: clientUpdatedAt,
        updatedAt: clientUpdatedAt,
      });
      await queueSync({
        clientEventId: makeClientEventId("lesson"),
        entityType: "lesson",
        entityId: id,
        operation: "upsert",
        payload: {
          id,
          courseId,
          title: lessonPayload.title,
          summary: lessonPayload.summary,
          contentText: lessonPayload.content_text,
          contentType: kind,
          assetUrl,
          durationMinutes: duration,
          sortOrder: lessons.length,
          downloadable: true,
          clientUpdatedAt,
        },
      });
      const cachedCreated = await offlineDb.lessons.get(id);
      if (cachedCreated) setLessons((current) => [...current, { ...fromCachedLesson(cachedCreated), local_pending: true }]);
      if (navigator.onLine) {
        const sync = await runOfflineFirstSync();
        toast[sync.failed ? "warning" : "success"](
          sync.failed ? "تم حفظ الدرس محليًا وستُعاد المحاولة لاحقًا." : "تم حفظ الدرس ومزامنته.",
        );
      } else {
        toast.success("تم حفظ الدرس محليًا. سيُزامن عند عودة الاتصال.");
      }
    }
    setSaving(false);
    setTitle("");
    setSummary("");
    setBody("");
    setKind("text");
    setDuration(10);
    setAssetFile(null);
    setVideoUrl("");
    setShowForm(false);
  }

  function toCachedLesson(lesson: Lesson, timestamp: string): CachedLesson {
    return {
      id: lesson.id,
      courseId,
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

  function fromCachedLesson(lesson: CachedLesson, index = 0): Lesson {
    return {
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      content_text: lesson.body,
      content_type: lesson.kind,
      asset_url: lesson.assetUrl ?? null,
      duration_minutes: lesson.durationMinutes,
      sort_order: index,
      local_pending: true,
    };
  }

  async function uploadLessonAsset(file: File): Promise<string | null> {
    if (!user) return null;
    if (file.size > 50 * 1024 * 1024) {
      toast.error("حجم الملف كبير جدًا؛ الحد الأقصى 50MB.");
      return null;
    }

    const safeName = file.name
      .normalize("NFKD")
      .replace(/[^\w.\-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    const path = `${user.id}/${courseId}/${Date.now()}-${safeName || "lesson-asset"}`;
    const { error } = await supabase.storage.from("lesson-assets").upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type || undefined,
    });

    if (error) {
      toast.error(arabicErrorMessage(error, "تعذّر رفع الملف."));
      return null;
    }

    const { data } = supabase.storage.from("lesson-assets").getPublicUrl(path);
    return data.publicUrl;
  }

  async function deleteLesson(id: string) {
    if (!confirm("حذف هذا الدرس؟")) return;
    const localLesson = lessons.find((lesson) => lesson.id === id);
    if (localLesson?.local_pending) {
      await offlineDb.lessons.delete(id);
      await offlineDb.syncQueue.where("entityId").equals(id).delete();
      setLessons((current) => current.filter((lesson) => lesson.id !== id));
      toast.success("تم حذف الدرس المحلي قبل المزامنة.");
      return;
    }
    const { error } = await supabase.from("lessons").delete().eq("id", id);
    if (error) toast.error(arabicErrorMessage(error, "تعذّر حذف الدرس."));
    else {
      toast.success("تم الحذف.");
      void load();
    }
  }

  async function openQuizEditor(lessonId: string, lessonTitle: string) {
    setQuizLessonId(lessonId);
    setQuizTitle(`اختبار ${lessonTitle}`);
    setPassingScore(60);
    setQuestions([emptyQuestion()]);
    setQuizId(null);
    setQuizLoading(true);
    const { data: quiz } = await supabase
      .from("quizzes")
      .select("id, title, passing_score")
      .eq("lesson_id", lessonId)
      .maybeSingle();

    if (quiz) {
      const q = quiz as QuizRow;
      setQuizId(q.id);
      setQuizTitle(q.title);
      setPassingScore(q.passing_score);
      const { data: rows } = await supabase
        .from("quiz_questions")
        .select("prompt, options, correct_option, explanation")
        .eq("quiz_id", q.id)
        .order("sort_order");
      const mappedQuestions: QuizQuestionDraft[] = ((rows ?? []) as { prompt: string; options: unknown; correct_option: number; explanation: string }[]).map((row) => ({
          prompt: row.prompt,
          options: Array.isArray(row.options) ? ([...row.options, "", "", "", ""].slice(0, 4) as [string, string, string, string]) : ["", "", "", ""],
          correct_option: row.correct_option,
          explanation: row.explanation,
        }));
      setQuestions(mappedQuestions.length ? mappedQuestions : [emptyQuestion()]);
    }
    setQuizLoading(false);
  }

  function updateQuestion(index: number, patch: Partial<QuizQuestionDraft>) {
    setQuestions((current) => current.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  function updateOption(questionIndex: number, optionIndex: number, value: string) {
    setQuestions((current) =>
      current.map((q, i) => {
        if (i !== questionIndex) return q;
        const options = [...q.options] as [string, string, string, string];
        options[optionIndex] = value;
        return { ...q, options };
      }),
    );
  }

  async function saveQuiz() {
    if (!quizLessonId) return;
    const validQuestions = questions.filter((q) => q.prompt.trim() && q.options.every((opt) => opt.trim()));
    if (!quizTitle.trim() || validQuestions.length === 0) {
      toast.error("أضف عنوان الاختبار وسؤالًا واحدًا كاملًا على الأقل.");
      return;
    }

    setQuizSaving(true);
    const { data: savedQuiz, error: quizError } = await supabase
      .from("quizzes")
      .upsert(
        { id: quizId ?? undefined, lesson_id: quizLessonId, title: quizTitle.trim(), passing_score: passingScore },
        { onConflict: "lesson_id" },
      )
      .select("id")
      .single();

    if (quizError || !savedQuiz) {
      setQuizSaving(false);
      toast.error(arabicErrorMessage(quizError, "تعذّر حفظ الاختبار."));
      return;
    }

    await supabase.from("quiz_questions").delete().eq("quiz_id", savedQuiz.id);
    const { error: questionsError } = await supabase.from("quiz_questions").insert(
      validQuestions.map((q, index) => ({
        quiz_id: savedQuiz.id,
        prompt: q.prompt.trim(),
        options: q.options.map((opt) => opt.trim()),
        correct_option: q.correct_option,
        explanation: q.explanation.trim(),
        sort_order: index,
      })),
    );

    setQuizSaving(false);
    if (questionsError) {
      toast.error(arabicErrorMessage(questionsError, "تعذّر حفظ أسئلة الاختبار."));
      return;
    }
    setQuizId(savedQuiz.id);
    toast.success("تم حفظ الاختبار وربطه بالدرس.");
  }

  if (authLoading || (user && role === null) || loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link to="/teacher" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">
          <ArrowRight className="size-4" /> كل الدورات
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold">{courseTitle}</h1>
            <p className="mt-1 text-sm text-muted-foreground">إدارة الدروس داخل الدورة.</p>
          </div>
          <Button variant="premium" onClick={() => setShowForm(!showForm)}>
            <Plus className="size-4" /> درس جديد
          </Button>
        </div>

        {showForm && (
          <div className="rounded-3xl border border-border bg-card p-6 shadow-panel">
            <h2 className="mb-4 text-lg font-bold">إضافة درس</h2>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>العنوان</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>ملخص قصير</Label>
                <Input value={summary} onChange={(e) => setSummary(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>المحتوى النصي</Label>
                <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>نوع الدرس</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["text", "pdf", "video"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKind(k)}
                        className={`rounded-2xl border p-2 text-sm font-bold ${
                          kind === k ? "border-primary bg-secondary" : "border-border bg-surface"
                        }`}
                      >
                        {k === "text" ? "نص" : k === "pdf" ? "PDF" : "فيديو"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>المدة (دقائق)</Label>
                  <Input type="number" min={1} value={duration} onChange={(e) => setDuration(Number(e.target.value) || 1)} />
                </div>
              </div>
              {kind === "video" && (
                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5">
                    <LinkIcon className="size-4" /> رابط الفيديو
                  </Label>
                  <Input
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://..."
                    dir="ltr"
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Upload className="size-4" /> ملف مرفق اختياري
                </Label>
                <Input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.mp4,.webm"
                  onChange={(e) => setAssetFile(e.target.files?.[0] ?? null)}
                />
                {assetFile && (
                  <p className="text-xs font-semibold text-muted-foreground">
                    سيتم رفع: {assetFile.name}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="premium" onClick={() => void addLesson()} disabled={saving || !title.trim()}>
                  {saving && <Loader2 className="size-4 animate-spin" />}
                  حفظ الدرس
                </Button>
                <Button variant="soft" onClick={() => setShowForm(false)}>إلغاء</Button>
              </div>
            </div>
          </div>
        )}

        {lessons.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            لا توجد دروس بعد. أضف درسك الأول.
          </div>
        ) : (
          <div className="space-y-3">
            {lessons.map((l, i) => (
              <div key={l.id} className="flex items-start gap-4 rounded-3xl border border-border bg-card p-4">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-secondary font-bold text-secondary-foreground">
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{l.title}</h3>
                    {l.local_pending && (
                      <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-bold text-warning">
                        محفوظ محليًا
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{l.summary}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {l.content_type === "text" ? "نص" : l.content_type === "pdf" ? "PDF" : "فيديو"} · {l.duration_minutes} دقيقة
                  </p>
                </div>
                <Button variant="soft" size="sm" onClick={() => void openQuizEditor(l.id, l.title)} disabled={l.local_pending}>
                  <CheckCircle2 className="size-4" /> اختبار
                </Button>
                <Button variant="soft" size="sm" onClick={() => void deleteLesson(l.id)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        )}

        {quizLessonId && (
          <section className="rounded-3xl border border-border bg-card p-6 shadow-panel">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold">اختبار الدرس</h2>
                <p className="mt-1 text-sm text-muted-foreground">أضف أسئلة اختيار من متعدد تظهر للطالب داخل الدرس.</p>
              </div>
              <Button variant="soft" size="sm" onClick={() => setQuizLessonId(null)}>إغلاق</Button>
            </div>

            {quizLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="size-6 animate-spin text-primary" /></div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                  <div className="space-y-2">
                    <Label>عنوان الاختبار</Label>
                    <Input value={quizTitle} onChange={(e) => setQuizTitle(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>درجة النجاح</Label>
                    <Input type="number" min={1} max={100} value={passingScore} onChange={(e) => setPassingScore(Math.min(100, Math.max(1, Number(e.target.value) || 60)))} />
                  </div>
                </div>

                {questions.map((q, qi) => (
                  <div key={qi} className="rounded-2xl border border-border bg-surface p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <Label>السؤال {qi + 1}</Label>
                      {questions.length > 1 && (
                        <Button variant="soft" size="sm" onClick={() => setQuestions((current) => current.filter((_, i) => i !== qi))}>
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                    <Input value={q.prompt} onChange={(e) => updateQuestion(qi, { prompt: e.target.value })} placeholder="اكتب السؤال" />
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oi) => (
                        <div key={oi} className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => updateQuestion(qi, { correct_option: oi })}
                            className={`size-9 shrink-0 rounded-xl border text-sm font-bold ${q.correct_option === oi ? "border-primary bg-secondary text-secondary-foreground" : "border-border bg-card"}`}
                          >
                            {oi + 1}
                          </button>
                          <Input value={opt} onChange={(e) => updateOption(qi, oi, e.target.value)} placeholder={`الخيار ${oi + 1}`} />
                        </div>
                      ))}
                    </div>
                    <Textarea className="mt-3" value={q.explanation} onChange={(e) => updateQuestion(qi, { explanation: e.target.value })} placeholder="شرح اختياري للإجابة" rows={2} />
                  </div>
                ))}

                <div className="flex flex-wrap gap-2">
                  <Button variant="soft" onClick={() => setQuestions((current) => [...current, emptyQuestion()])}>
                    <Plus className="size-4" /> سؤال جديد
                  </Button>
                  <Button variant="premium" onClick={() => void saveQuiz()} disabled={quizSaving}>
                    {quizSaving && <Loader2 className="size-4 animate-spin" />}
                    حفظ الاختبار
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

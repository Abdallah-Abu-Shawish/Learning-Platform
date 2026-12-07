import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { LessonAIStudio } from "@/components/LessonAIStudio";
import { PointsWidget } from "@/components/PointsWidget";
import { supabase } from "@/integrations/supabase/client";
import { awardPoints } from "@/lib/points";
import { makeClientEventId, offlineDb, queueSync } from "@/offline/db";
import { runOfflineFirstSync } from "@/sync/sync-engine";
import { ArrowRight, CheckCircle2, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Lesson = {
  id: string;
  course_id: string;
  title: string;
  summary: string;
  content_text: string;
  content_type: "text" | "pdf" | "video";
  duration_minutes: number;
  asset_url: string | null;
};

type Quiz = {
  id: string;
  title: string;
  passing_score: number;
};

type Question = {
  id: string;
  prompt: string;
  options: string[];
  correct_option: number;
  explanation: string;
};

export const Route = createFileRoute("/lessons/$lessonId")({
  head: () => ({ meta: [{ title: "درس — منصة التعلم بدون إنترنت" }] }),
  component: LessonView,
});

function LessonView() {
  const { lessonId } = Route.useParams();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingProgress, setSavingProgress] = useState(false);
  const [fromCache, setFromCache] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth", search: { redirect: `/lessons/${lessonId}` } });
    }
  }, [authLoading, lessonId, navigate, user]);

  useEffect(() => {
    if (!user) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, user?.id]);

  async function load() {
    setLoading(true);
    setFromCache(false);
    setSubmitted(false);
    setAnswers({});
    setScore(0);

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");

      const { data: lessonRow, error: lessonError } = await supabase
        .from("lessons")
        .select(
          "id, course_id, title, summary, content_text, content_type, duration_minutes, asset_url, updated_at",
        )
        .eq("id", lessonId)
        .maybeSingle();
      if (lessonError) throw lessonError;
      if (!lessonRow) throw new Error("not found");

      const nextLesson = lessonRow as Lesson & { updated_at?: string };
      setLesson(nextLesson);
      await cacheLesson(nextLesson);

      const { data: quizRow } = await supabase
        .from("quizzes")
        .select("id, title, passing_score")
        .eq("lesson_id", lessonId)
        .eq("quiz_scope", "lesson")
        .maybeSingle();

      if (quizRow) {
        const nextQuiz = quizRow as Quiz;
        setQuiz(nextQuiz);
        const { data: questionRows } = await supabase
          .from("quiz_questions")
          .select("id, prompt, options, correct_option, explanation, sort_order")
          .eq("quiz_id", nextQuiz.id)
          .order("sort_order");
        const nextQuestions = (
          (questionRows ?? []) as Array<{
            id: string;
            prompt: string;
            options: unknown;
            correct_option: number;
            explanation: string;
            sort_order?: number;
          }>
        ).map((question) => ({
          id: question.id,
          prompt: question.prompt,
          options: Array.isArray(question.options) ? (question.options as string[]) : [],
          correct_option: question.correct_option,
          explanation: question.explanation,
        }));
        setQuestions(nextQuestions);
        await cacheQuizQuestions(nextQuiz.id, nextQuestions);
      } else {
        setQuiz(null);
        setQuestions([]);
      }

      const { data: progressRow } = await supabase
        .from("lesson_progress")
        .select("progress_percent")
        .eq("user_id", user!.id)
        .eq("lesson_id", lessonId)
        .maybeSingle();
      const localProgress = await offlineDb.progress.where("lessonId").equals(lessonId).first();
      setProgressPct(
        Math.max(progressRow?.progress_percent ?? 0, localProgress?.progressPercent ?? 0),
      );
    } catch {
      await loadFromCache();
    } finally {
      setLoading(false);
    }
  }

  async function loadFromCache() {
    const cached = await offlineDb.lessons.get(lessonId);
    if (!cached) {
      setLesson(null);
      setQuiz(null);
      setQuestions([]);
      return;
    }

    setLesson({
      id: cached.id,
      course_id: cached.courseId,
      title: cached.title,
      summary: cached.summary,
      content_text: cached.body,
      content_type: cached.kind,
      duration_minutes: cached.durationMinutes,
      asset_url: cached.assetUrl ?? null,
    });
    setFromCache(true);

    const cachedQuizId = localStorage.getItem(`lessonQuiz:${lessonId}`);
    const cachedQuestions = await offlineDb.quizQuestions.toArray();
    const lessonQuestions = cachedQuizId
      ? cachedQuestions.filter((question) => question.quizId === cachedQuizId)
      : cachedQuestions.filter((question) => question.quizId.includes(lessonId));
    if (lessonQuestions.length > 0) {
      const quizId = lessonQuestions[0].quizId;
      setQuiz({ id: quizId, title: "اختبار الدرس", passing_score: 60 });
      setQuestions(
        lessonQuestions
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((question) => ({
            id: question.id,
            prompt: question.prompt,
            options: question.options,
            correct_option: question.correctOption,
            explanation: question.explanation,
          })),
      );
    } else {
      setQuiz(null);
      setQuestions([]);
    }

    const localProgress = await offlineDb.progress.where("lessonId").equals(lessonId).first();
    setProgressPct(localProgress?.progressPercent ?? 0);
  }

  async function cacheLesson(row: Lesson & { updated_at?: string }) {
    const now = new Date().toISOString();
    await offlineDb.lessons.put({
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      summary: row.summary,
      kind: row.content_type,
      body: row.content_text,
      assetUrl: row.asset_url ?? undefined,
      durationMinutes: row.duration_minutes,
      downloadedAt: now,
      updatedAt: row.updated_at ?? now,
    });
  }

  async function cacheQuizQuestions(quizId: string, rows: Question[]) {
    localStorage.setItem(`lessonQuiz:${lessonId}`, quizId);
    await offlineDb.quizQuestions.bulkPut(
      rows.map((question, index) => ({
        id: question.id,
        quizId,
        prompt: question.prompt,
        options: question.options,
        correctOption: question.correct_option,
        questionType: "multiple_choice",
        correctOptions: [question.correct_option],
        answerText: question.options[question.correct_option] ?? "",
        explanation: question.explanation,
        sortOrder: index,
        updatedAt: new Date().toISOString(),
      })),
    );
  }

  async function saveProgress(percent: number) {
    if (!lesson) return;
    setSavingProgress(true);
    const status: "in_progress" | "completed" = percent >= 100 ? "completed" : "in_progress";
    const clientUpdatedAt = new Date().toISOString();

    await offlineDb.progress.put({
      lessonId: lesson.id,
      status,
      progressPercent: percent,
      lastPosition: "main",
      clientUpdatedAt,
      dirty: true,
    });
    await queueSync({
      clientEventId: makeClientEventId("progress"),
      entityType: "lesson_progress",
      entityId: lesson.id,
      operation: "upsert",
      payload: {
        lessonId: lesson.id,
        status,
        progressPercent: percent,
        lastPosition: "main",
        clientUpdatedAt,
      },
    });

    setProgressPct(percent);
    if (percent >= 100) await awardLessonCompletionPoints(lesson.id);
    else if (percent > 0) await awardDailyStreakPoints(lesson.id);

    if (typeof navigator !== "undefined" && navigator.onLine) {
      const summary = await runOfflineFirstSync();
      toast.success(summary.pushed > 0 ? "تم حفظ التقدم ومزامنته." : "تم حفظ التقدم محليًا.");
    } else {
      toast.success("تم حفظ التقدم محليًا. سيُزامن عند عودة الاتصال.");
    }
    setSavingProgress(false);
  }

  async function awardDailyStreakPoints(relatedLessonId: string) {
    if (!user) return;
    try {
      const result = await awardPoints({
        actionType: "daily_learning_streak",
        reason: "استمرارية تعلم يومية",
        relatedLessonId,
        idempotencyKey: `daily-streak:${new Date().toISOString().slice(0, 10)}`,
      });
      if (result.awarded && result.points_change > 0)
        toast.success(`+${result.points_change} نقاط للاستمرارية اليومية`);
    } catch {
      // Points must not block progress saving.
    }
  }

  async function awardLessonCompletionPoints(relatedLessonId: string) {
    if (!user) return;
    try {
      const [lessonResult, streakResult] = await Promise.all([
        awardPoints({
          actionType: "lesson_completed",
          reason: "إكمال درس",
          relatedLessonId,
          idempotencyKey: `lesson-completed:${relatedLessonId}`,
        }),
        awardPoints({
          actionType: "daily_learning_streak",
          reason: "استمرارية تعلم يومية",
          relatedLessonId,
          idempotencyKey: `daily-streak:${new Date().toISOString().slice(0, 10)}`,
        }),
      ]);
      const earned = [lessonResult, streakResult]
        .filter((result) => result.awarded && result.points_change > 0)
        .reduce((sum, result) => sum + result.points_change, 0);
      if (earned > 0) toast.success(`أحسنت! ربحت +${earned} نقاط.`);
    } catch {
      // Completion remains reliable even if points are temporarily unavailable.
    }
  }

  async function downloadOffline() {
    if (!lesson) return;
    await cacheLesson({ ...lesson, updated_at: new Date().toISOString() });
    if (quiz && questions.length > 0) await cacheQuizQuestions(quiz.id, questions);
    toast.success("تم حفظ الدرس والاختبار للقراءة دون إنترنت.");
  }

  async function submitQuiz() {
    if (!quiz || questions.length === 0) return;
    const correct = questions.reduce(
      (sum, question) => sum + (answers[question.id] === question.correct_option ? 1 : 0),
      0,
    );
    const computed = Math.round((correct / questions.length) * 100);
    setScore(computed);
    setSubmitted(true);

    const clientAttemptId = `attempt_${Date.now()}`;
    const clientUpdatedAt = new Date().toISOString();
    await offlineDb.quizAttempts.put({
      quizId: quiz.id,
      clientAttemptId,
      answers,
      score: computed,
      completed: true,
      clientUpdatedAt,
      dirty: true,
    });
    await queueSync({
      clientEventId: makeClientEventId("quiz"),
      entityType: "quiz_attempt",
      entityId: quiz.id,
      operation: "upsert",
      payload: {
        quizId: quiz.id,
        clientAttemptId,
        answers,
        score: computed,
        completed: true,
        clientUpdatedAt,
      },
    });

    if (typeof navigator !== "undefined" && navigator.onLine) await runOfflineFirstSync();
    await awardQuizPoints(quiz.id, computed);
    toast.success(`نتيجتك ${computed}% — حُفظت المحاولة محليًا.`);
  }

  async function awardQuizPoints(quizId: string, computedScore: number) {
    if (!user || !quiz) return;
    const tasks: Array<ReturnType<typeof awardPoints>> = [];
    if (computedScore >= quiz.passing_score) {
      tasks.push(
        awardPoints({
          actionType: "lesson_quiz_passed",
          reason: "اجتياز اختبار درس",
          relatedLessonId: lessonId,
          relatedQuizId: quizId,
          idempotencyKey: `quiz-passed:${quizId}`,
        }),
      );
    }
    if (computedScore >= 80) {
      tasks.push(
        awardPoints({
          actionType: "quiz_high_score_bonus",
          reason: "مكافأة نتيجة 80% أو أكثر",
          relatedLessonId: lessonId,
          relatedQuizId: quizId,
          idempotencyKey: `quiz-high-score:${quizId}`,
        }),
      );
    }
    if (computedScore === 100) {
      tasks.push(
        awardPoints({
          actionType: "first_perfect_quiz",
          reason: "أول محاولة كاملة في اختبار",
          relatedLessonId: lessonId,
          relatedQuizId: quizId,
          idempotencyKey: `quiz-perfect:${quizId}`,
        }),
      );
    }

    try {
      const results = await Promise.all(tasks);
      const earned = results
        .filter((result) => result.awarded && result.points_change > 0)
        .reduce((sum, result) => sum + result.points_change, 0);
      if (earned > 0) toast.success(`ربحت +${earned} نقاط من الاختبار.`);
    } catch {
      // Attempts stay saved even if points service is temporarily unavailable.
    }
  }

  if (authLoading || !user || loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  if (!lesson) {
    return (
      <main className="flex flex-1 items-center justify-center px-4 text-center" dir="rtl">
        <div>
          <p className="text-lg font-bold">الدرس غير متوفر.</p>
          <Link to="/courses" className="mt-3 inline-block font-bold text-primary">
            العودة للدورات
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          to="/courses/$courseId"
          params={{ courseId: lesson.course_id }}
          className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline"
        >
          <ArrowRight className="size-4" />
          العودة للدورة
        </Link>

        {fromCache && (
          <div className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-2 text-sm font-semibold">
            يتم العرض من النسخة المحفوظة محليًا.
          </div>
        )}

        <article className="rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-8">
          <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">{lesson.title}</h1>
          <p className="mt-2 text-base text-muted-foreground">{lesson.summary}</p>

          <div className="mt-4 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-sm font-bold text-muted-foreground">{progressPct}%</span>
          </div>

          <div className="prose prose-lg mt-6 max-w-none text-foreground">
            <p className="whitespace-pre-wrap text-lg leading-9">
              {lesson.content_text || "محتوى الدرس قيد الإعداد."}
            </p>
          </div>

          {lesson.asset_url && (
            <a
              href={lesson.asset_url}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-block text-sm font-bold text-primary hover:underline"
            >
              فتح الملف المرفق
            </a>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              variant="premium"
              onClick={() => void saveProgress(Math.min(progressPct + 25, 100))}
              disabled={savingProgress}
            >
              {savingProgress && <Loader2 className="size-4 animate-spin" />}
              متابعة (+25%)
            </Button>
            <Button variant="soft" onClick={() => void saveProgress(100)} disabled={savingProgress}>
              <CheckCircle2 className="size-4" />
              اعتباره مكتملًا
            </Button>
            <Button variant="soft" onClick={() => void downloadOffline()}>
              <Download className="size-4" />
              حفظ دون إنترنت
            </Button>
          </div>
        </article>

        <PointsWidget />

        <LessonAIStudio
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          lessonText={`${lesson.title}\n\n${lesson.summary}\n\n${lesson.content_text}`}
        />

        {quiz && questions.length > 0 && (
          <section className="rounded-[2rem] border border-border bg-card p-6 shadow-soft sm:p-8">
            <h2 className="text-2xl font-bold">{quiz.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">درجة النجاح: {quiz.passing_score}%</p>

            <div className="mt-5 space-y-5">
              {questions.map((question, questionIndex) => (
                <div key={question.id}>
                  <p className="font-bold">
                    {questionIndex + 1}. {question.prompt}
                  </p>
                  <div className="mt-2 grid gap-2">
                    {question.options.map((option, optionIndex) => {
                      const selected = answers[question.id] === optionIndex;
                      const correct = submitted && optionIndex === question.correct_option;
                      const wrong =
                        submitted && selected && optionIndex !== question.correct_option;
                      return (
                        <button
                          key={`${question.id}-${optionIndex}`}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            setAnswers((current) => ({ ...current, [question.id]: optionIndex }))
                          }
                          className={`rounded-2xl border p-3 text-right text-sm font-semibold transition-all ${
                            correct
                              ? "border-success bg-success/15 text-success"
                              : wrong
                                ? "border-destructive bg-destructive/10 text-destructive"
                                : selected
                                  ? "border-primary bg-secondary text-secondary-foreground"
                                  : "border-border bg-surface hover:bg-secondary"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {submitted && question.explanation && (
                    <p className="mt-2 rounded-xl bg-surface p-3 text-xs leading-6 text-muted-foreground">
                      التفسير: {question.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {!submitted ? (
              <Button
                variant="premium"
                size="lg"
                className="mt-6"
                onClick={() => void submitQuiz()}
                disabled={Object.keys(answers).length < questions.length}
              >
                إرسال الإجابات
              </Button>
            ) : (
              <div className="mt-6 rounded-2xl bg-secondary p-4 font-bold text-secondary-foreground">
                نتيجتك: {score}% — {score >= quiz.passing_score ? "ناجح!" : "حاول مرة أخرى لاحقًا."}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

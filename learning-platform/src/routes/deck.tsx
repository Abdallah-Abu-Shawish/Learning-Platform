import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import type { MindMapNode } from "@/lib/ai";
import { arabicErrorMessage } from "@/lib/errors";
import { awardPoints, type AiFeatureCode } from "@/lib/points";
import { offlineDb, type CachedAiOutput } from "@/offline/db";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  Network,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/deck")({
  head: () => ({ meta: [{ title: "مكتبتي الذكية — منصة التعلم" }] }),
  component: DeckPage,
});

type AiOutputRow = Tables<"generated_ai_outputs">;
type LibraryTab = "cards" | "summaries" | "mindmaps" | "revision" | "practice" | "questions";

type LibraryOutput = {
  id: string;
  userId: string;
  featureCode: AiFeatureCode;
  featureLabel: string;
  lessonId: string | null;
  curriculumLessonId: string | null;
  lessonPartId: string | null;
  lessonTitle: string;
  outputText: string;
  outputJson: unknown;
  costPoints: number;
  createdAt: string;
};

type ReviewCard = {
  id: string;
  remoteFlashcardId: string | null;
  front: string;
  back: string;
  hint: string;
  lessonId: string | null;
  curriculumLessonId: string | null;
  lessonTitle: string;
  sourceLabel: string;
  createdAt: string;
  reviewId: string | null;
  ease: number;
  intervalDays: number;
};

type FlashcardRow = {
  id: string;
  front: string;
  back: string;
  hint: string | null;
  lesson_id: string;
  sort_order: number | null;
  created_at?: string | null;
};

type ReviewRow = {
  id: string;
  flashcard_id: string;
  ease: number;
  interval_days: number;
  due_at: string;
};

type PracticeQuestion = {
  prompt: string;
  options: string[];
  correctOption: number;
  explanation: string;
};

const FEATURE_LABELS: Record<AiFeatureCode, string> = {
  lesson_summary: "ملخص درس",
  simple_explanation: "شرح مبسط",
  detailed_explanation: "شرح مفصل",
  ask_ai_question: "إجابة من AI",
  flashcards: "بطاقات تعليمية",
  mind_map: "خريطة ذهنية",
  practice_quiz: "اختبار تدريبي",
  lesson_quiz: "اختبار درس",
  lesson_part_quiz: "اختبار جزء",
  unit_test: "اختبار وحدة",
  semester_exam: "اختبار فصل",
  final_review_exam: "اختبار نهائي",
  revision_guide: "دليل مراجعة",
  key_points: "نقاط رئيسية",
  teacher_notes: "ملاحظات معلم",
  student_qa: "أسئلة وأجوبة",
  audio_script: "نص شرح صوتي",
};

const TABS: Array<{
  id: LibraryTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: "cards", label: "البطاقات", icon: Layers },
  { id: "summaries", label: "الملخصات", icon: FileText },
  { id: "mindmaps", label: "الخرائط", icon: Network },
  { id: "revision", label: "المراجعة", icon: BookOpen },
  { id: "practice", label: "التدريب", icon: ClipboardList },
  { id: "questions", label: "أسئلة AI", icon: HelpCircle },
];

function nextReview(quality: number, ease: number, interval: number) {
  const efDelta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  const nextEase = Math.max(130, Math.round(ease + efDelta * 100));
  const intervalDays =
    quality < 3
      ? 1
      : interval <= 0
        ? 1
        : interval === 1
          ? 3
          : Math.max(1, Math.round(interval * (nextEase / 100)));

  return {
    ease: nextEase,
    interval_days: intervalDays,
    due_at: new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000).toISOString(),
  };
}

function DeckPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<LibraryTab>("cards");
  const [query, setQuery] = useState("");
  const [outputs, setOutputs] = useState<LibraryOutput[]>([]);
  const [baseCards, setBaseCards] = useState<ReviewCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate({ to: "/auth", search: { redirect: "/deck" } });
      return;
    }
    void loadLibrary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id]);

  const generatedCards = useMemo(() => extractGeneratedCards(outputs), [outputs]);

  const cards = useMemo(() => {
    const seen = new Set<string>();
    return [...generatedCards, ...baseCards].filter((card) => {
      const key = `${card.lessonId ?? card.curriculumLessonId ?? "general"}:${card.front}:${card.back}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [baseCards, generatedCards]);

  const q = query.trim().toLowerCase();
  const filteredCards = useMemo(() => {
    if (!q) return cards;
    return cards.filter((card) =>
      [card.front, card.back, card.hint, card.lessonTitle, card.sourceLabel]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [cards, q]);

  const filteredOutputs = useMemo(() => {
    if (!q) return outputs;
    return outputs.filter((output) =>
      [output.featureLabel, output.lessonTitle, output.outputText]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [outputs, q]);

  const summaryOutputs = filteredOutputs.filter((output) =>
    ["lesson_summary", "simple_explanation"].includes(output.featureCode),
  );
  const mindMapOutputs = filteredOutputs.filter((output) => output.featureCode === "mind_map");
  const revisionOutputs = filteredOutputs.filter((output) =>
    ["revision_guide", "audio_script"].includes(output.featureCode),
  );
  const practiceOutputs = filteredOutputs.filter(
    (output) =>
      [
        "practice_quiz",
        "lesson_quiz",
        "lesson_part_quiz",
        "unit_test",
        "semester_exam",
        "final_review_exam",
      ].includes(output.featureCode),
  );
  const questionOutputs = filteredOutputs.filter(
    (output) => output.featureCode === "ask_ai_question",
  );

  const safeCardIndex = Math.min(cardIndex, Math.max(filteredCards.length - 1, 0));
  const activeCard = filteredCards[safeCardIndex] ?? null;

  async function loadLibrary() {
    if (!user) return;
    setLoading(true);
    setOffline(!navigator.onLine);
    setReviewedCount(0);

    try {
      if (!navigator.onLine) throw new Error("offline");
      const [onlineOutputs, onlineCards] = await Promise.all([
        loadOnlineOutputs(user.id),
        loadOnlineFlashcards(user.id),
      ]);
      setOutputs(onlineOutputs);
      setBaseCards(onlineCards);
      setOffline(false);
    } catch (error) {
      const [cachedOutputs, cachedCards] = await Promise.all([
        loadCachedOutputs(user.id),
        loadCachedFlashcards(),
      ]);
      setOutputs(cachedOutputs);
      setBaseCards(cachedCards);
      setOffline(true);
      if (navigator.onLine) {
        toast.error(
          arabicErrorMessage(error, "تعذّر تحميل المكتبة من الخادم. تم عرض النسخة المحفوظة."),
        );
      }
    } finally {
      setCardIndex(0);
      setFlipped(false);
      setLoading(false);
    }
  }

  function moveCard(direction: "next" | "previous") {
    setFlipped(false);
    setCardIndex((current) => {
      if (filteredCards.length === 0) return 0;
      if (direction === "next") return current + 1 < filteredCards.length ? current + 1 : 0;
      return current > 0 ? current - 1 : filteredCards.length - 1;
    });
  }

  async function rateCard(quality: number) {
    if (!user || !activeCard) return;
    const next = nextReview(quality, activeCard.ease, activeCard.intervalDays);

    if (!offline && activeCard.remoteFlashcardId) {
      if (activeCard.reviewId) {
        await supabase
          .from("flashcard_reviews")
          .update({
            ease: next.ease,
            interval_days: next.interval_days,
            due_at: next.due_at,
            last_quality: quality,
            updated_at: new Date().toISOString(),
          })
          .eq("id", activeCard.reviewId);
      } else {
        await supabase.from("flashcard_reviews").insert({
          user_id: user.id,
          flashcard_id: activeCard.remoteFlashcardId,
          ease: next.ease,
          interval_days: next.interval_days,
          due_at: next.due_at,
          last_quality: quality,
          review_count: 1,
        });
      }
    }

    setReviewedCount((current) => current + 1);
    await maybeAwardFlashcardPoints(activeCard);
    moveCard("next");
  }

  async function maybeAwardFlashcardPoints(card: ReviewCard) {
    if (!user || offline) return;
    try {
      const result = await awardPoints({
        actionType: "flashcards_reviewed",
        reason: "مراجعة بطاقات تعليمية من المكتبة",
        relatedLessonId: card.lessonId,
        relatedCurriculumLessonId: card.curriculumLessonId,
        idempotencyKey: `deck-flashcards:${user.id}:${new Date().toISOString().slice(0, 10)}`,
      });
      if (result.awarded && result.points_change > 0) {
        toast.success(`+${result.points_change} نقاط لمراجعة البطاقات`);
      }
    } catch {
      // Review should keep working even if points sync is temporarily unavailable.
    }
  }

  if (authLoading || loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="rounded-[2rem] border border-border bg-card p-5 shadow-panel sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-extrabold text-brand">
                <Sparkles className="size-3.5" />
                محتواك المحفوظ من أدوات AI
              </div>
              <h1 className="text-3xl font-extrabold sm:text-4xl">مكتبتي الذكية</h1>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
                كل البطاقات والملخصات والخرائط الذهنية والاختبارات التي تم توليدها تبقى هنا
                للمراجعة، وتُقرأ من النسخة المحلية عند ضعف الإنترنت.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="soft" onClick={() => void loadLibrary()}>
                <RotateCcw className="size-4" />
                تحديث
              </Button>
              <Link to="/curriculum">
                <Button variant="premium">
                  فتح المنهاج
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <LibraryMetric label="بطاقات محفوظة" value={cards.length} icon={Layers} />
            <LibraryMetric label="ملخصات وشروحات" value={summaryOutputs.length} icon={FileText} />
            <LibraryMetric label="خرائط ذهنية" value={mindMapOutputs.length} icon={Network} />
            <LibraryMetric
              label="اختبارات تدريبية"
              value={practiceOutputs.length}
              icon={ClipboardList}
            />
          </div>
        </section>

        <section className="rounded-[2rem] border border-border bg-card p-4 shadow-panel">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCardIndex(0);
                }}
                placeholder="ابحث في البطاقات، الملخصات، الخرائط، أو اسم الدرس..."
                className="h-11 w-full rounded-2xl border border-border bg-background pr-10 ps-3 text-sm outline-none transition focus:border-primary"
              />
            </div>
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-extrabold ${
                offline
                  ? "border-warning/40 bg-warning/10 text-warning"
                  : "border-success/40 bg-success/10 text-success"
              }`}
            >
              {offline ? <WifiOff className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
              {offline ? "تعمل من النسخة المحلية" : "متصل ومتزامن"}
            </span>
          </div>

          <div className="mt-4 flex gap-1.5 overflow-x-auto rounded-2xl bg-secondary/60 p-1.5">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setCardIndex(0);
                    setFlipped(false);
                  }}
                  className={`flex min-w-[112px] flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                    active
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="size-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        {tab === "cards" && (
          <CardsReviewPanel
            card={activeCard}
            current={safeCardIndex + 1}
            total={filteredCards.length}
            reviewedCount={reviewedCount}
            flipped={flipped}
            setFlipped={setFlipped}
            onPrevious={() => moveCard("previous")}
            onNext={() => moveCard("next")}
            onRate={(quality) => void rateCard(quality)}
          />
        )}

        {tab === "summaries" && (
          <TextOutputGrid
            outputs={summaryOutputs}
            emptyTitle="لا توجد ملخصات محفوظة بعد"
            emptyText="افتح درسًا من المنهاج واستخدم أداة التلخيص أو الشرح المبسط، وسيظهر الناتج هنا تلقائيًا."
          />
        )}

        {tab === "mindmaps" && <MindMapGrid outputs={mindMapOutputs} />}

        {tab === "revision" && (
          <TextOutputGrid
            outputs={revisionOutputs}
            emptyTitle="لا توجد أدلة مراجعة محفوظة بعد"
            emptyText="ولّد دليل مراجعة أو نص شرح صوتي من أي درس محفوظ، ثم راجعه من هذه الصفحة."
          />
        )}

        {tab === "practice" && <PracticeGrid outputs={practiceOutputs} />}

        {tab === "questions" && (
          <TextOutputGrid
            outputs={questionOutputs}
            emptyTitle="لا توجد إجابات AI محفوظة بعد"
            emptyText="عند سؤال AI داخل الدرس سيتم حفظ الإجابات هنا حتى ترجع لها لاحقًا."
          />
        )}
      </div>
    </main>
  );
}

async function loadOnlineOutputs(userId: string) {
  const { data, error } = await supabase
    .from("generated_ai_outputs")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  const rows = (data ?? []) as AiOutputRow[];
  await cacheAiOutputs(rows);
  const { lessonTitles, curriculumLessonTitles } = await loadOutputTitles(rows);
  return normalizeOutputs(rows, lessonTitles, curriculumLessonTitles);
}

async function loadCachedOutputs(userId: string) {
  const rows = await offlineDb.aiOutputs.where("userId").equals(userId).toArray();
  return normalizeCachedOutputs(rows);
}

async function cacheAiOutputs(rows: AiOutputRow[]) {
  if (rows.length === 0) return;
  await offlineDb.aiOutputs.bulkPut(
    rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      featureCode: row.feature_code,
      lessonId: row.lesson_id ?? undefined,
      curriculumLessonId: row.curriculum_lesson_id ?? undefined,
      lessonPartId: row.lesson_part_id ?? undefined,
      outputText: row.output_text,
      outputJson: row.output_json,
      costPoints: row.cost_points,
      createdAt: row.created_at,
    })),
  );
}

async function loadOutputTitles(rows: AiOutputRow[]) {
  const lessonIds = [...new Set(rows.map((row) => row.lesson_id).filter(Boolean) as string[])];
  const curriculumLessonIds = [
    ...new Set(rows.map((row) => row.curriculum_lesson_id).filter(Boolean) as string[]),
  ];
  const lessonTitles = new Map<string, string>();
  const curriculumLessonTitles = new Map<string, string>();

  if (lessonIds.length > 0) {
    const { data } = await supabase.from("lessons").select("id, title").in("id", lessonIds);
    (data ?? []).forEach((row) => lessonTitles.set(row.id, row.title));
  }

  if (curriculumLessonIds.length > 0) {
    const { data } = await supabase
      .from("curriculum_lessons")
      .select("id, title_ar")
      .in("id", curriculumLessonIds);
    (data ?? []).forEach((row) => curriculumLessonTitles.set(row.id, row.title_ar));
  }

  return { lessonTitles, curriculumLessonTitles };
}

async function loadLegacyLessonTitles(lessonIds: string[]) {
  const uniqueLessonIds = [...new Set(lessonIds.filter(Boolean))];
  const lessonTitles = new Map<string, string>();
  if (uniqueLessonIds.length === 0) return lessonTitles;

  try {
    const { data } = await supabase.from("lessons").select("id, title").in("id", uniqueLessonIds);
    (data ?? []).forEach((row) => lessonTitles.set(row.id, row.title));
  } catch {
    // Titles are cosmetic; cards should still load if the relationship/table cache is stale.
  }

  return lessonTitles;
}

async function loadOnlineFlashcards(userId: string) {
  const { data: reviews, error: reviewError } = await supabase
    .from("flashcard_reviews")
    .select("id, flashcard_id, ease, interval_days, due_at")
    .eq("user_id", userId);
  if (reviewError) throw reviewError;

  const reviewMap = new Map<string, ReviewRow>();
  ((reviews ?? []) as ReviewRow[]).forEach((review) => reviewMap.set(review.flashcard_id, review));

  const { data, error } = await supabase
    .from("flashcards")
    .select("id, front, back, hint, lesson_id, sort_order, created_at")
    .limit(600);
  if (error) throw error;

  const rows = (data ?? []) as unknown as FlashcardRow[];
  const lessonTitles = await loadLegacyLessonTitles(rows.map((row) => row.lesson_id));
  await offlineDb.flashcards.bulkPut(
    rows.map((row, index) => ({
      id: row.id,
      lessonId: row.lesson_id,
      front: row.front,
      back: row.back,
      hint: row.hint ?? "",
      sortOrder: row.sort_order ?? index,
      updatedAt: new Date().toISOString(),
    })),
  );

  return rows.map((row) => {
    const review = reviewMap.get(row.id);
    return {
      id: row.id,
      remoteFlashcardId: row.id,
      front: row.front,
      back: row.back,
      hint: row.hint ?? "",
      lessonId: row.lesson_id,
      curriculumLessonId: null,
      lessonTitle: lessonTitles.get(row.lesson_id) ?? "درس محفوظ",
      sourceLabel: "بطاقة محفوظة من الدرس",
      createdAt: row.created_at ?? new Date().toISOString(),
      reviewId: review?.id ?? null,
      ease: review?.ease ?? 250,
      intervalDays: review?.interval_days ?? 0,
    } satisfies ReviewCard;
  });
}

async function loadCachedFlashcards() {
  const cached = await offlineDb.flashcards.toArray();
  return cached.map((card) => {
    const fromCurriculum = card.id.startsWith("curriculum-");
    return {
      id: card.id,
      remoteFlashcardId: card.id.startsWith("local-") || fromCurriculum ? null : card.id,
      front: card.front,
      back: card.back,
      hint: card.hint,
      lessonId: fromCurriculum ? null : card.lessonId,
      curriculumLessonId: fromCurriculum ? card.lessonId : null,
      lessonTitle: "درس محفوظ محليًا",
      sourceLabel: "بطاقة محفوظة محليًا",
      createdAt: card.updatedAt,
      reviewId: null,
      ease: 250,
      intervalDays: 0,
    } satisfies ReviewCard;
  });
}

function normalizeOutputs(
  rows: AiOutputRow[],
  lessonTitles: Map<string, string>,
  curriculumLessonTitles: Map<string, string>,
) {
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    featureCode: toAiFeatureCode(row.feature_code),
    featureLabel: FEATURE_LABELS[toAiFeatureCode(row.feature_code)],
    lessonId: row.lesson_id,
    curriculumLessonId: row.curriculum_lesson_id,
    lessonPartId: row.lesson_part_id,
    lessonTitle:
      (row.lesson_id ? lessonTitles.get(row.lesson_id) : null) ??
      (row.curriculum_lesson_id ? curriculumLessonTitles.get(row.curriculum_lesson_id) : null) ??
      "درس محفوظ",
    outputText: row.output_text,
    outputJson: row.output_json,
    costPoints: row.cost_points,
    createdAt: row.created_at,
  }));
}

function normalizeCachedOutputs(rows: CachedAiOutput[]) {
  return rows
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((row) => ({
      id: row.id,
      userId: row.userId,
      featureCode: toAiFeatureCode(row.featureCode),
      featureLabel: FEATURE_LABELS[toAiFeatureCode(row.featureCode)],
      lessonId: row.lessonId ?? null,
      curriculumLessonId: row.curriculumLessonId ?? null,
      lessonPartId: row.lessonPartId ?? null,
      lessonTitle: "درس محفوظ محليًا",
      outputText: row.outputText,
      outputJson: row.outputJson,
      costPoints: row.costPoints,
      createdAt: row.createdAt,
    }));
}

function toAiFeatureCode(value: string): AiFeatureCode {
  if (value in FEATURE_LABELS) return value as AiFeatureCode;
  return "lesson_summary";
}

function extractGeneratedCards(outputs: LibraryOutput[]) {
  return outputs
    .filter((output) => output.featureCode === "flashcards")
    .flatMap((output) => {
      const record = asRecord(output.outputJson);
      const cards = Array.isArray(record?.cards) ? record.cards : [];
      return cards
        .map((item, index) => {
          const card = asRecord(item);
          const front = asText(card?.front);
          const back = asText(card?.back);
          if (!front || !back) return null;
          return {
            id: `ai-output-${output.id}-${index}`,
            remoteFlashcardId: null,
            front,
            back,
            hint: asText(card?.hint),
            lessonId: output.lessonId,
            curriculumLessonId: output.curriculumLessonId,
            lessonTitle: output.lessonTitle,
            sourceLabel: "مولدة ومحفوظة من AI",
            createdAt: output.createdAt,
            reviewId: null,
            ease: 250,
            intervalDays: 0,
          } satisfies ReviewCard;
        })
        .filter(Boolean) as ReviewCard[];
    });
}

function CardsReviewPanel({
  card,
  current,
  total,
  reviewedCount,
  flipped,
  setFlipped,
  onPrevious,
  onNext,
  onRate,
}: {
  card: ReviewCard | null;
  current: number;
  total: number;
  reviewedCount: number;
  flipped: boolean;
  setFlipped: (value: boolean | ((current: boolean) => boolean)) => void;
  onPrevious: () => void;
  onNext: () => void;
  onRate: (quality: number) => void;
}) {
  if (!card) {
    return (
      <EmptyState
        icon={Layers}
        title="لا توجد بطاقات محفوظة بعد"
        text="ولّد بطاقات تعليمية من أي درس رسمي، أو أضف بطاقات للدرس كمعلم، وستظهر هنا للمراجعة."
      />
    );
  }

  const progress = total ? Math.round((current / total) * 100) : 0;

  return (
    <section className="grid gap-5 xl:grid-cols-[1fr_0.35fr]">
      <div className="rounded-[2rem] border border-border bg-card p-4 shadow-panel sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-xs font-extrabold text-muted-foreground">
          <span>
            البطاقة {current} / {total}
          </span>
          <span>تمت مراجعتها في هذه الجلسة: {reviewedCount}</span>
        </div>
        <div className="mb-5 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="[perspective:1400px]">
          <button
            type="button"
            onClick={() => setFlipped((value) => !value)}
            className="relative min-h-[340px] w-full rounded-[2rem] text-right outline-none"
          >
            <div
              className="absolute inset-0 rounded-[2rem] transition-transform duration-500 [transform-style:preserve-3d]"
              style={{ transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)" }}
            >
              <CardFace card={card} side="front" />
              <CardFace card={card} side="back" />
            </div>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-[auto_1fr_auto] gap-2">
          <Button variant="soft" onClick={onPrevious}>
            <ChevronRight className="size-4" />
          </Button>
          {!flipped ? (
            <Button variant="premium" onClick={() => setFlipped(true)}>
              عرض الإجابة
            </Button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <Button variant="soft" onClick={() => onRate(2)}>
                أحتاج مراجعة
              </Button>
              <Button variant="soft" onClick={() => onRate(4)}>
                عرفت
              </Button>
              <Button variant="premium" onClick={() => onRate(5)}>
                ممتاز
              </Button>
            </div>
          )}
          <Button variant="soft" onClick={onNext}>
            <ChevronLeft className="size-4" />
          </Button>
        </div>
      </div>

      <aside className="rounded-[2rem] border border-border bg-card p-5 shadow-panel">
        <BrainCircuit className="mb-3 size-8 text-brand" />
        <h2 className="font-extrabold">جلسة مراجعة مركّزة</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          اقلب البطاقة، قيّم تذكّرك، وسيحفظ النظام موعد المراجعة التالية للبطاقات القادمة من الدروس.
        </p>
        <div className="mt-4 rounded-2xl bg-secondary/60 p-3 text-xs font-bold text-muted-foreground">
          المصدر: {card.sourceLabel}
          <br />
          الدرس: {card.lessonTitle}
        </div>
      </aside>
    </section>
  );
}

function CardFace({ card, side }: { card: ReviewCard; side: "front" | "back" }) {
  const isBack = side === "back";
  return (
    <div
      className={`absolute inset-0 flex min-h-[340px] flex-col justify-between rounded-[2rem] border border-border p-6 shadow-panel [backface-visibility:hidden] ${
        isBack
          ? "bg-gradient-to-br from-brand/10 via-card to-primary/10"
          : "bg-gradient-to-br from-card via-surface to-secondary/70"
      }`}
      style={{ transform: isBack ? "rotateY(180deg)" : "rotateY(0deg)" }}
    >
      <div>
        <p className="text-xs font-extrabold text-brand">{card.lessonTitle}</p>
        <p className="mt-6 text-2xl font-extrabold leading-relaxed">
          {isBack ? card.back : card.front}
        </p>
      </div>
      <div>
        {!isBack && card.hint && (
          <p className="rounded-2xl border border-border bg-background/75 p-3 text-sm leading-7 text-muted-foreground">
            تلميح: {card.hint}
          </p>
        )}
        <p className="mt-4 text-xs font-bold text-muted-foreground">
          {isBack ? "قيّم إجابتك من الأزرار في الأسفل" : "اضغط على البطاقة لعرض الإجابة"}
        </p>
      </div>
    </div>
  );
}

function TextOutputGrid({
  outputs,
  emptyTitle,
  emptyText,
}: {
  outputs: LibraryOutput[];
  emptyTitle: string;
  emptyText: string;
}) {
  if (outputs.length === 0)
    return <EmptyState icon={FileText} title={emptyTitle} text={emptyText} />;

  return (
    <section className="grid gap-4 lg:grid-cols-2">
      {outputs.map((output) => (
        <article
          key={output.id}
          className="rounded-[2rem] border border-border bg-card p-5 shadow-panel"
        >
          <OutputHeader output={output} />
          <div className="mt-4 max-h-[420px] overflow-auto rounded-2xl bg-surface p-4 text-sm leading-8 whitespace-pre-wrap">
            {output.outputText || "تم حفظ الناتج بدون نص مباشر. افتح تفاصيل الدرس للمراجعة."}
          </div>
        </article>
      ))}
    </section>
  );
}

function MindMapGrid({ outputs }: { outputs: LibraryOutput[] }) {
  if (outputs.length === 0) {
    return (
      <EmptyState
        icon={Network}
        title="لا توجد خرائط ذهنية محفوظة بعد"
        text="ولّد خريطة ذهنية من محتوى درس رسمي، وستظهر هنا بشكل قابل للمراجعة دون إنترنت."
      />
    );
  }

  return (
    <section className="grid gap-4 xl:grid-cols-2">
      {outputs.map((output) => {
        const root = getMindMapRoot(output);
        return (
          <article
            key={output.id}
            className="rounded-[2rem] border border-border bg-card p-5 shadow-panel"
          >
            <OutputHeader output={output} />
            <div className="mt-4 overflow-auto rounded-2xl border border-border bg-surface p-4">
              {root ? (
                <MindMapTree node={root} level={0} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  تعذّر قراءة الخريطة كهيكل مرئي، لكن النص المحفوظ ما زال متاحًا:
                  <span className="mt-3 block whitespace-pre-wrap leading-8">
                    {output.outputText}
                  </span>
                </p>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}

function MindMapTree({ node, level }: { node: MindMapNode; level: number }) {
  const palette = [
    "border-brand/40 bg-brand text-brand-foreground shadow-soft",
    "border-primary/30 bg-primary/10 text-foreground",
    "border-warning/30 bg-warning/10 text-foreground",
    "border-border bg-card text-foreground",
  ];
  const cls = palette[Math.min(level, palette.length - 1)];

  return (
    <div className={level === 0 ? "min-w-max space-y-5 text-center" : "space-y-3"}>
      <div
        className={`inline-flex max-w-[20rem] rounded-2xl border px-4 py-2 text-sm font-extrabold leading-6 ${cls}`}
      >
        {node.label}
      </div>
      {node.children && node.children.length > 0 && (
        <div
          className={
            level === 0
              ? "grid min-w-max gap-4 sm:grid-flow-col sm:auto-cols-fr"
              : "ms-6 space-y-3 border-r-2 border-dashed border-primary/25 ps-4"
          }
        >
          {node.children.map((child, index) => (
            <div
              key={`${child.label}-${index}`}
              className={
                level === 0
                  ? "rounded-[1.5rem] border border-border bg-background/80 p-3 text-right shadow-sm"
                  : ""
              }
            >
              <MindMapTree node={child} level={level + 1} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PracticeGrid({ outputs }: { outputs: LibraryOutput[] }) {
  if (outputs.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="لا توجد اختبارات تدريبية محفوظة بعد"
        text="أنشئ اختبارًا تدريبيًا من درس رسمي، وسيظهر هنا مع الإجابات والتفسيرات للمراجعة."
      />
    );
  }

  return (
    <section className="space-y-4">
      {outputs.map((output) => {
        const questions = extractPracticeQuestions(output);
        return (
          <article
            key={output.id}
            className="rounded-[2rem] border border-border bg-card p-5 shadow-panel"
          >
            <OutputHeader output={output} />
            {questions.length === 0 ? (
              <div className="mt-4 rounded-2xl bg-surface p-4 text-sm leading-8 whitespace-pre-wrap">
                {output.outputText}
              </div>
            ) : (
              <div className="mt-4 grid gap-3">
                {questions.map((question, index) => (
                  <details
                    key={`${output.id}-${index}`}
                    className="rounded-2xl border border-border bg-surface p-4"
                  >
                    <summary className="cursor-pointer text-sm font-extrabold leading-7">
                      {index + 1}. {question.prompt}
                    </summary>
                    <div className="mt-3 grid gap-2">
                      {question.options.map((option, optionIndex) => (
                        <div
                          key={`${output.id}-${index}-${optionIndex}`}
                          className={`rounded-xl border px-3 py-2 text-sm ${
                            optionIndex === question.correctOption
                              ? "border-success/40 bg-success/10 text-success"
                              : "border-border bg-background"
                          }`}
                        >
                          {option}
                        </div>
                      ))}
                    </div>
                    {question.explanation && (
                      <p className="mt-3 rounded-xl bg-background p-3 text-xs leading-6 text-muted-foreground">
                        التفسير: {question.explanation}
                      </p>
                    )}
                  </details>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

function OutputHeader({ output }: { output: LibraryOutput }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-xs font-extrabold text-brand">{output.featureLabel}</p>
        <h2 className="mt-1 text-lg font-extrabold">{output.lessonTitle}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {new Date(output.createdAt).toLocaleString("ar")} · التكلفة: {output.costPoints} نقطة
        </p>
      </div>
      <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-bold text-secondary-foreground">
        محفوظ محليًا
      </span>
    </header>
  );
}

function LibraryMetric({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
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

function EmptyState({
  icon: Icon,
  title,
  text,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  text: string;
}) {
  return (
    <section className="rounded-[2rem] border border-dashed border-border bg-card p-10 text-center shadow-panel">
      <Icon className="mx-auto mb-3 size-10 text-brand" />
      <h2 className="text-xl font-extrabold">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-muted-foreground">{text}</p>
      <Link to="/curriculum" className="mt-5 inline-flex">
        <Button variant="premium">
          فتح المنهاج
          <ArrowRight className="size-4" />
        </Button>
      </Link>
    </section>
  );
}

function getMindMapRoot(output: LibraryOutput): MindMapNode | null {
  const record = asRecord(output.outputJson);
  const root = asRecord(record?.root);
  if (!root) return null;
  const label = asText(root.label);
  if (!label) return null;
  return {
    label,
    children: parseMindChildren(root.children),
  };
}

function parseMindChildren(value: unknown): MindMapNode[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const record = asRecord(item);
      const label = asText(record?.label);
      if (!label) return null;
      return { label, children: parseMindChildren(record?.children) } satisfies MindMapNode;
    })
    .filter(Boolean) as MindMapNode[];
}

function extractPracticeQuestions(output: LibraryOutput): PracticeQuestion[] {
  const record = asRecord(output.outputJson);
  const questions = Array.isArray(record?.questions) ? record.questions : [];
  return questions
    .map((item) => {
      const row = asRecord(item);
      const prompt = asText(row?.prompt);
      const options = Array.isArray(row?.options) ? row.options.map(asText).filter(Boolean) : [];
      const correctOption = Number(row?.correct_option ?? row?.correctOption ?? 0);
      if (!prompt || options.length === 0) return null;
      return {
        prompt,
        options,
        correctOption: Number.isFinite(correctOption) ? correctOption : 0,
        explanation: asText(row?.explanation),
      } satisfies PracticeQuestion;
    })
    .filter(Boolean) as PracticeQuestion[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

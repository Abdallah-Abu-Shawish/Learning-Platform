import { Component, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  callAi,
  chatWithContext,
  generateAudioScript,
  generateFlashcards,
  generateMindMap,
  generateQuizQuestions,
  generateSummary,
  sanitizeArabicForTTS,
  type MindMapNode,
} from "@/lib/ai";
import {
  awardPoints,
  getAiFeatureCost,
  getPointsSnapshot,
  INSUFFICIENT_CONTENT_MESSAGE,
  runPointGatedAi,
  type AiFeatureCode,
  type AiFeatureCost,
} from "@/lib/points";
import { offlineDb } from "@/offline/db";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Headphones,
  Layers,
  Loader2,
  MessageSquare,
  Network,
  Pause,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  Volume2,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

type EBState = { hasError: boolean; message: string };

class AIErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, EBState> {
  constructor(props: { children: ReactNode; resetKey: string }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown): EBState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "حدث خطأ غير متوقع",
    };
  }

  componentDidUpdate(previous: { resetKey: string }) {
    if (previous.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center"
          dir="rtl"
        >
          <p className="font-bold text-destructive">حدث خطأ في استوديو التعلم</p>
          <p className="mt-1 text-xs text-muted-foreground">{this.state.message}</p>
          <Button
            className="mt-3"
            size="sm"
            variant="soft"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            إعادة المحاولة
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

type StudioTab =
  | "summary"
  | "explain"
  | "cards"
  | "mindmap"
  | "practice"
  | "revision"
  | "chat"
  | "notes"
  | "audio";

const TABS: { id: StudioTab; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: "summary", label: "ملخّص", icon: BookOpen },
  { id: "explain", label: "شرح مبسط", icon: Wand2 },
  { id: "cards", label: "بطاقات", icon: Layers },
  { id: "mindmap", label: "خريطة", icon: Network },
  { id: "practice", label: "تدريب", icon: ClipboardList },
  { id: "revision", label: "مراجعة", icon: CheckCircle2 },
  { id: "chat", label: "اسأل", icon: MessageSquare },
  { id: "notes", label: "ملاحظات", icon: StickyNote },
  { id: "audio", label: "صوتي", icon: Headphones },
];

export function LessonAIStudio({
  lessonId,
  lessonTitle,
  lessonText,
}: {
  lessonId: string;
  lessonTitle: string;
  lessonText: string;
}) {
  const [tab, setTab] = useState<StudioTab>("summary");

  return (
    <section
      className="rounded-[2rem] border border-border bg-card p-4 shadow-soft sm:p-6"
      dir="rtl"
    >
      <header className="mb-4 flex items-center gap-2">
        <div className="flex size-9 items-center justify-center rounded-xl bg-brand/15 text-brand">
          <Sparkles className="size-4" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold leading-tight">استوديو التعلم الذكي</h2>
          <p className="text-xs text-muted-foreground">
            أدوات AI مدفوعة بالنقاط وتعمل فقط من محتوى الدرس الرسمي، مع حفظ النتائج للقراءة دون
            إنترنت.
          </p>
        </div>
      </header>

      <div className="mb-4 flex gap-1.5 overflow-x-auto rounded-xl bg-secondary/60 p-1.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-w-[96px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="min-h-[280px]">
        <AIErrorBoundary resetKey={tab}>
          {tab === "summary" && <SummaryPanel lessonId={lessonId} lessonText={lessonText} />}
          {tab === "explain" && (
            <GeneratedTextPanel lessonId={lessonId} lessonText={lessonText} mode="explain" />
          )}
          {tab === "cards" && <FlashcardsPanel lessonId={lessonId} lessonText={lessonText} />}
          {tab === "mindmap" && <MindMapPanel lessonId={lessonId} lessonText={lessonText} />}
          {tab === "practice" && <PracticeQuizPanel lessonId={lessonId} lessonText={lessonText} />}
          {tab === "revision" && (
            <GeneratedTextPanel lessonId={lessonId} lessonText={lessonText} mode="revision" />
          )}
          {tab === "chat" && (
            <ChatPanel lessonId={lessonId} lessonTitle={lessonTitle} lessonText={lessonText} />
          )}
          {tab === "notes" && <NotesPanel lessonId={lessonId} />}
          {tab === "audio" && <AudioPanel lessonId={lessonId} lessonText={lessonText} />}
        </AIErrorBoundary>
      </div>
    </section>
  );
}

function SummaryPanel({ lessonId, lessonText }: { lessonId: string; lessonText: string }) {
  const { user, role } = useAuth();
  const [length, setLength] = useState<"short" | "medium" | "detailed">("medium");
  const [summary, setSummary] = useState("");
  const [keyPoints, setKeyPoints] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, length]);

  async function load() {
    setLoading(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("lesson_summaries")
        .select("content, key_points")
        .eq("lesson_id", lessonId)
        .eq("length", length)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        setSummary(data.content);
        setKeyPoints(Array.isArray(data.key_points) ? (data.key_points as string[]) : []);
      } else {
        setSummary("");
        setKeyPoints([]);
      }
    } catch {
      const cached = await latestAiOutput(lessonId, "lesson_summary");
      setSummary(cached?.outputText ?? "");
      setKeyPoints(extractKeyPoints(cached?.outputJson));
    } finally {
      setLoading(false);
    }
  }

  async function generate() {
    if (!user || !hasEnoughSourceContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }
    setGenerating(true);
    try {
      const { result, deducted } = await runPointGatedAi({
        userId: user.id,
        role,
        featureCode: "lesson_summary",
        lessonId,
        generate: () => generateSummary(lessonText, length),
        persist: async (next) => {
          if (role === "student") return;
          await supabase.from("lesson_summaries").upsert(
            {
              lesson_id: lessonId,
              length,
              content: next.summary,
              key_points: next.key_points,
              created_by: user.id,
            },
            { onConflict: "lesson_id,length" },
          );
        },
        toOutputText: (next) => next.summary,
        toOutputJson: (next) => next as unknown as Json,
      });
      setSummary(result.summary);
      setKeyPoints(result.key_points);
      showDeductionToast(deducted, "تم توليد الملخّص.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر توليد الملخّص.");
    } finally {
      setGenerating(false);
    }
  }

  if (loading) return <Skeleton className="h-48 w-full" />;

  return (
    <div className="space-y-4">
      <AiCostNotice featureCode="lesson_summary" />
      <div className="flex flex-wrap items-center gap-2">
        {(["short", "medium", "detailed"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setLength(item)}
            className={`rounded-full px-3 py-1 text-xs font-bold transition-all ${
              length === item
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
            }`}
          >
            {item === "short" ? "قصير" : item === "medium" ? "متوسط" : "مفصل"}
          </button>
        ))}
        <Button
          size="sm"
          variant="premium"
          className="ms-auto"
          onClick={() => void generate()}
          disabled={generating}
        >
          {generating ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Sparkles className="size-3.5" />
          )}
          {summary ? "إعادة التوليد" : "توليد ملخّص"}
        </Button>
      </div>

      {summary ? (
        <div className="space-y-4">
          <div className="rounded-2xl bg-secondary/50 p-4 text-sm leading-7 whitespace-pre-wrap">
            {summary}
          </div>
          {keyPoints.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {keyPoints.map((point, index) => (
                <div
                  key={`${point}-${index}`}
                  className="rounded-2xl border border-border bg-surface p-3 text-sm leading-6"
                >
                  <span className="font-extrabold text-brand">{index + 1}. </span>
                  {point}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={BookOpen}
          title="لا يوجد ملخّص بعد"
          subtitle="ولّد ملخّصًا منظّمًا من محتوى الدرس الرسمي."
        />
      )}
    </div>
  );
}

function GeneratedTextPanel({
  lessonId,
  lessonText,
  mode,
}: {
  lessonId: string;
  lessonText: string;
  mode: "explain" | "revision";
}) {
  const { user, role } = useAuth();
  const featureCode: AiFeatureCode = mode === "explain" ? "simple_explanation" : "revision_guide";
  const title = mode === "explain" ? "شرح مبسط" : "دليل مراجعة";
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    void latestAiOutput(lessonId, featureCode).then((cached) => {
      setText(cached?.outputText ?? "");
      setLoading(false);
    });
  }, [featureCode, lessonId]);

  async function generate() {
    if (!user || !hasEnoughSourceContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }
    setGenerating(true);
    try {
      const { result, deducted } = await runPointGatedAi({
        userId: user.id,
        role,
        featureCode,
        lessonId,
        generate: async () => {
          const prompt =
            mode === "explain"
              ? `اشرح الدرس التالي ببساطة لطالب يحتاج لغة واضحة وأمثلة قصيرة. لا تضف معلومات من خارج النص:\n\n${lessonText}`
              : `حوّل الدرس التالي إلى دليل مراجعة منظم: أهداف، مفاهيم، أسئلة مراجعة، وأخطاء شائعة. لا تضف معلومات من خارج النص:\n\n${lessonText}`;
          const response = await callAi({
            system: "أنت معلم عربي خبير. استخدم المحتوى المقدم فقط، واكتب بالعربية الواضحة.",
            prompt,
          });
          return response.text;
        },
        toOutputText: (resultText) => resultText,
        toOutputJson: (resultText) => ({ text: resultText }) as Json,
      });
      setText(result);
      showDeductionToast(deducted, `تم توليد ${title}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `تعذّر توليد ${title}.`);
    } finally {
      setGenerating(false);
    }
  }

  if (loading) return <Skeleton className="h-48 w-full" />;

  return (
    <div className="space-y-4">
      <AiCostNotice featureCode={featureCode} />
      <div className="flex justify-end">
        <Button size="sm" variant="premium" onClick={() => void generate()} disabled={generating}>
          {generating ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Sparkles className="size-3.5" />
          )}
          {text ? "إعادة التوليد" : `توليد ${title}`}
        </Button>
      </div>
      {text ? (
        <div className="rounded-2xl border border-border bg-surface p-4 text-sm leading-8 whitespace-pre-wrap">
          {text}
        </div>
      ) : (
        <EmptyState
          icon={Wand2}
          title={`لا يوجد ${title} بعد`}
          subtitle="سيتم توليده من محتوى الدرس فقط."
        />
      )}
    </div>
  );
}

type Flashcard = {
  id: string;
  front: string;
  back: string;
  hint: string;
};

function FlashcardsPanel({ lessonId, lessonText }: { lessonId: string; lessonText: string }) {
  const { user, role } = useAuth();
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  async function load() {
    setLoading(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("flashcards")
        .select("id, front, back, hint, sort_order")
        .eq("lesson_id", lessonId)
        .order("sort_order");
      if (error) throw error;
      const rows = (data ?? []) as Array<Flashcard & { sort_order?: number }>;
      setCards(rows);
      await offlineDb.flashcards.bulkPut(
        rows.map((card, i) => ({
          id: card.id,
          lessonId,
          front: card.front,
          back: card.back,
          hint: card.hint,
          sortOrder: card.sort_order ?? i,
          updatedAt: new Date().toISOString(),
        })),
      );
    } catch {
      const cached = await offlineDb.flashcards
        .where("lessonId")
        .equals(lessonId)
        .sortBy("sortOrder");
      setCards(
        cached.map((card) => ({
          id: card.id,
          front: card.front,
          back: card.back,
          hint: card.hint,
        })),
      );
    } finally {
      setIndex(0);
      setFlipped(false);
      setLoading(false);
    }
  }

  async function generate() {
    if (!user || !hasEnoughSourceContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }
    setGenerating(true);
    try {
      const { result, deducted } = await runPointGatedAi({
        userId: user.id,
        role,
        featureCode: "flashcards",
        lessonId,
        generate: () => generateFlashcards(lessonText, 10),
        toOutputText: (next) => next.map((card) => `${card.front}\n${card.back}`).join("\n\n"),
        toOutputJson: (next) => ({ cards: next }) as Json,
      });

      if (role === "teacher" || role === "admin") {
        const rows = result.map((card, i) => ({
          lesson_id: lessonId,
          created_by: user.id,
          front: card.front,
          back: card.back,
          hint: card.hint,
          sort_order: i,
          is_ai_generated: true,
        }));
        const { data, error } = await supabase
          .from("flashcards")
          .insert(rows)
          .select("id, front, back, hint, sort_order");
        if (error) throw error;
        const saved = (data ?? []) as Array<Flashcard & { sort_order?: number }>;
        await offlineDb.flashcards.bulkPut(
          saved.map((card, i) => ({
            id: card.id,
            lessonId,
            front: card.front,
            back: card.back,
            hint: card.hint,
            sortOrder: card.sort_order ?? i,
            updatedAt: new Date().toISOString(),
          })),
        );
        setCards(saved);
      } else {
        const timestamp = Date.now();
        const localCards = result.map((card, i) => ({
          id: `local-${lessonId}-${timestamp}-${i}`,
          ...card,
        }));
        await offlineDb.flashcards.bulkPut(
          localCards.map((card, i) => ({
            id: card.id,
            lessonId,
            front: card.front,
            back: card.back,
            hint: card.hint,
            sortOrder: i,
            updatedAt: new Date().toISOString(),
          })),
        );
        setCards(localCards);
      }

      setIndex(0);
      setFlipped(false);
      showDeductionToast(deducted, "تم توليد البطاقات وحفظها للقراءة دون إنترنت.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر توليد البطاقات.");
    } finally {
      setGenerating(false);
    }
  }

  async function rate(quality: 0 | 3 | 5) {
    const card = cards[index];
    if (!card || !user) return;

    if (!card.id.startsWith("local-")) {
      const { data: existing } = await supabase
        .from("flashcard_reviews")
        .select("ease, interval_days, review_count")
        .eq("user_id", user.id)
        .eq("flashcard_id", card.id)
        .maybeSingle();
      const prevEase = existing?.ease ?? 250;
      const prevInterval = existing?.interval_days ?? 1;
      const reviewCount = (existing?.review_count ?? 0) + 1;
      const ease = quality < 3 ? Math.max(130, prevEase - 20) : prevEase + (quality === 5 ? 15 : 0);
      const interval =
        quality < 3
          ? 1
          : reviewCount === 1
            ? 1
            : reviewCount === 2
              ? 3
              : Math.round(prevInterval * (ease / 100));
      const dueAt = new Date(Date.now() + interval * 86400000).toISOString();
      await supabase.from("flashcard_reviews").upsert(
        {
          user_id: user.id,
          flashcard_id: card.id,
          ease,
          interval_days: interval,
          due_at: dueAt,
          review_count: reviewCount,
          last_quality: quality,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,flashcard_id" },
      );
    }

    try {
      const result = await awardPoints({
        actionType: "flashcards_reviewed",
        reason: "مراجعة بطاقات تعليمية",
        relatedLessonId: lessonId,
        idempotencyKey: `flashcard-review:${lessonId}:${new Date().toISOString().slice(0, 10)}`,
      });
      if (result.awarded && result.points_change > 0)
        toast.success(`+${result.points_change} نقاط لمراجعة البطاقات`);
    } catch {
      // Points are helpful, but review flow should never stop because of a temporary sync issue.
    }

    next();
  }

  function next() {
    setFlipped(false);
    setIndex((current) => (current + 1 < cards.length ? current + 1 : 0));
  }

  function previous() {
    setFlipped(false);
    setIndex((current) => (current - 1 >= 0 ? current - 1 : cards.length - 1));
  }

  if (loading) return <Skeleton className="h-64 w-full" />;

  if (cards.length === 0) {
    return (
      <div className="space-y-4">
        <AiCostNotice featureCode="flashcards" />
        <EmptyState
          icon={Layers}
          title="لا توجد بطاقات بعد"
          subtitle="ولّد بطاقات مراجعة جميلة من محتوى الدرس."
        />
        <div className="flex justify-center">
          <Button variant="premium" onClick={() => void generate()} disabled={generating}>
            {generating ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            توليد بطاقات
          </Button>
        </div>
      </div>
    );
  }

  const card = cards[index];
  const progress = Math.round(((index + 1) / cards.length) * 100);

  return (
    <div className="space-y-4">
      <AiCostNotice featureCode="flashcards" />
      <div className="flex items-center justify-between gap-3 text-xs font-bold text-muted-foreground">
        <span>
          البطاقة {index + 1} / {cards.length}
        </span>
        <Button size="sm" variant="ghost" onClick={() => void generate()} disabled={generating}>
          <RefreshCw className={`size-3.5 ${generating ? "animate-spin" : ""}`} />
          توليد جديد
        </Button>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-brand transition-all"
          style={{ width: `${progress}%` }}
        />
      </div>

      <button
        type="button"
        onClick={() => setFlipped((current) => !current)}
        className="group relative h-72 w-full select-none rounded-[2rem] border border-border bg-gradient-to-br from-background via-surface to-secondary/60 p-5 text-center shadow-panel transition-all [perspective:1000px] hover:-translate-y-0.5"
      >
        <div
          className={`relative h-full rounded-[1.5rem] transition-transform duration-500 [transform-style:preserve-3d] ${
            flipped ? "[transform:rotateY(180deg)]" : ""
          }`}
        >
          <FlashcardFace label="السؤال" text={card.front} hint={card.hint} />
          <FlashcardFace label="الإجابة" text={card.back} flipped />
        </div>
      </button>

      <div className="grid gap-2 sm:grid-cols-[auto_1fr_1fr_auto]">
        <Button variant="soft" onClick={previous}>
          <ChevronRight className="size-4" />
          السابق
        </Button>
        <Button variant="soft" onClick={() => void rate(0)}>
          <RotateCcw className="size-4" />
          أحتاج مراجعة
        </Button>
        <Button variant="premium" onClick={() => void rate(5)}>
          <CheckCircle2 className="size-4" />
          أتقنتها
        </Button>
        <Button variant="soft" onClick={next}>
          التالي
          <ChevronLeft className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function FlashcardFace({
  label,
  text,
  hint,
  flipped,
}: {
  label: string;
  text: string;
  hint?: string;
  flipped?: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 flex flex-col items-center justify-center rounded-[1.5rem] border border-border bg-card p-6 [backface-visibility:hidden] ${
        flipped ? "[transform:rotateY(180deg)]" : ""
      }`}
    >
      <span className="absolute right-4 top-4 rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand">
        {label}
      </span>
      <p className="max-w-2xl text-xl font-extrabold leading-relaxed sm:text-2xl">{text}</p>
      {hint && !flipped && (
        <p className="mt-4 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-muted-foreground">
          تلميح: {hint}
        </p>
      )}
    </div>
  );
}

function MindMapPanel({ lessonId, lessonText }: { lessonId: string; lessonText: string }) {
  const { user, role } = useAuth();
  const [mind, setMind] = useState<{ root: MindMapNode } | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  async function load() {
    setLoading(true);
    const localKey = `mindmap:${lessonId}`;
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("lesson_mindmaps")
        .select("graph")
        .eq("lesson_id", lessonId)
        .maybeSingle();
      if (error) throw error;
      if (data?.graph) {
        const graph = data.graph as { root: MindMapNode };
        setMind(graph);
        localStorage.setItem(localKey, JSON.stringify(graph));
      } else {
        const cached = localStorage.getItem(localKey);
        setMind(cached ? (JSON.parse(cached) as { root: MindMapNode }) : null);
      }
    } catch {
      const cached = localStorage.getItem(localKey);
      setMind(cached ? (JSON.parse(cached) as { root: MindMapNode }) : null);
    } finally {
      setLoading(false);
    }
  }

  async function generate() {
    if (!user || !hasEnoughSourceContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }
    setGenerating(true);
    try {
      const { result, deducted } = await runPointGatedAi({
        userId: user.id,
        role,
        featureCode: "mind_map",
        lessonId,
        generate: () => generateMindMap(lessonText),
        persist: async (next) => {
          if (role === "student") return;
          await supabase.from("lesson_mindmaps").upsert(
            {
              lesson_id: lessonId,
              title: next.root.label,
              graph: next as unknown as Json,
              created_by: user.id,
            },
            { onConflict: "lesson_id" },
          );
        },
        toOutputText: (next) => JSON.stringify(next.root),
        toOutputJson: (next) => next as unknown as Json,
      });
      setMind(result);
      localStorage.setItem(`mindmap:${lessonId}`, JSON.stringify(result));
      showDeductionToast(deducted, "تم إنشاء الخريطة الذهنية.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر توليد الخريطة الذهنية.");
    } finally {
      setGenerating(false);
    }
  }

  if (loading) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      <AiCostNotice featureCode="mind_map" />
      <div className="flex justify-end">
        <Button size="sm" variant="premium" onClick={() => void generate()} disabled={generating}>
          {generating ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Sparkles className="size-3.5" />
          )}
          {mind ? "إعادة الإنشاء" : "إنشاء خريطة ذهنية"}
        </Button>
      </div>

      {mind ? (
        <div className="overflow-x-auto rounded-[2rem] border border-border bg-surface p-4 sm:p-6">
          <MindMapTree node={mind.root} level={0} />
        </div>
      ) : (
        <EmptyState
          icon={Network}
          title="لا توجد خريطة ذهنية بعد"
          subtitle="حوّل الدرس إلى بنية مرئية واضحة ومتدرجة."
        />
      )}
    </div>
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
        className={`inline-flex max-w-[18rem] items-center justify-center rounded-2xl border px-4 py-2 text-sm font-extrabold leading-6 ${cls}`}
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

type PracticeQuestion = {
  id: string;
  prompt: string;
  options: string[];
  correct_option: number;
  explanation: string;
};

function PracticeQuizPanel({ lessonId, lessonText }: { lessonId: string; lessonText: string }) {
  const { user, role } = useAuth();
  const quizId = `practice-${lessonId}`;
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    void offlineDb.quizQuestions
      .where("quizId")
      .equals(quizId)
      .sortBy("sortOrder")
      .then((cached) => {
        setQuestions(
          cached.map((item) => ({
            id: item.id,
            prompt: item.prompt,
            options: item.options,
            correct_option: item.correctOption,
            explanation: item.explanation,
          })),
        );
        setLoading(false);
      });
  }, [quizId]);

  async function generate() {
    if (!user || !hasEnoughSourceContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }
    setGenerating(true);
    try {
      const { result, deducted } = await runPointGatedAi({
        userId: user.id,
        role,
        featureCode: "practice_quiz",
        lessonId,
        generate: () => generateQuizQuestions(lessonText, 6),
        toOutputText: (next) =>
          next.map((question, i) => `${i + 1}. ${question.prompt}`).join("\n"),
        toOutputJson: (next) => ({ questions: next }) as Json,
      });
      const timestamp = Date.now();
      const nextQuestions = result.map((question, index) => ({
        id: `${quizId}-${timestamp}-${index}`,
        prompt: question.prompt,
        options: question.options,
        correct_option: question.correct_option,
        explanation: question.explanation,
      }));
      await offlineDb.quizQuestions.where("quizId").equals(quizId).delete();
      await offlineDb.quizQuestions.bulkPut(
        nextQuestions.map((question, index) => ({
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
      setQuestions(nextQuestions);
      setAnswers({});
      setSubmitted(false);
      setScore(null);
      showDeductionToast(deducted, "تم توليد اختبار تدريبي وحفظه محليًا.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر توليد الاختبار التدريبي.");
    } finally {
      setGenerating(false);
    }
  }

  async function submit() {
    if (questions.length === 0) return;
    const correct = questions.reduce(
      (sum, question) => sum + (answers[question.id] === question.correct_option ? 1 : 0),
      0,
    );
    const nextScore = Math.round((correct / questions.length) * 100);
    setScore(nextScore);
    setSubmitted(true);
    await offlineDb.quizAttempts.put({
      quizId,
      clientAttemptId: `practice-${Date.now()}`,
      answers,
      score: nextScore,
      completed: true,
      clientUpdatedAt: new Date().toISOString(),
      dirty: false,
    });
  }

  if (loading) return <Skeleton className="h-56 w-full" />;

  return (
    <div className="space-y-4">
      <AiCostNotice featureCode="practice_quiz" />
      <div className="flex justify-end">
        <Button size="sm" variant="premium" onClick={() => void generate()} disabled={generating}>
          {generating ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Sparkles className="size-3.5" />
          )}
          {questions.length ? "توليد اختبار جديد" : "توليد اختبار تدريبي"}
        </Button>
      </div>

      {questions.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="لا يوجد اختبار تدريبي بعد"
          subtitle="ولّد أسئلة اختيار من متعدد من محتوى الدرس فقط."
        />
      ) : (
        <div className="space-y-4">
          {questions.map((question, questionIndex) => (
            <div key={question.id} className="rounded-2xl border border-border bg-surface p-4">
              <p className="font-extrabold">
                {questionIndex + 1}. {question.prompt}
              </p>
              <div className="mt-3 grid gap-2">
                {question.options.map((option, optionIndex) => {
                  const selected = answers[question.id] === optionIndex;
                  const correct = submitted && optionIndex === question.correct_option;
                  const wrong = submitted && selected && optionIndex !== question.correct_option;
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
                              : "border-border bg-background hover:bg-secondary"
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
              {submitted && question.explanation && (
                <p className="mt-3 rounded-xl bg-background p-3 text-xs leading-6 text-muted-foreground">
                  التفسير: {question.explanation}
                </p>
              )}
            </div>
          ))}

          {!submitted ? (
            <Button
              variant="premium"
              onClick={() => void submit()}
              disabled={Object.keys(answers).length < questions.length}
            >
              إرسال الإجابات
            </Button>
          ) : (
            <div className="rounded-2xl border border-brand/25 bg-brand/10 p-4 font-extrabold text-brand">
              نتيجتك: {score}%{" "}
              {score !== null && score >= 80 ? "· ممتاز" : "· راجع النقاط الصعبة ثم حاول مجددًا"}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type ChatMessage = { id?: string; role: "user" | "assistant"; content: string };

function ChatPanel({
  lessonId,
  lessonTitle,
  lessonText,
}: {
  lessonId: string;
  lessonTitle: string;
  lessonText: string;
}) {
  const { user, role } = useAuth();
  const [chatId, setChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, user?.id]);

  async function init() {
    if (!user) return;
    setLoading(true);
    const { data: existing } = await supabase
      .from("lesson_chats")
      .select("id")
      .eq("user_id", user.id)
      .eq("lesson_id", lessonId)
      .maybeSingle();
    let id = existing?.id;
    if (!id) {
      const { data: created } = await supabase
        .from("lesson_chats")
        .insert({ user_id: user.id, lesson_id: lessonId, title: lessonTitle })
        .select("id")
        .single();
      id = created?.id;
    }
    setChatId(id ?? null);
    if (id) {
      const { data } = await supabase
        .from("lesson_chat_messages")
        .select("id, role, content")
        .eq("chat_id", id)
        .order("created_at");
      setMessages((data ?? []) as ChatMessage[]);
    }
    setLoading(false);
  }

  async function send() {
    const text = input.trim();
    if (!text || !chatId || sending || !user) return;
    if (!hasEnoughSourceContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }
    setSending(true);
    setInput("");
    try {
      const currentMessages = messages;
      const { result, deducted } = await runPointGatedAi({
        userId: user.id,
        role,
        featureCode: "ask_ai_question",
        lessonId,
        generate: () => chatWithContext(lessonText, currentMessages, text),
        persist: async (reply) => {
          await supabase
            .from("lesson_chat_messages")
            .insert({ chat_id: chatId, role: "user", content: text });
          await supabase
            .from("lesson_chat_messages")
            .insert({ chat_id: chatId, role: "assistant", content: reply });
        },
        toOutputText: (reply) => reply,
        toOutputJson: (reply) => ({ question: text, answer: reply }) as Json,
      });
      setMessages((current) => [
        ...current,
        { role: "user", content: text },
        { role: "assistant", content: result },
      ]);
      showDeductionToast(deducted);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر إرسال السؤال.");
    } finally {
      setSending(false);
    }
  }

  async function clearChat() {
    if (!chatId) return;
    await supabase.from("lesson_chat_messages").delete().eq("chat_id", chatId);
    setMessages([]);
  }

  if (loading) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="flex h-[440px] flex-col gap-3">
      <AiCostNotice featureCode="ask_ai_question" />
      <div className="flex items-center justify-between text-xs">
        <p className="text-muted-foreground">
          الإجابة من محتوى الدرس فقط. إذا لم يكفِ المحتوى سيظهر تنبيه واضح.
        </p>
        {messages.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => void clearChat()}>
            <Trash2 className="size-3.5" />
            مسح
          </Button>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto rounded-2xl bg-surface/60 p-3">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">
            ابدأ بسؤال مثل: اشرح لي الفكرة الرئيسية بأسلوب مبسط.
          </div>
        ) : (
          messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`flex ${message.role === "user" ? "justify-start" : "justify-end"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-7 whitespace-pre-wrap ${
                  message.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card"
                }`}
              >
                {message.content}
              </div>
            </div>
          ))
        )}
        {sending && (
          <div className="flex justify-end">
            <div className="rounded-2xl border border-border bg-card px-3 py-2 text-sm">
              <Loader2 className="inline size-3.5 animate-spin" /> يفكر...
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <Textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="اكتب سؤالك..."
          className="max-h-32 min-h-[44px] resize-none"
          disabled={sending}
        />
        <Button onClick={() => void send()} disabled={sending || !input.trim()} variant="premium">
          <Send className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function NotesPanel({ lessonId }: { lessonId: string }) {
  const { user } = useAuth();
  const [content, setContent] = useState("");
  const [noteId, setNoteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, user?.id]);

  async function load() {
    if (!user) return;
    setLoading(true);
    const cacheKey = `note:${user.id}:${lessonId}`;
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
      const { data } = await supabase
        .from("personal_notes")
        .select("id, content")
        .eq("user_id", user.id)
        .eq("lesson_id", lessonId)
        .maybeSingle();
      setNoteId(data?.id ?? null);
      setContent(data?.content ?? localStorage.getItem(cacheKey) ?? "");
    } catch {
      setContent(localStorage.getItem(cacheKey) ?? "");
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!user) return;
    setSaving(true);
    const cacheKey = `note:${user.id}:${lessonId}`;
    localStorage.setItem(cacheKey, content);
    try {
      if (noteId) {
        await supabase.from("personal_notes").update({ content }).eq("id", noteId);
      } else {
        const { data } = await supabase
          .from("personal_notes")
          .insert({ user_id: user.id, lesson_id: lessonId, content })
          .select("id")
          .single();
        setNoteId(data?.id ?? null);
      }
      toast.success("حُفظت الملاحظة.");
    } catch {
      toast.success("حُفظت الملاحظة محليًا وستبقى متاحة دون إنترنت.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Skeleton className="h-48 w-full" />;

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        ملاحظاتك خاصة بك، وتُحفظ محليًا أيضًا للقراءة دون إنترنت.
      </p>
      <Textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder="اكتب أفكارك، أسئلتك، وتذكيراتك..."
        className="min-h-[260px] rounded-2xl border-warning/40 bg-warning/5 leading-8"
      />
      <div className="flex justify-end">
        <Button onClick={() => void save()} disabled={saving} variant="premium">
          {saving && <Loader2 className="size-4 animate-spin" />}
          حفظ
        </Button>
      </div>
    </div>
  );
}

function AudioPanel({ lessonId, lessonText }: { lessonId: string; lessonText: string }) {
  const { user, role } = useAuth();
  const [script, setScript] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  async function load() {
    setLoading(true);
    const cached = await latestAiOutput(lessonId, "audio_script");
    try {
      const { data } = await supabase
        .from("lesson_audio")
        .select("script")
        .eq("lesson_id", lessonId)
        .maybeSingle();
      setScript(data?.script ?? cached?.outputText ?? "");
    } catch {
      setScript(cached?.outputText ?? "");
    } finally {
      setLoading(false);
    }
  }

  async function generate() {
    if (!user || !hasEnoughSourceContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }
    setGenerating(true);
    try {
      const { result, deducted } = await runPointGatedAi({
        userId: user.id,
        role,
        featureCode: "audio_script",
        lessonId,
        generate: () => generateAudioScript(lessonText),
        persist: async (next) => {
          if (role === "student") return;
          await supabase
            .from("lesson_audio")
            .upsert(
              { lesson_id: lessonId, script: next, created_by: user.id },
              { onConflict: "lesson_id" },
            );
        },
        toOutputText: (next) => next,
        toOutputJson: (next) => ({ script: next }) as Json,
      });
      const cleanText = sanitizeArabicForTTS(result);
      setScript(cleanText);
      showDeductionToast(deducted, "تم إعداد نص الشرح الصوتي.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر توليد الشرح الصوتي.");
    } finally {
      setGenerating(false);
    }
  }

  function toggleSpeak() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.error("متصفحك لا يدعم التشغيل الصوتي.");
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    if (!script) return;
    const utterance = new SpeechSynthesisUtterance(sanitizeArabicForTTS(script));
    utterance.lang = "ar-SA";
    utterance.rate = 0.95;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  }

  if (loading) return <Skeleton className="h-48 w-full" />;

  return (
    <div className="space-y-4">
      <AiCostNotice featureCode="audio_script" />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="premium" onClick={() => void generate()} disabled={generating}>
          {generating ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Sparkles className="size-3.5" />
          )}
          {script ? "إعادة التوليد" : "توليد نص الشرح"}
        </Button>
        {script && (
          <Button size="sm" variant="soft" onClick={toggleSpeak}>
            {speaking ? <Pause className="size-3.5" /> : <Volume2 className="size-3.5" />}
            {speaking ? "إيقاف" : "تشغيل صوتي"}
          </Button>
        )}
      </div>
      {script ? (
        <div className="rounded-2xl border border-border bg-surface p-4 text-sm leading-8 whitespace-pre-wrap">
          {script}
        </div>
      ) : (
        <EmptyState
          icon={Headphones}
          title="لا يوجد شرح صوتي بعد"
          subtitle="ولّد نصًا مناسبًا للقراءة الصوتية من الدرس."
        />
      )}
    </div>
  );
}

function AiCostNotice({ featureCode }: { featureCode: AiFeatureCode }) {
  const { user, role } = useAuth();
  const [cost, setCost] = useState<AiFeatureCost | null>(null);
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    void getAiFeatureCost(featureCode)
      .then(async (nextCost) => {
        if (!mounted) return;
        setCost(nextCost);
        if (role === "student") {
          const snapshot = await getPointsSnapshot(user.id);
          if (mounted) setBalance(snapshot.balance);
        } else {
          setBalance(null);
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [featureCode, role, user]);

  if (!user || !cost) return null;
  if (role === "teacher" || role === "admin") {
    return (
      <div className="rounded-2xl border border-success/30 bg-success/10 px-3 py-2 text-xs font-bold text-success">
        هذه الأداة مجانية للمعلمين والمشرفين.
      </div>
    );
  }

  const insufficient = typeof balance === "number" && balance < cost.cost_points;
  return (
    <div
      className={`rounded-2xl border px-3 py-2 text-xs font-bold ${
        insufficient
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : "border-brand/25 bg-brand/10 text-brand"
      }`}
    >
      تكلفة هذه الأداة: {cost.cost_points} نقطة
      {typeof balance === "number" ? ` · رصيدك الحالي: ${balance} نقطة` : ""}
      {insufficient ? " · رصيدك غير كافٍ لاستخدام هذه الأداة" : ""}
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-surface/50 p-8 text-center">
      <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
        <Icon className="size-5" />
      </div>
      <p className="text-sm font-bold">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
    </div>
  );
}

function hasEnoughSourceContent(text: string) {
  return text.replace(/\s+/g, " ").trim().length >= 80;
}

function showDeductionToast(deducted: number, fallback = "تم توليد النتيجة.") {
  toast.success(deducted > 0 ? `تم خصم ${deducted} نقطة بعد توليد النتيجة` : fallback);
}

async function latestAiOutput(lessonId: string, featureCode: AiFeatureCode) {
  const rows = await offlineDb.aiOutputs.where("featureCode").equals(featureCode).toArray();
  return rows
    .filter((row) => row.lessonId === lessonId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

function extractKeyPoints(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const points = (value as { key_points?: unknown }).key_points;
  return Array.isArray(points)
    ? points.filter((item): item is string => typeof item === "string")
    : [];
}

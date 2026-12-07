import type { AppRole } from "@/auth/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { offlineDb } from "@/offline/db";

export const INSUFFICIENT_CONTENT_MESSAGE =
  "لا يوجد محتوى كافٍ لتوليد نتيجة دقيقة. يرجى رفع مصدر تعليمي أو مراجعة المحتوى أولًا.";

export const INSUFFICIENT_POINTS_MESSAGE = "رصيدك غير كافٍ لاستخدام هذه الأداة";

export type PointAwardResult = {
  awarded: boolean;
  duplicate?: boolean;
  daily_limit_reached?: boolean;
  points_change: number;
  balance: number;
  streak?: number;
};

export type PointsSnapshot = {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  earnedToday: number;
  currentStreak: number;
  updatedAt: string;
};

export type AiFeatureCode =
  | "lesson_summary"
  | "simple_explanation"
  | "detailed_explanation"
  | "ask_ai_question"
  | "flashcards"
  | "mind_map"
  | "practice_quiz"
  | "lesson_quiz"
  | "lesson_part_quiz"
  | "unit_test"
  | "semester_exam"
  | "final_review_exam"
  | "revision_guide"
  | "key_points"
  | "teacher_notes"
  | "student_qa"
  | "audio_script";

export type AiFeatureCost = {
  feature_code: AiFeatureCode;
  title_ar: string;
  cost_points: number;
  is_active: boolean;
};

const DEFAULT_AI_COSTS: Record<AiFeatureCode, AiFeatureCost> = {
  lesson_summary: {
    feature_code: "lesson_summary",
    title_ar: "تلخيص الدرس",
    cost_points: 15,
    is_active: true,
  },
  simple_explanation: {
    feature_code: "simple_explanation",
    title_ar: "شرح مبسط للدرس",
    cost_points: 20,
    is_active: true,
  },
  detailed_explanation: {
    feature_code: "detailed_explanation",
    title_ar: "شرح مفصل للدرس",
    cost_points: 25,
    is_active: true,
  },
  ask_ai_question: {
    feature_code: "ask_ai_question",
    title_ar: "سؤال الذكاء الاصطناعي",
    cost_points: 5,
    is_active: true,
  },
  flashcards: {
    feature_code: "flashcards",
    title_ar: "توليد بطاقات تعليمية",
    cost_points: 20,
    is_active: true,
  },
  mind_map: {
    feature_code: "mind_map",
    title_ar: "توليد خريطة ذهنية",
    cost_points: 25,
    is_active: true,
  },
  practice_quiz: {
    feature_code: "practice_quiz",
    title_ar: "توليد اختبار تدريبي",
    cost_points: 20,
    is_active: true,
  },
  lesson_quiz: {
    feature_code: "lesson_quiz",
    title_ar: "اختبار درس",
    cost_points: 20,
    is_active: true,
  },
  lesson_part_quiz: {
    feature_code: "lesson_part_quiz",
    title_ar: "اختبار جزء من درس",
    cost_points: 15,
    is_active: true,
  },
  unit_test: {
    feature_code: "unit_test",
    title_ar: "اختبار وحدة",
    cost_points: 30,
    is_active: true,
  },
  semester_exam: {
    feature_code: "semester_exam",
    title_ar: "اختبار فصل",
    cost_points: 40,
    is_active: true,
  },
  final_review_exam: {
    feature_code: "final_review_exam",
    title_ar: "اختبار مراجعة نهائية",
    cost_points: 45,
    is_active: true,
  },
  revision_guide: {
    feature_code: "revision_guide",
    title_ar: "توليد دليل مراجعة",
    cost_points: 25,
    is_active: true,
  },
  key_points: {
    feature_code: "key_points",
    title_ar: "نقاط رئيسية",
    cost_points: 10,
    is_active: true,
  },
  teacher_notes: {
    feature_code: "teacher_notes",
    title_ar: "ملاحظات معلم",
    cost_points: 20,
    is_active: true,
  },
  student_qa: {
    feature_code: "student_qa",
    title_ar: "أسئلة وأجوبة للطالب",
    cost_points: 20,
    is_active: true,
  },
  audio_script: {
    feature_code: "audio_script",
    title_ar: "نص شرح صوتي",
    cost_points: 30,
    is_active: true,
  },
};

function asRecord(value: Json | Record<string, unknown> | null): Record<string, unknown> {
  return typeof value === "object" && value && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asNumber(value: unknown) {
  return typeof value === "number" ? value : Number(value ?? 0);
}

function asPointAwardResult(value: Json | null): PointAwardResult {
  const row = asRecord(value);
  return {
    awarded: Boolean(row.awarded),
    duplicate: Boolean(row.duplicate),
    daily_limit_reached: Boolean(row.daily_limit_reached),
    points_change: asNumber(row.points_change),
    balance: asNumber(row.balance),
    streak: row.streak === undefined ? undefined : asNumber(row.streak),
  };
}

export async function getPointsSnapshot(userId: string): Promise<PointsSnapshot> {
  const fallback: PointsSnapshot = {
    balance: 0,
    lifetimeEarned: 0,
    lifetimeSpent: 0,
    earnedToday: 0,
    currentStreak: 0,
    updatedAt: new Date().toISOString(),
  };

  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [{ data: balance }, { data: todayRows }] = await Promise.all([
      supabase
        .from("student_point_balances")
        .select("balance, lifetime_earned, lifetime_spent, current_streak, updated_at")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("points_transactions")
        .select("points_change")
        .eq("user_id", userId)
        .gt("points_change", 0)
        .gte("created_at", todayStart.toISOString()),
    ]);

    const snapshot: PointsSnapshot = {
      balance: balance?.balance ?? 0,
      lifetimeEarned: balance?.lifetime_earned ?? 0,
      lifetimeSpent: balance?.lifetime_spent ?? 0,
      earnedToday: (todayRows ?? []).reduce((sum, row) => sum + row.points_change, 0),
      currentStreak: balance?.current_streak ?? 0,
      updatedAt: balance?.updated_at ?? new Date().toISOString(),
    };

    await offlineDb.pointsSnapshots.put({ userId, ...snapshot });
    return snapshot;
  } catch {
    const cached = await offlineDb.pointsSnapshots.get(userId);
    if (!cached) return fallback;
    return {
      balance: cached.balance,
      lifetimeEarned: cached.lifetimeEarned,
      lifetimeSpent: cached.lifetimeSpent,
      earnedToday: cached.earnedToday,
      currentStreak: cached.currentStreak,
      updatedAt: cached.updatedAt,
    };
  }
}

export async function getRecentPointHistory(userId: string, limit = 8) {
  const { data } = await supabase
    .from("points_transactions")
    .select("id, action_type, points_change, reason, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return data ?? [];
}

export async function awardPoints(args: {
  actionType: string;
  reason: string;
  relatedCourseId?: string | null;
  relatedLessonId?: string | null;
  relatedQuizId?: string | null;
  relatedCurriculumLessonId?: string | null;
  relatedLessonPartId?: string | null;
  idempotencyKey?: string | null;
  points?: number | null;
  targetUserId?: string | null;
  metadata?: Json;
}) {
  const { data, error } = await supabase.rpc("award_student_points", {
    _action_type: args.actionType,
    _reason: args.reason,
    _points: args.points ?? null,
    _related_course_id: args.relatedCourseId ?? null,
    _related_lesson_id: args.relatedLessonId ?? null,
    _related_quiz_id: args.relatedQuizId ?? null,
    _idempotency_key: args.idempotencyKey ?? null,
    _metadata: args.metadata ?? {},
    _target_user_id: args.targetUserId ?? null,
    _related_curriculum_lesson_id: args.relatedCurriculumLessonId ?? null,
    _related_lesson_part_id: args.relatedLessonPartId ?? null,
  });

  if (error) throw error;
  return asPointAwardResult(data);
}

export async function getAiFeatureCost(featureCode: AiFeatureCode): Promise<AiFeatureCost> {
  try {
    const { data, error } = await supabase
      .from("ai_feature_costs")
      .select("feature_code, title_ar, cost_points, is_active")
      .eq("feature_code", featureCode)
      .maybeSingle();
    if (error) throw error;
    return (data as AiFeatureCost | null) ?? DEFAULT_AI_COSTS[featureCode];
  } catch {
    return DEFAULT_AI_COSTS[featureCode];
  }
}

export async function spendAiPoints(args: {
  featureCode: AiFeatureCode;
  lessonId?: string | null;
  outputId?: string | null;
  metadata?: Json;
}) {
  const { data, error } = await supabase.rpc("spend_ai_points", {
    _feature_code: args.featureCode,
    _related_lesson_id: args.lessonId ?? null,
    _output_id: args.outputId ?? null,
    _metadata: args.metadata ?? {},
  });

  if (error) {
    if ((error.message ?? "").toLowerCase().includes("insufficient")) {
      throw new Error(INSUFFICIENT_POINTS_MESSAGE);
    }
    throw error;
  }
  return asPointAwardResult(data);
}

export async function saveGeneratedAiOutput(args: {
  id: string;
  userId: string;
  featureCode: AiFeatureCode;
  lessonId?: string | null;
  curriculumLessonId?: string | null;
  lessonPartId?: string | null;
  sourceFileId?: string | null;
  sourceBookId?: string | null;
  sourceUnitId?: string | null;
  sourcePages?: Json;
  outputText: string;
  outputJson?: Json;
  costPoints: number;
}) {
  const createdAt = new Date().toISOString();
  await offlineDb.aiOutputs.put({
    id: args.id,
    userId: args.userId,
    featureCode: args.featureCode,
    lessonId: args.lessonId ?? undefined,
    curriculumLessonId: args.curriculumLessonId ?? undefined,
    lessonPartId: args.lessonPartId ?? undefined,
    outputText: args.outputText,
    outputJson: args.outputJson ?? {},
    costPoints: args.costPoints,
    createdAt,
  });

  const { error } = await supabase.from("generated_ai_outputs").insert({
    id: args.id,
    user_id: args.userId,
    feature_code: args.featureCode,
    lesson_id: args.lessonId ?? null,
    curriculum_lesson_id: args.curriculumLessonId ?? null,
    lesson_part_id: args.lessonPartId ?? null,
    source_file_id: args.sourceFileId ?? null,
    source_book_id: args.sourceBookId ?? null,
    source_unit_id: args.sourceUnitId ?? null,
    source_pages: args.sourcePages ?? [],
    output_text: args.outputText,
    output_json: args.outputJson ?? {},
    cost_points: args.costPoints,
  });

  if (error) throw error;
}

export function pointsCostLine(cost: AiFeatureCost, balance?: number) {
  const parts = [`تكلفة هذه الأداة: ${cost.cost_points} نقطة`];
  if (typeof balance === "number") parts.push(`رصيدك الحالي: ${balance} نقطة`);
  return parts.join(" · ");
}

export async function runPointGatedAi<T>(args: {
  userId: string;
  role: AppRole | null;
  featureCode: AiFeatureCode;
  lessonId?: string | null;
  curriculumLessonId?: string | null;
  lessonPartId?: string | null;
  sourceFileId?: string | null;
  sourceBookId?: string | null;
  sourceUnitId?: string | null;
  sourcePages?: Json;
  generate: () => Promise<T>;
  persist?: (result: T, outputId: string) => Promise<void>;
  toOutputText: (result: T) => string;
  toOutputJson?: (result: T) => Json;
  confirm?: boolean;
}) {
  const cost = await getAiFeatureCost(args.featureCode);
  const isFree = args.role === "teacher" || args.role === "admin" || cost.cost_points === 0;
  let balance: PointsSnapshot | null = null;

  if (!isFree) {
    balance = await getPointsSnapshot(args.userId);
    if (balance.balance < cost.cost_points) {
      throw new Error(INSUFFICIENT_POINTS_MESSAGE);
    }
    if (args.confirm !== false && typeof window !== "undefined") {
      const ok = window.confirm(`${pointsCostLine(cost, balance.balance)}\n\nهل تريد المتابعة؟`);
      if (!ok) throw new Error("تم إلغاء استخدام الأداة.");
    }
  }

  const result = await args.generate();
  const outputId = crypto.randomUUID();
  const outputText = args.toOutputText(result);
  const outputJson = args.toOutputJson?.(result) ?? ({ value: outputText } as Json);

  if (args.persist) {
    await args.persist(result, outputId);
  }

  await saveGeneratedAiOutput({
    id: outputId,
    userId: args.userId,
    featureCode: args.featureCode,
    lessonId: args.lessonId ?? null,
    curriculumLessonId: args.curriculumLessonId ?? null,
    lessonPartId: args.lessonPartId ?? null,
    sourceFileId: args.sourceFileId ?? null,
    sourceBookId: args.sourceBookId ?? null,
    sourceUnitId: args.sourceUnitId ?? null,
    sourcePages: args.sourcePages ?? [],
    outputText,
    outputJson,
    costPoints: isFree ? 0 : cost.cost_points,
  });

  if (!isFree) {
    await spendAiPoints({
      featureCode: args.featureCode,
      lessonId: args.lessonId ?? null,
      outputId,
      metadata: {
        featureTitle: cost.title_ar,
        curriculumLessonId: args.curriculumLessonId ?? null,
        lessonPartId: args.lessonPartId ?? null,
      },
    });
  }

  return {
    result,
    cost,
    deducted: isFree ? 0 : cost.cost_points,
  };
}

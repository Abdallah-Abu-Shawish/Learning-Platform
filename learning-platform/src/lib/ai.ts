import { supabase } from "@/integrations/supabase/client";
import { buildGroundedAiSystemPrompt, type CurriculumPageUnderstanding } from "@/lib/curriculum";
import { INSUFFICIENT_CONTENT_MESSAGE } from "@/lib/points";

export type AiSchema = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type AiCallOptions = {
  system?: string;
  prompt: string;
  json?: boolean;
  schema?: AiSchema;
  model?: string;
  temperature?: number;
  images?: Array<{ dataUrl: string; mimeType?: string }>;
};

export type AiCallResult<T = unknown> = {
  text: string;
  json: T | null;
};

export type GroundedResourceOptions = {
  subjectName?: string;
  gradeName?: string;
  sourcePages?: string;
};

export async function callAi<T = unknown>(opts: AiCallOptions): Promise<AiCallResult<T>> {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  if (!token) throw new Error("يجب تسجيل الدخول لاستخدام الذكاء الاصطناعي.");

  const resp = await fetch("/api/ai", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(opts),
  });

  if (!resp.ok) {
    let msg = `AI request failed (${resp.status})`;
    try {
      const j = (await resp.json()) as { error?: string };
      if (j.error) msg = j.error;
    } catch {
      // Ignore malformed error payloads.
    }
    throw new Error(msg);
  }

  return (await resp.json()) as AiCallResult<T>;
}

export async function interpretCurriculumPage(options: {
  pageNumber: number;
  imageDataUrl?: string | null;
  rawText?: string;
  cleanedText?: string;
  subjectName?: string;
  gradeName?: string;
}): Promise<CurriculumPageUnderstanding> {
  const result = await callAi<CurriculumPageUnderstanding>({
    system:
      "أنت محلل مناهج رسمي عربي. لا تؤلف محتوى خارج الصفحة. استخرج المعنى التعليمي من صورة الصفحة والنص المرفق فقط، وأعد JSON منظمًا. إذا كانت الصورة أو النص غير كافيين فاجعل needs_review=true.",
    prompt: `حلل صفحة من كتاب منهجي رسمي.

المادة: ${options.subjectName || "غير محددة"}
الصف: ${options.gradeName || "غير محدد"}
رقم الصفحة: ${options.pageNumber}

النص الخام المستخرج آليًا، قد يكون مكسورًا ولا يجوز نسخه كما هو:
"""
${(options.rawText || "").slice(0, 7000)}
"""

النص المنظف المبدئي:
"""
${(options.cleanedText || "").slice(0, 7000)}
"""

المطلوب:
- حدد نوع الصفحة.
- استخرج عنوان الوحدة/الفصل إن ظهر.
- استخرج عنوان الدرس/الموضوع إن ظهر.
- اكتب شرحًا طلابيًا واضحًا وقصيرًا مبنيًا فقط على الصفحة.
- افصل الأمثلة والأنشطة والأسئلة والتمارين.
- صف المعنى البصري للصورة إذا كان مهمًا.
- لا تنقل رموز OCR المكسورة.
- لا تضف أمثلة أو معلومات غير موجودة في الصفحة.
- إن كان المحتوى غير واضح أو يحتاج تدقيقًا بشريًا اجعل needs_review=true.`,
    images: options.imageDataUrl ? [{ dataUrl: options.imageDataUrl }] : [],
    temperature: 0.2,
    schema: {
      name: "curriculum_page_understanding",
      description: "فهم منظم لصفحة كتاب منهجي رسمي",
      parameters: {
        type: "object",
        properties: {
          page_type: {
            type: "string",
            enum: [
              "cover",
              "introduction",
              "table_of_contents",
              "unit_intro",
              "lesson_start",
              "lesson_explanation",
              "examples",
              "exercises",
              "review",
              "assessment",
              "activity",
              "image_based_activity",
              "handwriting_practice",
              "irrelevant_admin_page",
              "unknown",
            ],
          },
          unit_title: { type: "string" },
          lesson_title: { type: "string" },
          student_explanation: { type: "string" },
          examples: { type: "array", items: { type: "string" } },
          activities: { type: "array", items: { type: "string" } },
          questions: { type: "array", items: { type: "string" } },
          exercises: { type: "array", items: { type: "string" } },
          visual_meaning: { type: "string" },
          student_instructions: { type: "array", items: { type: "string" } },
          teacher_notes: { type: "string" },
          needs_review: { type: "boolean" },
        },
        required: [
          "page_type",
          "unit_title",
          "lesson_title",
          "student_explanation",
          "examples",
          "activities",
          "questions",
          "exercises",
          "visual_meaning",
          "student_instructions",
          "teacher_notes",
          "needs_review",
        ],
        additionalProperties: false,
      },
    },
  });
  if (!result.json) throw new Error("تعذّر تحليل الصفحة بالذكاء الاصطناعي.");
  return result.json;
}

export function assertSufficientSourceContent(sourceText: string) {
  const compact = sourceText.replace(/\s+/g, " ").trim();
  if (compact.length < 80) {
    throw new Error(INSUFFICIENT_CONTENT_MESSAGE);
  }
}

export async function generateSummary(
  lessonText: string,
  length: "short" | "medium" | "detailed",
  options?: GroundedResourceOptions,
): Promise<{ summary: string; key_points: string[] }> {
  assertSufficientSourceContent(lessonText);
  const lengthGuide = {
    short: "3-4 جمل قصيرة",
    medium: "فقرتان واضحتان مع 4-6 نقاط رئيسية",
    detailed: "شرح مفصل في 4-6 فقرات مع 6-10 نقاط رئيسية",
  }[length];

  const result = await callAi<{ summary: string; key_points: string[] }>({
    system: buildGroundedAiSystemPrompt({
      subjectName: options?.subjectName,
      gradeName: options?.gradeName,
      resourceName: "ملخص درس",
    }),
    prompt: `لخّص المحتوى الرسمي التالي بأسلوب ${lengthGuide}. ${
      options?.sourcePages ? `مرجع الصفحات: ${options.sourcePages}.` : ""
    }\n\nالنص المعتمد:\n${lessonText}`,
    schema: {
      name: "lesson_summary",
      description: "ملخص للدرس مع نقاط رئيسية",
      parameters: {
        type: "object",
        properties: {
          summary: { type: "string" },
          key_points: { type: "array", items: { type: "string" } },
        },
        required: ["summary", "key_points"],
        additionalProperties: false,
      },
    },
  });
  if (!result.json) throw new Error("تعذّر توليد الملخص.");
  return result.json;
}

export async function generateFlashcards(
  lessonText: string,
  count = 8,
  options?: GroundedResourceOptions,
): Promise<Array<{ front: string; back: string; hint: string }>> {
  assertSufficientSourceContent(lessonText);
  const result = await callAi<{ cards: Array<{ front: string; back: string; hint: string }> }>({
    system: buildGroundedAiSystemPrompt({
      subjectName: options?.subjectName,
      gradeName: options?.gradeName,
      resourceName: "بطاقات تعليمية",
    }),
    prompt: `استخرج ${count} بطاقات مراجعة من المحتوى الرسمي التالي. اجعل السؤال والجواب قصيرين، واربط كل بطاقة بما ورد في المصدر فقط. ${
      options?.sourcePages ? `مرجع الصفحات: ${options.sourcePages}.` : ""
    }\n\nالنص المعتمد:\n${lessonText}`,
    schema: {
      name: "flashcards",
      description: "قائمة بطاقات مراجعة",
      parameters: {
        type: "object",
        properties: {
          cards: {
            type: "array",
            items: {
              type: "object",
              properties: {
                front: { type: "string" },
                back: { type: "string" },
                hint: { type: "string" },
              },
              required: ["front", "back", "hint"],
              additionalProperties: false,
            },
          },
        },
        required: ["cards"],
        additionalProperties: false,
      },
    },
  });
  if (!result.json) throw new Error("تعذّر توليد البطاقات.");
  return result.json.cards;
}

export type MindMapNode = { label: string; children?: MindMapNode[] };

export async function generateMindMap(
  lessonText: string,
  options?: GroundedResourceOptions,
): Promise<{ root: MindMapNode }> {
  assertSufficientSourceContent(lessonText);
  const result = await callAi<{ root: MindMapNode }>({
    system: buildGroundedAiSystemPrompt({
      subjectName: options?.subjectName,
      gradeName: options?.gradeName,
      resourceName: "خريطة ذهنية",
    }),
    prompt: `حوّل المحتوى الرسمي التالي إلى خريطة ذهنية. الجذر هو الموضوع الرئيسي، ثم 4-6 فروع رئيسية كحد أقصى. ${
      options?.sourcePages ? `مرجع الصفحات: ${options.sourcePages}.` : ""
    }\n\nالنص المعتمد:\n${lessonText}`,
    schema: {
      name: "mindmap",
      description: "خريطة ذهنية هرمية",
      parameters: {
        type: "object",
        properties: {
          root: {
            type: "object",
            properties: {
              label: { type: "string" },
              children: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    label: { type: "string" },
                    children: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          label: { type: "string" },
                        },
                        required: ["label"],
                      },
                    },
                  },
                  required: ["label"],
                },
              },
            },
            required: ["label", "children"],
          },
        },
        required: ["root"],
      },
    },
  });
  if (!result.json) throw new Error("تعذّر توليد الخريطة الذهنية.");
  return result.json;
}

export async function generateAudioScript(
  lessonText: string,
  options?: GroundedResourceOptions,
): Promise<string> {
  assertSufficientSourceContent(lessonText);
  const result = await callAi({
    system: buildGroundedAiSystemPrompt({
      subjectName: options?.subjectName,
      gradeName: options?.gradeName,
      resourceName: "نص شرح صوتي",
    }),
    prompt: `اكتب نص شرح صوتي طبيعي من المحتوى الرسمي التالي. اكتب كأنك تتحدث مباشرة مع طالب، ولا تستخدم Markdown أو رموزًا. ${
      options?.sourcePages ? `مرجع الصفحات: ${options.sourcePages}.` : ""
    }\n\nالنص المعتمد:\n${lessonText}`,
  });
  return sanitizeArabicForTTS(result.text);
}

export function sanitizeArabicForTTS(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/#{1,6}\s*/g, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/^\s*\d+[.)-]\s+/gm, "")
    .replace(/[*_~>|[\]{}]/g, " ")
    .replace(/[؛:]+/g, ". ")
    .replace(/\s+([،.؟!])/g, "$1")
    .replace(/([،.؟!]){2,}/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{2,}/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(". ")
    .replace(/\. {0,1}\./g, ".")
    .trim();
}

export async function generateQuizQuestions(
  lessonText: string,
  count = 5,
  options?: GroundedResourceOptions & {
    scope?: "lesson" | "lesson_part" | "unit" | "multi_unit" | "semester" | "final_review";
  },
): Promise<
  Array<{
    prompt: string;
    options: string[];
    correct_option: number;
    explanation: string;
    difficulty?: "easy" | "medium" | "hard";
    source_reference?: string;
  }>
> {
  assertSufficientSourceContent(lessonText);
  const scopeLabel = {
    lesson: "اختبار درس",
    lesson_part: "اختبار جزء من درس",
    unit: "اختبار وحدة/فصل",
    multi_unit: "تدريب متعدد الوحدات",
    semester: "اختبار فصل دراسي",
    final_review: "اختبار مراجعة نهائية",
  }[options?.scope ?? "lesson"];
  const result = await callAi<{
    questions: Array<{
      prompt: string;
      options: string[];
      correct_option: number;
      explanation: string;
      difficulty?: "easy" | "medium" | "hard";
      source_reference?: string;
    }>;
  }>({
    system: buildGroundedAiSystemPrompt({
      subjectName: options?.subjectName,
      gradeName: options?.gradeName,
      resourceName: scopeLabel,
    }),
    prompt: `اصنع ${count} أسئلة اختيار من متعدد للمستوى: ${scopeLabel}. لكل سؤال 4 خيارات، خيار صحيح واحد، تفسير قصير، صعوبة، ومرجع صفحة إن أمكن. ${
      options?.sourcePages ? `مرجع الصفحات: ${options.sourcePages}.` : ""
    }\n\nالنص المعتمد:\n${lessonText}`,
    schema: {
      name: "quiz",
      description: "أسئلة اختيار من متعدد",
      parameters: {
        type: "object",
        properties: {
          questions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                prompt: { type: "string" },
                options: { type: "array", items: { type: "string" }, minItems: 4, maxItems: 4 },
                correct_option: { type: "integer", minimum: 0, maximum: 3 },
                explanation: { type: "string" },
                difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
                source_reference: { type: "string" },
              },
              required: ["prompt", "options", "correct_option", "explanation"],
              additionalProperties: false,
            },
          },
        },
        required: ["questions"],
        additionalProperties: false,
      },
    },
  });
  if (!result.json) throw new Error("تعذّر توليد الأسئلة.");
  return result.json.questions;
}

export async function generateAssessment(
  sourceText: string,
  scope: "lesson" | "lesson_part" | "unit" | "multi_unit" | "semester" | "final_review",
  options?: GroundedResourceOptions & { count?: number },
) {
  return generateQuizQuestions(sourceText, options?.count ?? (scope === "lesson" ? 6 : 12), {
    ...options,
    scope,
  });
}

export async function generateCourseOutline(
  topic: string,
  level: string,
  lessonCount = 6,
): Promise<{
  course_title: string;
  course_description: string;
  lessons: Array<{
    title: string;
    summary: string;
    content_text: string;
    duration_minutes: number;
  }>;
}> {
  const result = await callAi<{
    course_title: string;
    course_description: string;
    lessons: Array<{
      title: string;
      summary: string;
      content_text: string;
      duration_minutes: number;
    }>;
  }>({
    system:
      "أنت مصمم مناهج تعليمية عربية. صمم دورات منظمة بدروس متسلسلة منطقيًا. كل درس يحتوي شرحًا مكتملًا مناسبًا للمستوى المحدد.",
    prompt: `صمم دورة عن: "${topic}" للمستوى: ${level}. اقترح ${lessonCount} دروس متدرجة. لكل درس اكتب الشرح كاملًا.`,
    schema: {
      name: "course_outline",
      description: "هيكل دورة كامل مع الدروس",
      parameters: {
        type: "object",
        properties: {
          course_title: { type: "string" },
          course_description: { type: "string" },
          lessons: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                summary: { type: "string" },
                content_text: { type: "string" },
                duration_minutes: { type: "integer", minimum: 5, maximum: 60 },
              },
              required: ["title", "summary", "content_text", "duration_minutes"],
              additionalProperties: false,
            },
          },
        },
        required: ["course_title", "course_description", "lessons"],
        additionalProperties: false,
      },
    },
  });
  if (!result.json) throw new Error("تعذّر توليد هيكل الدورة.");
  return result.json;
}

export async function chatWithContext(
  context: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  userMessage: string,
): Promise<string> {
  assertSufficientSourceContent(context);
  const conversation = history
    .slice(-8)
    .map((message) => `${message.role === "user" ? "الطالب" : "المساعد"}: ${message.content}`)
    .join("\n");

  const result = await callAi({
    system: `أنت مساعد دراسي ذكي يجيب فقط بناءً على السياق الرسمي المرفق. إذا لم يكن الجواب موجودًا في السياق، أعد هذه الرسالة فقط: ${INSUFFICIENT_CONTENT_MESSAGE}

السياق:
"""
${context.slice(0, 12000)}
"""`,
    prompt: `${conversation ? `المحادثة السابقة:\n${conversation}\n\n` : ""}الطالب: ${userMessage}`,
    temperature: 0.3,
  });
  return result.text;
}

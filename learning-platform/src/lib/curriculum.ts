export const INSUFFICIENT_APPROVED_CONTENT_MESSAGE =
  "لا يوجد محتوى كافٍ لتوليد نتيجة دقيقة. يرجى رفع مصدر تعليمي أو مراجعة المحتوى أولًا.";

export const SCANNED_PDF_MESSAGE =
  "يبدو أن هذا الملف عبارة عن صور ممسوحة ولا يحتوي على نص قابل للاستخراج. يمكنك إدخال النص يدويًا أو رفع نسخة نصية.";

export const EXTRACTION_FAILED_MESSAGE =
  "تعذّر استخراج النص من الملف. يمكنك إدخال النص يدويًا كبديل.";

export type UnitType = "unit" | "chapter" | "theme" | "module" | "section";
export type LessonType =
  | "lesson"
  | "topic"
  | "activity"
  | "reading"
  | "experiment"
  | "skill"
  | "exercise";

export type CurriculumImportStatus =
  | "uploaded"
  | "extracting"
  | "extracted"
  | "needs_review"
  | "approved"
  | "published"
  | "failed";

export type BookExtractionStatus =
  | "pending"
  | "extracted"
  | "manual_required"
  | "needs_manual_review"
  | "failed";

export type CurriculumPageType =
  | "unknown"
  | "cover"
  | "introduction"
  | "table_of_contents"
  | "unit_intro"
  | "lesson_start"
  | "lesson_explanation"
  | "examples"
  | "exercises"
  | "review"
  | "assessment"
  | "activity"
  | "image_based_activity"
  | "handwriting_practice"
  | "irrelevant_admin_page";

export type PageContentKind =
  | "explanation"
  | "example"
  | "activity"
  | "practice_question"
  | "review_question"
  | "assessment_question"
  | "visual_exercise"
  | "handwriting_tracing"
  | "oral_question"
  | "teacher_instruction";

export type CurriculumPageUnderstanding = {
  page_type: CurriculumPageType;
  unit_title: string;
  lesson_title: string;
  student_explanation: string;
  examples: string[];
  activities: string[];
  questions: string[];
  exercises: string[];
  visual_meaning: string;
  student_instructions: string[];
  teacher_notes: string;
  needs_review: boolean;
};

export type ArabicExtractionQuality = {
  confidence: number;
  needsManualReview: boolean;
  flags: string[];
  cleanedText: string;
};

export type StructuredLessonContent = {
  title: string;
  shortIntroduction: string;
  explanation: string;
  examples: string[];
  activities: string[];
  practiceQuestions: string[];
  reviewQuestions: string[];
  visualExamples: string[];
  keyPoints: string[];
  commonMistakes: string[];
  simpleRevision: string;
  sourcePages: string;
  needsReview: boolean;
  qualityFlags: string[];
};

export type SubjectProfileCode =
  | "mathematics"
  | "arabic"
  | "english"
  | "science"
  | "history_geography"
  | "religion"
  | "technology"
  | "vocational"
  | "general";

export type SubjectImportProfile = {
  code: SubjectProfileCode;
  unitType: UnitType;
  lessonType: LessonType;
  unitLabel: string;
  lessonLabel: string;
  partLabel: string;
  focus: string[];
  generationGuidance: string;
  youngerGradeGuidance: string;
};

export type ExtractedBookPage = {
  pageNumber: number;
  rawText: string;
  cleanedText: string;
  imageDataUrl: string | null;
  extractionStatus: BookExtractionStatus;
  extractionConfidence: number;
  pageType?: CurriculumPageType;
  qualityFlags?: string[];
  needsManualReview?: boolean;
  aiInterpretedContent?: CurriculumPageUnderstanding | null;
  studentFacingText?: string;
};

export type ExtractedBook = {
  title: string;
  sourceType: "pdf" | "docx" | "txt" | "md" | "image" | "manual" | "other";
  pages: ExtractedBookPage[];
  rawText: string;
  cleanedText: string;
  pageCount: number;
  extractionStatus: BookExtractionStatus;
  extractionError: string | null;
};

export type CurriculumLessonSuggestion = {
  id: string;
  title: string;
  lessonType: LessonType;
  pageStart: number;
  pageEnd: number;
  confidence: number;
};

export type CurriculumUnitSuggestion = {
  id: string;
  title: string;
  unitType: UnitType;
  pageStart: number;
  pageEnd: number;
  lessons: CurriculumLessonSuggestion[];
  confidence: number;
};

export type CurriculumReviewStructure = {
  profile: SubjectProfileCode;
  unitLabel: string;
  lessonLabel: string;
  units: CurriculumUnitSuggestion[];
};

export type LessonPartDraft = {
  title_ar: string;
  content_text: string;
  chunk_index: number;
  sort_order: number;
  word_count: number;
  page_start?: number | null;
  page_end?: number | null;
};

type SubjectProfileSeed = Omit<SubjectImportProfile, "youngerGradeGuidance"> & {
  keywords: string[];
};

const SUBJECT_PROFILES: SubjectProfileSeed[] = [
  {
    code: "mathematics",
    keywords: ["رياضيات", "رياضي", "math", "mathematics"],
    unitType: "unit",
    lessonType: "lesson",
    unitLabel: "الوحدة",
    lessonLabel: "الدرس",
    partLabel: "الجزء",
    focus: ["الأعداد", "الأمثلة", "التمارين", "المسائل", "العد البصري"],
    generationGuidance:
      "ركّز على خطوات الحل، الأمثلة المحلولة، التمارين، والأسئلة التي تقيس حل المشكلات. لا تضف قوانين أو أمثلة غير موجودة في المصدر.",
  },
  {
    code: "arabic",
    keywords: ["عربي", "العربية", "لغة عربية", "arabic"],
    unitType: "unit",
    lessonType: "reading",
    unitLabel: "الوحدة",
    lessonLabel: "النص/الدرس",
    partLabel: "المقطع",
    focus: ["النصوص", "المفردات", "الفهم", "القواعد", "الإملاء"],
    generationGuidance:
      "استخرج الفكرة العامة، المفردات، أسئلة الفهم، القواعد، والإملاء من النص الرسمي فقط. لا تُنشئ نصوص قراءة بديلة غير موجودة.",
  },
  {
    code: "english",
    keywords: ["إنجليزي", "انجليزي", "english", "لغة إنجليزية", "اللغة الإنجليزية"],
    unitType: "unit",
    lessonType: "activity",
    unitLabel: "Unit",
    lessonLabel: "النشاط/الدرس",
    partLabel: "Activity",
    focus: ["vocabulary", "dialogue", "grammar", "reading", "listening"],
    generationGuidance:
      "حافظ على المصطلحات الإنجليزية كما وردت، وقدّم بطاقات ثنائية اللغة وأسئلة مفردات وقواعد من النص الرسمي فقط.",
  },
  {
    code: "science",
    keywords: ["علوم", "فيزياء", "كيمياء", "أحياء", "biology", "physics", "chemistry", "science"],
    unitType: "unit",
    lessonType: "experiment",
    unitLabel: "الوحدة",
    lessonLabel: "المفهوم/التجربة",
    partLabel: "الجزء",
    focus: ["المفاهيم", "الرسوم", "التجارب", "الملاحظات", "الأسئلة"],
    generationGuidance:
      "اربط المفاهيم بالتجارب والرسوم والملاحظات المذكورة فقط. اكتب ملخصات تجارب وخرائط مفاهيم دون استنتاجات خارج المصدر.",
  },
  {
    code: "history_geography",
    keywords: ["تاريخ", "جغرافيا", "وطنية", "اجتماعيات", "history", "geography"],
    unitType: "chapter",
    lessonType: "topic",
    unitLabel: "الفصل/الوحدة",
    lessonLabel: "الموضوع",
    partLabel: "المحور",
    focus: ["الأحداث", "التواريخ", "الأماكن", "الخرائط", "الأسباب والنتائج"],
    generationGuidance:
      "استخرج الأحداث، التواريخ، الأماكن، الأسباب والنتائج كما وردت. استخدم الجداول الزمنية والمقارنات دون إضافة وقائع خارج المصدر.",
  },
  {
    code: "religion",
    keywords: ["دين", "إسلام", "إسلامية", "مسيحية", "تربية دينية", "قرآن", "حديث", "religion"],
    unitType: "section",
    lessonType: "topic",
    unitLabel: "المحور/الوحدة",
    lessonLabel: "الدرس/الموضوع",
    partLabel: "النص",
    focus: ["الآيات", "الأحاديث", "النصوص", "القيم", "المفاهيم"],
    generationGuidance:
      "حافظ على النصوص الدينية حرفيًا عند الاقتباس، واشرح باحترام وباختصار. لا تُنشئ آيات أو أحاديث أو نصوصًا دينية من عندك.",
  },
  {
    code: "technology",
    keywords: ["تكنولوجيا", "تقنية", "حاسوب", "برمجة", "technology", "computer"],
    unitType: "module",
    lessonType: "skill",
    unitLabel: "الوحدة/المجال",
    lessonLabel: "المهارة/النشاط",
    partLabel: "الخطوة",
    focus: ["الخطوات", "الأدوات", "الإجراءات", "الرسوم", "المهام العملية"],
    generationGuidance:
      "حوّل الإجراءات إلى خطوات عملية واضحة، مع ذكر الأدوات والمهام كما وردت في المصدر فقط.",
  },
  {
    code: "vocational",
    keywords: ["مهني", "صناعي", "تجاري", "زراعي", "فندقي", "vocational", "industrial", "commercial"],
    unitType: "module",
    lessonType: "skill",
    unitLabel: "الوحدة/المجال",
    lessonLabel: "المهارة/المهمة",
    partLabel: "الخطوة",
    focus: ["المهارات", "الأدوات", "السلامة", "الإجراءات", "التطبيق العملي"],
    generationGuidance:
      "ركّز على السلامة، الأدوات، خطوات التنفيذ، والتطبيق العملي كما وردت في المصدر الرسمي فقط.",
  },
];

const GENERAL_PROFILE: SubjectImportProfile = {
  code: "general",
  unitType: "unit",
  lessonType: "lesson",
  unitLabel: "الوحدة/الفصل",
  lessonLabel: "الدرس/الموضوع",
  partLabel: "الجزء",
  focus: ["العناوين", "الأهداف", "التعريفات", "الأنشطة", "الأسئلة"],
  generationGuidance:
    "اعتمد على النص الرسمي فقط، واستخرج العناوين والأهداف والتعريفات والأنشطة والأسئلة دون إضافة معلومات من خارج المصدر.",
  youngerGradeGuidance:
    "للصفوف الصغيرة، اجعل المخرجات قصيرة وبصرية قدر الإمكان، ولا تستخدم شرحًا طويلًا أو مجردًا.",
};

const ARABIC_ORDINALS = [
  "الأول",
  "الثاني",
  "الثالث",
  "الرابع",
  "الخامس",
  "السادس",
  "السابع",
  "الثامن",
  "التاسع",
  "العاشر",
  "الحادي عشر",
  "الثاني عشر",
];

export const IMPORT_STATUS_LABELS: Record<CurriculumImportStatus, string> = {
  uploaded: "مرفوع",
  extracting: "قيد الاستخراج",
  extracted: "تم الاستخراج",
  needs_review: "بحاجة إلى مراجعة",
  approved: "معتمد",
  published: "منشور",
  failed: "فشل",
};

export function inferSourceType(
  file: File | null,
): "pdf" | "docx" | "txt" | "md" | "image" | "manual" | "other" {
  if (!file) return "manual";
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".txt")) return "txt";
  if (name.endsWith(".md")) return "md";
  if (file.type.startsWith("image/")) return "image";
  return "other";
}

export function safeStorageName(fileName: string) {
  return (
    fileName
      .normalize("NFKD")
      .replace(/[^\w.\-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 120) || "curriculum-source"
  );
}

export function normalizeArabicText(text: string) {
  return text
    .normalize("NFKC")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ًٌٍَُِّْـ]/g, "")
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/\s+/g, " ")
    .trim();
}

export function fixBrokenArabicGlyphs(text: string) {
  return text
    .normalize("NFKC")
    .replace(/[\uFE70-\uFEFF]/g, (char) => char.normalize("NFKC"))
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\u0640{2,}/g, "")
    .replace(/\u0640/g, "");
}

export function removeReplacementCharacters(text: string) {
  return text.replace(/\uFFFD+/g, " ").replace(/�+/g, " ");
}

export function normalizeAlefHamza(text: string) {
  return text.replace(/[إأآٱ]/g, "ا");
}

export function normalizeTashkeel(text: string) {
  return text
    .replace(/[ۖۗۘۙۚۛۜ۝۞ۣ۟۠ۡۢۤۥۦۧۨ۩۪ۭ۫۬]/g, "")
    .replace(/([ًٌٍَُِّْ])\1+/g, "$1");
}

export function removeExcessiveTashkeelIfNeeded(text: string) {
  const marks = (text.match(/[ًٌٍَُِّْ]/g) ?? []).length;
  const arabicLetters = (text.match(/[\u0621-\u064A]/g) ?? []).length;
  if (arabicLetters > 0 && marks / arabicLetters > 0.45) {
    return text.replace(/[ًٌٍَُِّْ]/g, "");
  }
  return text;
}

export function fixArabicSpacing(text: string) {
  return text
    .replace(/\s+([،؛؟.!:])/g, "$1")
    .replace(/([،؛؟.!:])(?=[^\s\n])/g, "$1 ")
    .replace(/([\u0621-\u064A])\s+([ًٌٍَُِّْ])/g, "$1$2")
    .replace(/([\(«])\s+/g, "$1")
    .replace(/\s+([\)»])/g, "$1")
    .replace(/[ \t]{2,}/g, " ");
}

export function removeDecorativeSymbols(text: string) {
  return text
    .replace(/[■□◆◇●○▲△▼▽★☆※¤©®™]{2,}/g, " ")
    .replace(/(?:[=*\-–—~•·]\s*){4,}/g, " ")
    .replace(/[|]{2,}/g, " ")
    .replace(/[_]{3,}/g, " ")
    .replace(/[.]{5,}/g, " ");
}

export function removeWritingPracticeLines(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^[\s._\-–—…]{6,}$/.test(line.trim()))
    .filter((line) => !/^(?:\.\s*){4,}$/.test(line.trim()))
    .join("\n");
}

export function removeRepeatedLines(text: string, maxRepeats = 2) {
  const seen = new Map<string, number>();
  const result: string[] = [];
  for (const line of text.split("\n")) {
    const key = normalizeArabicText(line);
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (key.length < 6 || count < maxRepeats) result.push(line);
  }
  return result.join("\n");
}

export function cleanExtractedPdfText(text: string) {
  const prepared = fixArabicSpacing(
    removeDecorativeSymbols(
      removeWritingPracticeLines(
        removePageNumbers(
          removeExcessiveTashkeelIfNeeded(
            normalizeTashkeel(normalizeAlefHamza(removeReplacementCharacters(fixBrokenArabicGlyphs(text)))),
          ).replace(/\r\n/g, "\n"),
        ),
      ),
    ),
  );

  return removeRepeatedLines(prepared)
    .split("\n")
    .map((line) => cleanLine(line))
    .filter((line) => isMeaningfulLine(line) && !isPublisherNoise(line))
    .join("\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function cleanExtractedBookText(text: string) {
  return cleanExtractedPdfText(text);
}

export function removeRepeatedHeadersFooters(pagesOrText: string[] | string) {
  if (typeof pagesOrText === "string") {
    return pagesOrText
      .split("\n")
      .filter((line, index, lines) => {
        const clean = normalizeArabicText(line);
        if (clean.length < 4) return true;
        const count = lines.filter((candidate) => normalizeArabicText(candidate) === clean).length;
        return count < 4 || index > 2;
      })
      .join("\n");
  }

  const firstLastLines = new Map<string, number>();
  for (const page of pagesOrText) {
    const lines = page
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    for (const line of [...lines.slice(0, 2), ...lines.slice(-2)]) {
      const key = normalizeArabicText(line);
      if (key.length >= 4) firstLastLines.set(key, (firstLastLines.get(key) ?? 0) + 1);
    }
  }

  const repeated = new Set(
    [...firstLastLines.entries()]
      .filter(([, count]) => count >= Math.max(3, Math.ceil(pagesOrText.length * 0.3)))
      .map(([line]) => line),
  );

  return pagesOrText.map((page) =>
    page
      .split("\n")
      .filter((line) => !repeated.has(normalizeArabicText(line)))
      .join("\n")
      .trim(),
  );
}

export function removePageNumbers(text: string) {
  return text
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      return !/^[-–—]?\s*(?:\d{1,3}|[٠-٩]{1,3})\s*[-–—]?$/.test(trimmed);
    })
    .join("\n");
}

export function detectTableOfContents(text: string) {
  const normalized = normalizeArabicText(text);
  const signals = ["الفهرس", "المحتويات", "قائمه المحتويات", "contents", "table of contents"];
  return signals.some((signal) => normalized.includes(normalizeArabicText(signal)));
}

export function detectUnitOrChapterTitles(text: string, subjectName = "") {
  const profile = getSubjectImportProfile(subjectName);
  const unitWords = ["الوحدة", "الفصل", "المحور", "المجال", "القسم", "module", "unit", "chapter"];
  return detectTitles(text, unitWords, profile.unitType);
}

export function detectLessonTitles(text: string, subjectName = "") {
  const profile = getSubjectImportProfile(subjectName);
  const lessonWords = [
    "الدرس",
    "الموضوع",
    "النشاط",
    "قراءة",
    "تجربة",
    "تمرين",
    "مهارة",
    "lesson",
    "topic",
    "activity",
  ];
  return detectTitles(text, lessonWords, profile.lessonType);
}

export function detectExerciseBlocks(text: string) {
  return detectBlocks(text, [
    "تدريبات",
    "تمارين",
    "أسئلة",
    "اختبر نفسك",
    "أحل",
    "أجيب",
    "exercises",
    "questions",
  ]);
}

export function detectActivityBlocks(text: string) {
  return detectBlocks(text, [
    "نشاط",
    "ألاحظ",
    "أجرب",
    "تجربة",
    "مهمة",
    "activity",
    "experiment",
    "task",
  ]);
}

export function getSubjectImportProfile(subjectName: string, gradeNameOrCode = ""): SubjectImportProfile {
  const normalizedSubject = normalizeArabicText(subjectName).toLowerCase();
  const seed =
    SUBJECT_PROFILES.find((profile) =>
      profile.keywords.some((keyword) =>
        normalizedSubject.includes(normalizeArabicText(keyword).toLowerCase()),
      ),
    ) ?? GENERAL_PROFILE;

  const gradeNumber = extractGradeNumber(gradeNameOrCode);
  const youngerGradeGuidance =
    gradeNumber > 0 && gradeNumber <= 4
      ? "للصفوف 1-4: استخدم صور الصفحات والأنشطة البصرية، واجعل الشرح قصيرًا وطفوليًا دون نصوص طويلة."
      : "للصفوف 5-11: يمكن توليد شروح أعمق وملخصات واختبارات وخرائط مفاهيم مع الحفاظ على الارتباط بالمصدر.";

  if ("keywords" in seed) {
    const { keywords: _keywords, ...profile } = seed;
    return { ...profile, youngerGradeGuidance };
  }

  return { ...seed, youngerGradeGuidance };
}

export function getArabicHierarchyLabels(subjectName: string, gradeNameOrCode = "") {
  const profile = getSubjectImportProfile(subjectName, gradeNameOrCode);
  return {
    unit: profile.unitLabel,
    lesson: profile.lessonLabel,
    part: profile.partLabel,
    unitType: profile.unitType,
    lessonType: profile.lessonType,
  };
}

export function buildGroundedAiSystemPrompt(args: {
  subjectName?: string;
  gradeName?: string;
  resourceName: string;
}) {
  const profile = getSubjectImportProfile(args.subjectName ?? "", args.gradeName ?? "");
  return [
    "أنت معلم عربي خبير يعمل داخل منصة تعلم رسمية.",
    "قاعدة صارمة: استخدم المحتوى الرسمي المعتمد فقط ولا تخترع أي معلومة أو سؤال أو مثال من خارج النص.",
    "إذا كان المحتوى غير كافٍ، أعد هذه الرسالة فقط: " + INSUFFICIENT_APPROVED_CONTENT_MESSAGE,
    `المورد المطلوب: ${args.resourceName}.`,
    `إرشاد المادة: ${profile.generationGuidance}`,
    profile.youngerGradeGuidance,
  ].join("\n");
}

export function suggestCurriculumStructure(
  pages: Array<Pick<ExtractedBookPage, "pageNumber" | "cleanedText">>,
  subjectName: string,
  gradeNameOrCode = "",
): CurriculumReviewStructure {
  const profile = getSubjectImportProfile(subjectName, gradeNameOrCode);
  const cleanPages = pages
    .filter((page) => page.cleanedText.trim())
    .map((page) => ({ ...page, cleanedText: page.cleanedText.trim() }));

  const pageCount = pages.length || 1;
  const unitCandidates = titleCandidates(cleanPages, "unit", subjectName);
  const lessonCandidates = titleCandidates(cleanPages, "lesson", subjectName);
  const fallbackUnitSize = pageCount <= 12 ? pageCount : profile.code === "english" ? 6 : 8;

  const units: CurriculumUnitSuggestion[] =
    unitCandidates.length > 0
      ? unitCandidates.map((candidate, index) => {
          const next = unitCandidates[index + 1];
          return {
            id: `unit-${index + 1}`,
            title: candidate.title,
            unitType: profile.unitType,
            pageStart: candidate.pageNumber,
            pageEnd: (next?.pageNumber ?? pageCount + 1) - 1,
            lessons: [],
            confidence: candidate.confidence,
          };
        })
      : Array.from({ length: Math.max(1, Math.ceil(pageCount / fallbackUnitSize)) }, (_, index) => {
          const pageStart = index * fallbackUnitSize + 1;
          return {
            id: `unit-${index + 1}`,
            title: `${profile.unitLabel} ${ARABIC_ORDINALS[index] ?? index + 1}`,
            unitType: profile.unitType,
            pageStart,
            pageEnd: Math.min(pageStart + fallbackUnitSize - 1, pageCount),
            lessons: [],
            confidence: 0.45,
          };
        });

  for (const unit of units) {
    const lessonMatches = lessonCandidates.filter(
      (candidate) => candidate.pageNumber >= unit.pageStart && candidate.pageNumber <= unit.pageEnd,
    );
    const lessons =
      lessonMatches.length > 0
        ? lessonMatches.map((candidate, index) => {
            const next = lessonMatches[index + 1];
            return {
              id: `${unit.id}-lesson-${index + 1}`,
              title: candidate.title,
              lessonType: profile.lessonType,
              pageStart: candidate.pageNumber,
              pageEnd: Math.min((next?.pageNumber ?? unit.pageEnd + 1) - 1, unit.pageEnd),
              confidence: candidate.confidence,
            };
          })
        : fallbackLessons(unit, profile);
    unit.lessons = lessons;
  }

  return {
    profile: profile.code,
    unitLabel: profile.unitLabel,
    lessonLabel: profile.lessonLabel,
    units,
  };
}

export function splitLessonContent(
  text: string,
  baseTitle = "جزء",
  pageStart?: number | null,
  pageEnd?: number | null,
): LessonPartDraft[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  const maxChars = 4200;

  for (const paragraph of paragraphs) {
    if (!current) {
      current = paragraph;
      continue;
    }
    if (`${current}\n\n${paragraph}`.length > maxChars) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = `${current}\n\n${paragraph}`;
    }
  }

  if (current) chunks.push(current);

  return chunks.map((chunk, index) => {
    const wordCount = chunk.split(/\s+/).filter(Boolean).length;
    return {
      title_ar: chunks.length === 1 ? baseTitle : `${baseTitle} ${index + 1}`,
      content_text: chunk,
      chunk_index: index,
      sort_order: index,
      word_count: wordCount,
      page_start: pageStart ?? null,
      page_end: pageEnd ?? pageStart ?? null,
    };
  });
}

export function buildLessonTextFromPages(
  pages: Array<
    Pick<ExtractedBookPage, "pageNumber" | "cleanedText"> &
      Partial<
        Pick<
          ExtractedBookPage,
          "studentFacingText" | "extractionStatus" | "needsManualReview" | "aiInterpretedContent"
        >
      >
  >,
  pageStart: number,
  pageEnd: number,
  manualText = "",
) {
  const pageText = pages
    .filter((page) => page.pageNumber >= pageStart && page.pageNumber <= pageEnd)
    .map((page) => {
      const interpreted = page.aiInterpretedContent?.student_explanation?.trim();
      const reviewed = page.studentFacingText?.trim();
      const cleaned =
        page.needsManualReview || page.extractionStatus === "needs_manual_review"
          ? ""
          : page.cleanedText;
      return `صفحة ${page.pageNumber}\n${reviewed || interpreted || cleaned}`;
    })
    .filter((text) => text.trim().length > 8)
    .join("\n\n");
  return [pageText, manualText.trim()].filter(Boolean).join("\n\n").trim();
}

export function hasSufficientApprovedContent(text: string) {
  return text.replace(/\s+/g, " ").trim().length >= 80;
}

export function assessArabicExtractionQuality(
  rawText: string,
  cleanedText = cleanExtractedPdfText(rawText),
  hasPageImage = false,
): ArabicExtractionQuality {
  const rawLength = rawText.trim().length;
  const cleanedLength = cleanedText.trim().length;
  const replacementCount = (rawText.match(/\uFFFD|�/g) ?? []).length;
  const arabicLetters = (cleanedText.match(/[\u0621-\u064A]/g) ?? []).length;
  const latinLetters = (cleanedText.match(/[A-Za-z]/g) ?? []).length;
  const digits = (cleanedText.match(/\d|[٠-٩]/g) ?? []).length;
  const symbols = (cleanedText.match(/[^\s\p{L}\p{N}،؛؟.!:()[\]{}«»"'-]/gu) ?? []).length;
  const meaningfulChars = arabicLetters + latinLetters + digits;
  const symbolRatio = cleanedLength > 0 ? symbols / cleanedLength : 1;
  const arabicRatio = meaningfulChars > 0 ? arabicLetters / meaningfulChars : 0;
  const lines = cleanedText.split("\n").map((line) => line.trim()).filter(Boolean);
  const isolatedLines = lines.filter((line) => /^[\u0621-\u064A]$/.test(line)).length;
  const duplicateRatio =
    lines.length > 0 ? 1 - new Set(lines.map((line) => normalizeArabicText(line))).size / lines.length : 0;

  const flags: string[] = [];
  if (replacementCount > 0) flags.push("replacement_characters");
  if (cleanedLength < 35) flags.push("too_short");
  if (rawLength > 80 && cleanedLength / rawLength < 0.28) flags.push("mostly_removed_as_noise");
  if (meaningfulChars > 20 && arabicRatio < 0.35) flags.push("low_arabic_ratio");
  if (symbolRatio > 0.16) flags.push("many_random_symbols");
  if (isolatedLines >= 3) flags.push("fragmented_isolated_letters");
  if (duplicateRatio > 0.35) flags.push("duplicated_lines");

  let confidence = 0.92;
  confidence -= Math.min(0.28, replacementCount * 0.04);
  if (cleanedLength < 35) confidence -= 0.38;
  else if (cleanedLength < 90) confidence -= 0.16;
  if (arabicRatio < 0.35 && meaningfulChars > 20) confidence -= 0.22;
  if (symbolRatio > 0.16) confidence -= 0.2;
  if (duplicateRatio > 0.35) confidence -= 0.12;
  if (hasPageImage) confidence = Math.max(confidence, cleanedLength >= 35 ? 0.42 : 0.24);

  confidence = Math.max(0.05, Math.min(0.98, Number(confidence.toFixed(2))));
  const severeFlags = flags.filter((flag) =>
    ["replacement_characters", "too_short", "many_random_symbols", "fragmented_isolated_letters"].includes(flag),
  );

  return {
    confidence,
    needsManualReview: severeFlags.length > 0 || confidence < 0.5,
    flags,
    cleanedText,
  };
}

export function classifyCurriculumPage(
  cleanedText: string,
  subjectName = "",
  understanding?: CurriculumPageUnderstanding | null,
): CurriculumPageType {
  if (understanding?.page_type) return understanding.page_type;
  const normalized = normalizeArabicText(cleanedText).toLowerCase();
  if (!normalized) return "unknown";
  if (detectTableOfContents(cleanedText)) return "table_of_contents";
  if (/(غلاف|اسم الطالب|الصف|المدرسه|الفصل الدراسي)/.test(normalized) && normalized.length < 240) {
    return "cover";
  }
  if (/(مقدمه|عزيزي الطالب|اهلنا الاعزاء)/.test(normalized)) return "introduction";
  if (/(حقوق الطبع|المؤلفون|لجنه التاليف|الناشر|isbn)/i.test(normalized)) {
    return "irrelevant_admin_page";
  }
  if (/(الوحده|الفصل|المحور|المجال)/.test(normalized.slice(0, 160))) return "unit_intro";
  if (detectLessonTitles(cleanedText, subjectName).length > 0) return "lesson_start";
  if (/(نشاط|العب|لون|صل|اختر|ارسم|لاحظ)/.test(normalized)) return "activity";
  if (/(تدريبات|تمارين|اسئله|اختبر نفسك|اكتب|اكمل)/.test(normalized)) return "exercises";
  if (/(مراجعه|اختبار|تقويم|امتحان)/.test(normalized)) return "assessment";
  if (/(مثال|امثله)/.test(normalized)) return "examples";
  return "lesson_explanation";
}

export function buildStructuredLessonContent(args: {
  title: string;
  subjectName: string;
  gradeName?: string;
  pageStart: number;
  pageEnd: number;
  pages: ExtractedBookPage[];
  manualText?: string;
  teacherNotes?: string;
}): StructuredLessonContent {
  const lessonPages = args.pages.filter(
    (page) => page.pageNumber >= args.pageStart && page.pageNumber <= args.pageEnd,
  );
  const qualityFlags = [...new Set(lessonPages.flatMap((page) => page.qualityFlags ?? []))];
  const needsReview = lessonPages.some(
    (page) => page.needsManualReview || page.extractionStatus === "needs_manual_review",
  );
  const pageSource = lessonPages
    .map((page) => page.aiInterpretedContent)
    .filter(Boolean) as CurriculumPageUnderstanding[];
  const textSource = [
    ...lessonPages.map((page) => page.studentFacingText?.trim()).filter(Boolean),
    ...lessonPages
      .filter((page) => !page.needsManualReview && page.extractionStatus !== "needs_manual_review")
      .map((page) => page.cleanedText.trim())
      .filter(Boolean),
    args.manualText?.trim() ?? "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const classified = classifyLessonBlocks(textSource);
  const examples = uniqueNonEmpty([
    ...pageSource.flatMap((page) => page.examples ?? []),
    ...classified.examples,
  ]).slice(0, 10);
  const activities = uniqueNonEmpty([
    ...pageSource.flatMap((page) => page.activities ?? []),
    ...pageSource.flatMap((page) => page.student_instructions ?? []),
    ...classified.activities,
  ]).slice(0, 12);
  const questions = uniqueNonEmpty([
    ...pageSource.flatMap((page) => page.questions ?? []),
    ...pageSource.flatMap((page) => page.exercises ?? []),
    ...classified.questions,
  ]).slice(0, 14);
  const visualExamples = uniqueNonEmpty(
    pageSource.map((page) => page.visual_meaning).filter(Boolean),
  ).slice(0, 6);
  const explanationFromAi = pageSource
    .map((page) => page.student_explanation)
    .filter(Boolean)
    .join("\n");
  const explanation = cleanStudentFacingText(
    [explanationFromAi, classified.explanation.join("\n"), args.manualText ?? ""]
      .filter(Boolean)
      .join("\n\n"),
    args.gradeName,
  );
  const intro = firstMeaningfulSentence(explanation || textSource) || "درس من الكتاب الرسمي المعتمد.";
  const keyPoints = buildKeyPoints(explanation || textSource, examples, questions);
  const simpleRevision = buildSimpleRevision(keyPoints, questions);

  return {
    title: args.title,
    shortIntroduction: intro,
    explanation:
      explanation ||
      (lessonPages.some((page) => page.imageDataUrl)
        ? "هذا الدرس يعتمد على صور صفحات الكتاب الرسمي. راجع الصور والأنشطة المرفقة."
        : "هذا الدرس يحتاج مراجعة قبل النشر بسبب ضعف جودة الاستخراج."),
    examples,
    activities,
    practiceQuestions: questions.filter((question) => !/مراجعه|تقويم|اختبار/.test(normalizeArabicText(question))),
    reviewQuestions: questions.filter((question) => /مراجعه|تقويم|اختبار/.test(normalizeArabicText(question))),
    visualExamples,
    keyPoints,
    commonMistakes: [],
    simpleRevision,
    sourcePages: `صفحات ${args.pageStart}-${args.pageEnd}`,
    needsReview,
    qualityFlags,
  };
}

export function flattenStructuredLessonContent(content: StructuredLessonContent) {
  const sections = [
    `مقدمة قصيرة\n${content.shortIntroduction}`,
    `الشرح\n${content.explanation}`,
    listSection("أمثلة", content.examples),
    listSection("أنشطة", content.activities),
    listSection("أسئلة تدريبية", content.practiceQuestions),
    listSection("نقاط مهمة", content.keyPoints),
    content.simpleRevision ? `مراجعة سريعة\n${content.simpleRevision}` : "",
    `مرجع المصدر\n${content.sourcePages}`,
  ].filter(Boolean);
  return sections.join("\n\n").trim();
}

function classifyLessonBlocks(text: string) {
  const explanation: string[] = [];
  const examples: string[] = [];
  const activities: string[] = [];
  const questions: string[] = [];

  for (const line of cleanExtractedPdfText(text)
    .split("\n")
    .map((item) => item.trim())
    .filter((item) => item.length > 1 && !isPublisherNoise(item))) {
    const normalized = normalizeArabicText(line).toLowerCase();
    const withoutLabel = line.replace(
      /^(مثال|أمثلة|امثلة|مثال محلول|نشاط|تدريب|تمرين|السؤال|سؤال|أجب|اجب|أكمل|اكمل|اختر|صل|لون|ارسم|لاحظ)\s*[:：\-–—]?\s*/i,
      "",
    );

    if (/^(مثال|امثله|مثال محلول|حل مثال)/.test(normalized)) {
      examples.push(withoutLabel || line);
    } else if (
      /^(نشاط|تدريب|تمرين|جرب|لاحظ|العب|لون|صل|ارسم|اختر|طبق|نفذ)/.test(normalized)
    ) {
      activities.push(withoutLabel || line);
    } else if (
      /[؟?]\s*$/.test(line) ||
      /^(ما|ماذا|من|متى|اين|أين|لماذا|كيف|علل|فسر|اذكر|اكتب|اكمل|أكمل|اختر|ضع|قارن|بين|استنتج|احسب|حل)/.test(
        normalized,
      )
    ) {
      questions.push(line);
    } else {
      explanation.push(line);
    }
  }

  return { explanation, examples, activities, questions };
}

function uniqueNonEmpty(items: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const clean = cleanStudentFacingText(item ?? "");
    if (!clean) continue;
    const key = normalizeArabicText(clean).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

function cleanStudentFacingText(text: string, gradeName = "") {
  const cleaned = cleanExtractedPdfText(text)
    .replace(/\b(?:copyright|all rights reserved|isbn)\b/gi, " ")
    .replace(/(?:[\u0621-\u064A]\s+){8,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!cleaned) return "";

  const gradeNumber = extractGradeNumber(gradeName);
  if (gradeNumber > 0 && gradeNumber <= 4 && cleaned.length > 1800) {
    return `${cleaned.slice(0, 1800).trim()}...`;
  }
  return cleaned;
}

function firstMeaningfulSentence(text: string) {
  const cleaned = cleanStudentFacingText(text);
  const sentence = cleaned
    .split(/(?<=[.!؟])\s+|\n+/u)
    .map((item) => item.trim())
    .find((item) => item.length >= 18 && !isPublisherNoise(item));
  return sentence ?? "";
}

function buildKeyPoints(text: string, examples: string[], questions: string[]) {
  const lines = cleanStudentFacingText(text)
    .split("\n")
    .map((item) => item.trim())
    .filter((item) => item.length >= 18 && item.length <= 180);
  return uniqueNonEmpty([
    ...lines.slice(0, 6),
    ...examples.slice(0, 2),
    ...questions.slice(0, 2),
  ]).slice(0, 8);
}

function buildSimpleRevision(keyPoints: string[], questions: string[]) {
  const parts = [
    keyPoints.length ? `راجع النقاط الأساسية: ${keyPoints.slice(0, 4).join("، ")}.` : "",
    questions.length ? `تدرب على سؤال مثل: ${questions[0]}` : "",
  ].filter(Boolean);
  return parts.join("\n").trim();
}

function listSection(title: string, items: string[]) {
  const cleanItems = uniqueNonEmpty(items);
  if (cleanItems.length === 0) return "";
  return `${title}\n${cleanItems.map((item) => `- ${item}`).join("\n")}`;
}

export function isScannedPdfError(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return msg.includes("صور ممسوحة") || msg.includes("لا يحتوي على نص قابل للاستخراج");
}

function cleanLine(line: string) {
  return line
    .replace(/[|]{2,}/g, " ")
    .replace(/[_]{3,}/g, " ")
    .replace(/[.]{5,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isMeaningfulLine(line: string) {
  if (!line) return false;
  const compact = line.replace(/\s+/g, "");
  if (compact.length <= 1) return false;
  if (/^[^\p{L}\p{N}]+$/u.test(compact)) return false;
  if (/^(?:[اأإآب-ي]\s*){1,2}$/.test(line)) return false;
  return true;
}

function isPublisherNoise(line: string) {
  const normalized = normalizeArabicText(line).toLowerCase();
  const noisySignals = [
    "وزاره التربيه",
    "المؤلفون",
    "لجنه",
    "الطبعه",
    "حقوق الطبع",
    "جميع الحقوق",
    "الناشر",
    "isbn",
    "deposit",
  ];
  return noisySignals.some((signal) => normalized.includes(normalizeArabicText(signal)));
}

function removeBlankWritingLines(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^[\s._\-–—]{6,}$/.test(line.trim()))
    .join("\n");
}

function removeRepeatedDecorativeLines(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^(?:[=*\-–—~•·]\s*){4,}$/.test(line.trim()))
    .join("\n");
}

function dedupeLines(text: string) {
  const seen = new Map<string, number>();
  const result: string[] = [];
  for (const line of text.split("\n")) {
    const key = normalizeArabicText(line);
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (key.length < 6 || count < 2) result.push(line);
  }
  return result.join("\n");
}

function detectTitles(text: string, words: string[], defaultType: UnitType | LessonType) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => {
      const normalized = normalizeArabicText(line).toLowerCase();
      return words.some((word) => normalized.startsWith(normalizeArabicText(word).toLowerCase()));
    })
    .map((title, index) => ({ id: `${defaultType}-${index + 1}`, title, confidence: 0.78 }));
}

function detectBlocks(text: string, labels: string[]) {
  const lines = text.split("\n");
  const blocks: Array<{ title: string; text: string; startLine: number; endLine: number }> = [];
  let active: { title: string; startLine: number; lines: string[] } | null = null;

  for (const [index, line] of lines.entries()) {
    const normalized = normalizeArabicText(line).toLowerCase();
    const isLabel = labels.some((label) =>
      normalized.startsWith(normalizeArabicText(label).toLowerCase()),
    );
    if (isLabel) {
      if (active) {
        blocks.push({
          title: active.title,
          text: active.lines.join("\n").trim(),
          startLine: active.startLine,
          endLine: index,
        });
      }
      active = { title: line.trim(), startLine: index + 1, lines: [line] };
    } else if (active) {
      active.lines.push(line);
    }
  }

  if (active) {
    blocks.push({
      title: active.title,
      text: active.lines.join("\n").trim(),
      startLine: active.startLine,
      endLine: lines.length,
    });
  }

  return blocks;
}

function titleCandidates(
  pages: Array<Pick<ExtractedBookPage, "pageNumber" | "cleanedText">>,
  kind: "unit" | "lesson",
  subjectName: string,
) {
  const candidates: Array<{ title: string; pageNumber: number; confidence: number }> = [];

  for (const page of pages) {
    const titles =
      kind === "unit"
        ? detectUnitOrChapterTitles(page.cleanedText, subjectName)
        : detectLessonTitles(page.cleanedText, subjectName);
    for (const title of titles.slice(0, 3)) {
      if (title.title.length <= 80) {
        candidates.push({
          title: title.title,
          pageNumber: page.pageNumber,
          confidence: title.confidence,
        });
      }
    }
  }

  const unique = new Map<string, { title: string; pageNumber: number; confidence: number }>();
  for (const candidate of candidates) {
    const key = `${normalizeArabicText(candidate.title)}:${candidate.pageNumber}`;
    if (!unique.has(key)) unique.set(key, candidate);
  }
  return [...unique.values()].sort((a, b) => a.pageNumber - b.pageNumber);
}

function fallbackLessons(
  unit: Pick<CurriculumUnitSuggestion, "id" | "pageStart" | "pageEnd">,
  profile: SubjectImportProfile,
): CurriculumLessonSuggestion[] {
  const length = Math.max(1, unit.pageEnd - unit.pageStart + 1);
  const lessonSize = length <= 4 ? length : 3;
  return Array.from({ length: Math.max(1, Math.ceil(length / lessonSize)) }, (_, index) => {
    const pageStart = unit.pageStart + index * lessonSize;
    const titleOrdinal = ARABIC_ORDINALS[index] ?? String(index + 1);
    return {
      id: `${unit.id}-lesson-${index + 1}`,
      title: `${profile.lessonLabel} ${titleOrdinal}`,
      lessonType: profile.lessonType,
      pageStart,
      pageEnd: Math.min(pageStart + lessonSize - 1, unit.pageEnd),
      confidence: 0.35,
    };
  });
}

function extractGradeNumber(gradeNameOrCode: string) {
  const direct = gradeNameOrCode.match(/\d{1,2}/)?.[0];
  if (direct) return Number(direct);
  const normalized = normalizeArabicText(gradeNameOrCode);
  const index = ARABIC_ORDINALS.findIndex(
    (ordinal) => normalizeArabicText(ordinal) && normalized.includes(normalizeArabicText(ordinal)),
  );
  return index >= 0 ? index + 1 : 0;
}

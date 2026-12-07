import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import {
  EXTRACTION_FAILED_MESSAGE,
  IMPORT_STATUS_LABELS,
  INSUFFICIENT_APPROVED_CONTENT_MESSAGE,
  assessArabicExtractionQuality,
  buildLessonTextFromPages,
  buildStructuredLessonContent,
  cleanExtractedPdfText,
  classifyCurriculumPage,
  flattenStructuredLessonContent,
  getArabicHierarchyLabels,
  getSubjectImportProfile,
  inferSourceType,
  isScannedPdfError,
  safeStorageName,
  splitLessonContent,
  suggestCurriculumStructure,
  type BookExtractionStatus,
  type CurriculumImportStatus,
  type CurriculumPageType,
  type CurriculumPageUnderstanding,
  type CurriculumReviewStructure,
  type ExtractedBook,
  type ExtractedBookPage,
  type LessonType,
  type StructuredLessonContent,
  type UnitType,
} from "@/lib/curriculum";
import { interpretCurriculumPage } from "@/lib/ai";
import { arabicErrorMessage } from "@/lib/errors";
import { extractBookFromFile } from "@/lib/sourceExtractors";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  Eye,
  FileText,
  FileUp,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Sparkles,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

type Grade = Tables<"curriculum_grades">;
type Track = Tables<"curriculum_tracks">;
type Subject = Tables<"curriculum_subjects">;
type Book = Tables<"curriculum_books">;
type SourceFile = Tables<"curriculum_source_files">;
type BookPage = Tables<"curriculum_book_pages">;

type ReviewPage = ExtractedBookPage & {
  id?: string;
  isDeleted?: boolean;
  pageType?: CurriculumPageType;
  aiInterpretedContent?: CurriculumPageUnderstanding | null;
  finalApprovedContent?: Json;
  qualityFlags?: string[];
  needsManualReview?: boolean;
  studentFacingText?: string;
};

type ReviewLessonDraft = {
  id: string;
  title: string;
  lessonType: LessonType;
  pageStart: number;
  pageEnd: number;
  manualText: string;
  teacherNotes: string;
  difficultyLevel: "easy" | "medium" | "hard";
  estimatedDurationMinutes: number;
};

type ReviewUnitDraft = {
  id: string;
  title: string;
  unitType: UnitType;
  pageStart: number;
  pageEnd: number;
  lessons: ReviewLessonDraft[];
};

const UNIT_TYPES: Array<{ value: UnitType; label: string }> = [
  { value: "unit", label: "وحدة" },
  { value: "chapter", label: "فصل" },
  { value: "theme", label: "محور" },
  { value: "module", label: "مجال" },
  { value: "section", label: "قسم" },
];

const LESSON_TYPES: Array<{ value: LessonType; label: string }> = [
  { value: "lesson", label: "درس" },
  { value: "topic", label: "موضوع" },
  { value: "activity", label: "نشاط" },
  { value: "reading", label: "قراءة" },
  { value: "experiment", label: "تجربة" },
  { value: "skill", label: "مهارة" },
  { value: "exercise", label: "تمرين" },
];

const PAGE_TYPES: Array<{ value: CurriculumPageType; label: string }> = [
  { value: "unknown", label: "غير محدد" },
  { value: "cover", label: "غلاف" },
  { value: "introduction", label: "مقدمة" },
  { value: "table_of_contents", label: "فهرس" },
  { value: "unit_intro", label: "بداية وحدة/فصل" },
  { value: "lesson_start", label: "بداية درس" },
  { value: "lesson_explanation", label: "شرح درس" },
  { value: "examples", label: "أمثلة" },
  { value: "exercises", label: "تمارين" },
  { value: "review", label: "مراجعة" },
  { value: "assessment", label: "تقويم/اختبار" },
  { value: "activity", label: "نشاط" },
  { value: "image_based_activity", label: "نشاط بصري" },
  { value: "handwriting_practice", label: "تدريب كتابة" },
  { value: "irrelevant_admin_page", label: "صفحة إدارية" },
];

const SUBJECT_SUGGESTIONS = [
  "الرياضيات",
  "اللغة العربية",
  "اللغة الإنجليزية",
  "العلوم",
  "التربية الإسلامية",
  "التربية المسيحية",
  "التكنولوجيا",
  "التاريخ",
  "الجغرافيا",
  "الفيزياء",
  "الكيمياء",
  "الأحياء",
  "الثقافة العلمية",
  "التعليم المهني",
  "الصناعي",
  "التجاري",
];

const WIZARD_STEPS = [
  "رفع الكتاب",
  "استخراج الصفحات",
  "تنظيف المحتوى",
  "اقتراح التقسيم",
  "مراجعة الوحدات والدروس",
  "اعتماد المحتوى",
  "توليد الموارد التعليمية",
  "نشر للطلاب",
];

const MAX_BOOK_UPLOAD_BYTES = 50 * 1024 * 1024;
const SUPPORTED_BOOK_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"];
const SUPPORTED_BOOK_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const Route = createFileRoute("/curriculum/admin")({
  head: () => ({ meta: [{ title: "استيراد المنهاج الرسمي — منصة التعلم" }] }),
  component: CurriculumAdminPage,
});

function CurriculumAdminPage() {
  const { user, role, canAccessAdmin, adminAccessLoading, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [grades, setGrades] = useState<Grade[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [recentSources, setRecentSources] = useState<SourceFile[]>([]);
  const [gradeId, setGradeId] = useState("");
  const [trackId, setTrackId] = useState("");
  const [semester, setSemester] = useState<1 | 2>(1);
  const [subjectName, setSubjectName] = useState("");
  const [bookTitle, setBookTitle] = useState("");
  const [bookPart, setBookPart] = useState("");
  const [description, setDescription] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [notes, setNotes] = useState("");
  const [curriculumYear, setCurriculumYear] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [publishAfterApproval, setPublishAfterApproval] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [interpretingPages, setInterpretingPages] = useState(false);
  const [schemaWarning, setSchemaWarning] = useState("");
  const [lastError, setLastError] = useState("");
  const [reviewSource, setReviewSource] = useState<SourceFile | null>(null);
  const [reviewBook, setReviewBook] = useState<Book | null>(null);
  const [reviewPages, setReviewPages] = useState<ReviewPage[]>([]);
  const [draftUnits, setDraftUnits] = useState<ReviewUnitDraft[]>([]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate({ to: "/auth", search: { redirect: "/curriculum/admin" } });
      return;
    }
    if (role === null || adminAccessLoading) return;
    const staffAllowed = role === "teacher" || (role === "admin" && canAccessAdmin);
    if (!staffAllowed) navigate({ to: "/curriculum" });
  }, [authLoading, adminAccessLoading, canAccessAdmin, navigate, role, user]);

  useEffect(() => {
    const staffAllowed = role === "teacher" || (role === "admin" && canAccessAdmin);
    if (!user || !staffAllowed) return;
    void loadFoundations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAccessAdmin, role, user?.id]);

  const selectedGrade = useMemo(
    () => grades.find((grade) => grade.id === gradeId) ?? null,
    [gradeId, grades],
  );
  const gradeTracks = useMemo(
    () => tracks.filter((track) => track.grade_id === gradeId),
    [gradeId, tracks],
  );
  const subjectProfile = useMemo(
    () => getSubjectImportProfile(subjectName, selectedGrade?.name_ar ?? ""),
    [selectedGrade?.name_ar, subjectName],
  );
  const hierarchyLabels = useMemo(
    () => getArabicHierarchyLabels(subjectName, selectedGrade?.name_ar ?? ""),
    [selectedGrade?.name_ar, subjectName],
  );
  const activeStep = reviewBook
    ? reviewBook.import_status === "published"
      ? 7
      : reviewBook.import_status === "approved"
        ? 6
        : 4
    : saving
      ? 1
      : 0;
  const canUpload =
    Boolean(gradeId) && subjectName.trim() && bookTitle.trim() && Boolean(file) && !saving;
  const reviewReady = Boolean(reviewSource && reviewBook && reviewPages.length > 0);
  const visiblePages = reviewPages.filter((page) => !page.isDeleted);

  async function loadFoundations() {
    setLoading(true);
    setSchemaWarning("");
    const [gradeResult, trackResult, sourceResult] = await Promise.all([
      supabase.from("curriculum_grades").select("*").order("sort_order"),
      supabase.from("curriculum_tracks").select("*").order("sort_order"),
      supabase
        .from("curriculum_source_files")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const error = gradeResult.error ?? trackResult.error ?? sourceResult.error;
    if (error) {
      const message = arabicErrorMessage(error, "تعذّر تحميل هيكل المنهاج من Supabase.");
      setSchemaWarning(
        `${message} تأكد من تطبيق migrations الحديثة ثم نفّذ reload schema في Supabase إذا لزم.`,
      );
      toast.error(message);
      setLoading(false);
      return;
    }

    const gradeRows = gradeResult.data ?? [];
    setGrades(gradeRows);
    setTracks(trackResult.data ?? []);
    setRecentSources(sourceResult.data ?? []);
    if (!gradeId && gradeRows[0]) setGradeId(gradeRows[0].id);
    setLoading(false);
  }

  async function uploadSourceFile(sourceFile: File) {
    if (!user) return { storagePath: null, publicUrl: null };
    const path = `${user.id}/${gradeId || "unassigned"}/${Date.now()}-${safeStorageName(sourceFile.name)}`;
    const { error } = await supabase.storage.from("curriculum-sources").upload(path, sourceFile, {
      cacheControl: "3600",
      upsert: false,
      contentType: sourceFile.type || undefined,
    });
    if (error) throw error;
    return { storagePath: path, publicUrl: null };
  }

  async function findOrCreateSubject(): Promise<Subject> {
    const name = subjectName.trim();
    if (!name) throw new Error("أدخل اسم المادة.");

    let query = supabase
      .from("curriculum_subjects")
      .select("*")
      .eq("grade_id", gradeId)
      .eq("semester", semester)
      .eq("name_ar", name);
    query = trackId ? query.eq("track_id", trackId) : query.is("track_id", null);

    const { data: existing, error: findError } = await query.maybeSingle();
    if (findError) throw findError;
    if (existing) return existing;

    const { data, error } = await supabase
      .from("curriculum_subjects")
      .insert({
        grade_id: gradeId,
        track_id: trackId || null,
        semester,
        name_ar: name,
        sort_order: 0,
      })
      .select("*")
      .single();
    if (error || !data) throw error ?? new Error("تعذّر إنشاء المادة.");
    return data;
  }

  async function createBook(subject: Subject, sourceFileId: string, extraction: ExtractedBook) {
    const { data, error } = await supabase
      .from("curriculum_books")
      .insert({
        subject_id: subject.id,
        source_file_id: sourceFileId,
        title_ar: bookTitle.trim(),
        description: description.trim(),
        source_name: sourceName.trim(),
        notes: notes.trim(),
        curriculum_year: curriculumYear.trim(),
        book_part: bookPart.trim(),
        import_status: extraction.extractionStatus === "failed" ? "failed" : "needs_review",
        review_structure: {},
        unit_type: subjectProfile.unitType,
        lesson_type: subjectProfile.lessonType,
        is_published: false,
      })
      .select("*")
      .single();
    if (error || !data) throw error ?? new Error("تعذّر إنشاء سجل الكتاب.");
    return data;
  }

  async function saveBookPages(sourceFileId: string, bookId: string, pages: ExtractedBookPage[]) {
    if (pages.length === 0) return;
    const rows = pages.map((page) => ({
      source_file_id: sourceFileId,
      book_id: bookId,
      page_number: page.pageNumber,
      raw_text: page.rawText,
      cleaned_text: page.cleanedText,
      image_data_url: page.imageDataUrl,
      extraction_status: page.extractionStatus,
      extraction_confidence: page.extractionConfidence,
      page_type: page.pageType ?? classifyCurriculumPage(page.cleanedText, subjectName),
      quality_flags: (page.qualityFlags ?? []) as unknown as Json,
      needs_manual_review: Boolean(page.needsManualReview),
      ai_interpreted_content: (page.aiInterpretedContent ?? {}) as unknown as Json,
      final_approved_content: {} as Json,
      student_facing_text: page.studentFacingText ?? "",
      is_deleted: false,
    }));

    for (let index = 0; index < rows.length; index += 20) {
      const { error } = await supabase
        .from("curriculum_book_pages")
        .upsert(rows.slice(index, index + 20), { onConflict: "source_file_id,page_number" });
      if (error) throw error;
    }
  }

  async function uploadBook() {
    if (!user || !file) return;
    const validationError = validateUploadForm();
    if (validationError) {
      setLastError(validationError);
      toast.error(validationError);
      return;
    }

    setSaving(true);
    setLastError("");
    setReviewBook(null);
    setReviewSource(null);
    setReviewPages([]);
    setDraftUnits([]);

    let sourceId: string | null = null;
    try {
      if (!gradeId) throw new Error("اختر الصف أولًا.");
      const uploaded = await uploadSourceFile(file);
      const { data: sourceRow, error: sourceError } = await supabase
        .from("curriculum_source_files")
        .insert({
          uploaded_by: user.id,
          storage_path: uploaded.storagePath,
          public_url: uploaded.publicUrl,
          file_name: file.name,
          mime_type: file.type || null,
          file_size_bytes: file.size,
          source_type: inferSourceType(file),
          extraction_status: "pending",
          import_status: "extracting",
          grade_id: gradeId,
          track_id: trackId || null,
          semester,
          source_label: sourceName.trim(),
          review_notes: notes.trim(),
        })
        .select("*")
        .single();
      if (sourceError || !sourceRow) throw sourceError ?? new Error("تعذّر حفظ ملف المصدر.");
      sourceId = sourceRow.id;

      const extraction = await extractBookFromFile(file);
      const subject = await findOrCreateSubject();
      const book = await createBook(subject, sourceRow.id, extraction);
      const structure = suggestCurriculumStructure(
        extraction.pages,
        subjectName,
        selectedGrade?.name_ar ?? "",
      );
      const avgConfidence = averageConfidence(extraction.pages);

      await saveBookPages(sourceRow.id, book.id, extraction.pages);

      const { data: updatedSource, error: updateSourceError } = await supabase
        .from("curriculum_source_files")
        .update({
          extraction_status: extraction.extractionStatus,
          extraction_error: extraction.extractionError,
          extracted_text: extraction.cleanedText,
          raw_extracted_text: extraction.rawText,
          cleaned_extracted_text: extraction.cleanedText,
          page_count: extraction.pageCount,
          extraction_confidence: avgConfidence,
          import_status: extraction.extractionStatus === "failed" ? "failed" : "needs_review",
          suggested_structure: structure as unknown as Json,
          subject_id: subject.id,
          book_id: book.id,
        })
        .eq("id", sourceRow.id)
        .select("*")
        .single();
      if (updateSourceError || !updatedSource) {
        throw updateSourceError ?? new Error("تعذّر تحديث حالة الاستخراج.");
      }

      await supabase
        .from("curriculum_books")
        .update({ review_structure: structure as unknown as Json })
        .eq("id", book.id);

      toast.success("تم رفع الكتاب واستخراج صفحاته. راجع التقسيم قبل الاعتماد.");
      await loadFoundations();
      await loadReview(updatedSource.id);
      resetUploadFieldsAfterSuccess();
    } catch (error) {
      const message = isScannedPdfError(error)
        ? "تم حفظ الملف، لكن النص غير كافٍ. راجع صور الصفحات وأضف النص يدويًا قبل الاعتماد."
        : arabicErrorMessage(error, "تعذّر استيراد الكتاب.");
      if (sourceId) {
        await supabase
          .from("curriculum_source_files")
          .update({
            extraction_status: "failed",
            extraction_error: message,
            import_status: "failed",
          })
          .eq("id", sourceId);
      }
      setLastError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function loadReview(sourceId: string) {
    setLastError("");
    const { data: source, error: sourceError } = await supabase
      .from("curriculum_source_files")
      .select("*")
      .eq("id", sourceId)
      .single();
    if (sourceError || !source) {
      toast.error(arabicErrorMessage(sourceError, "تعذّر تحميل ملف المراجعة."));
      return;
    }
    if (!source.book_id) {
      toast.error("هذا المصدر غير مرتبط بكتاب بعد.");
      return;
    }

    const [{ data: book, error: bookError }, { data: pageRows, error: pagesError }] =
      await Promise.all([
        supabase.from("curriculum_books").select("*").eq("id", source.book_id).single(),
        supabase
          .from("curriculum_book_pages")
          .select("*")
          .eq("source_file_id", source.id)
          .order("page_number"),
      ]);
    if (bookError || !book) {
      toast.error(arabicErrorMessage(bookError, "تعذّر تحميل الكتاب."));
      return;
    }
    if (pagesError) {
      toast.error(arabicErrorMessage(pagesError, "تعذّر تحميل صفحات الكتاب."));
      return;
    }

    const pages = (pageRows ?? []).map(pageRowToReviewPage);
    const structure =
      jsonToReviewStructure(source.suggested_structure) ??
      jsonToReviewStructure(book.review_structure) ??
      suggestCurriculumStructure(pages, subjectName || book.title_ar, selectedGrade?.name_ar ?? "");

    setReviewSource(source);
    setReviewBook(book);
    setReviewPages(pages);
    setDraftUnits(structureToDraft(structure, pages.length || source.page_count || 1));
    setPublishAfterApproval(book.is_published);
    toast.success("تم فتح معالج مراجعة الكتاب.");
  }

  async function saveReviewDraft(showToast = true) {
    if (!reviewSource || !reviewBook) return;
    const structure = draftToStructure(draftUnits);
    const sourceUpdate = supabase
      .from("curriculum_source_files")
      .update({
        suggested_structure: structure as unknown as Json,
        import_status: "needs_review",
        cleaned_extracted_text: visiblePages.map((page) => page.cleanedText).join("\n\n"),
        extracted_text: visiblePages.map((page) => page.cleanedText).join("\n\n"),
      })
      .eq("id", reviewSource.id);
    const bookUpdate = supabase
      .from("curriculum_books")
      .update({
        review_structure: structure as unknown as Json,
        import_status: reviewBook.import_status === "published" ? "published" : "needs_review",
      })
      .eq("id", reviewBook.id);

    const pageUpdates = reviewPages.map((page) => {
      const cleanedText = cleanExtractedPdfText(page.cleanedText);
      const quality = assessArabicExtractionQuality(page.rawText, cleanedText, Boolean(page.imageDataUrl));
      const needsManualReview = page.needsManualReview ?? quality.needsManualReview;
      const extractionStatus: BookExtractionStatus = needsManualReview
        ? "needs_manual_review"
        : cleanedText.trim()
          ? "extracted"
          : page.imageDataUrl
            ? "manual_required"
            : "failed";
      return supabase
        .from("curriculum_book_pages")
        .update({
          cleaned_text: cleanedText,
          page_type: page.pageType ?? classifyCurriculumPage(cleanedText, subjectName),
          quality_flags: (page.qualityFlags ?? quality.flags) as unknown as Json,
          needs_manual_review: Boolean(needsManualReview),
          ai_interpreted_content: (page.aiInterpretedContent ?? {}) as unknown as Json,
          final_approved_content: (page.finalApprovedContent ?? {}) as Json,
          student_facing_text: page.studentFacingText?.trim() ?? "",
          extraction_status: extractionStatus,
          extraction_confidence: quality.confidence,
          is_deleted: Boolean(page.isDeleted),
        })
        .eq("source_file_id", reviewSource.id)
        .eq("page_number", page.pageNumber);
    });

    const results = await Promise.all([sourceUpdate, bookUpdate, ...pageUpdates]);
    const error = results.find((result) => result.error)?.error;
    if (error) throw error;
    if (showToast) toast.success("حُفظت مسودة المراجعة.");
  }

  async function interpretReviewPagesWithAi() {
    if (!reviewSource) return;
    if (!navigator.onLine) {
      toast.error("تحليل صور الصفحات يحتاج اتصالًا بالإنترنت. سيبقى المحتوى المحفوظ متاحًا دون إنترنت بعد الاعتماد.");
      return;
    }
    const targets = reviewPages
      .filter(
        (page) =>
          !page.isDeleted &&
          page.imageDataUrl &&
          (page.needsManualReview || !page.studentFacingText?.trim()),
      )
      .slice(0, 12);
    if (targets.length === 0) {
      toast.info("لا توجد صفحات تحتاج تحليلًا بصريًا الآن.");
      return;
    }

    setInterpretingPages(true);
    let completed = 0;
    try {
      for (const page of targets) {
        try {
          const understanding = await interpretCurriculumPage({
            pageNumber: page.pageNumber,
            imageDataUrl: page.imageDataUrl,
            rawText: page.rawText,
            cleanedText: page.cleanedText,
            subjectName,
            gradeName: selectedGrade?.name_ar ?? "",
          });
          const qualityFlags = [
            ...new Set([
              ...(page.qualityFlags ?? []),
              ...(understanding.needs_review ? ["ai_needs_review"] : []),
            ]),
          ];
          updatePage(page.pageNumber, {
            aiInterpretedContent: understanding,
            pageType: understanding.page_type,
            studentFacingText: understanding.student_explanation || page.studentFacingText || "",
            needsManualReview: understanding.needs_review,
            qualityFlags,
          });
          await supabase
            .from("curriculum_book_pages")
            .update({
              page_type: understanding.page_type,
              ai_interpreted_content: understanding as unknown as Json,
              final_approved_content: understanding as unknown as Json,
              student_facing_text: understanding.student_explanation || "",
              needs_manual_review: understanding.needs_review,
              quality_flags: qualityFlags as unknown as Json,
              extraction_status: understanding.needs_review ? "needs_manual_review" : page.extractionStatus,
            })
            .eq("source_file_id", reviewSource.id)
            .eq("page_number", page.pageNumber);
          completed += 1;
        } catch (error) {
          console.error("[curriculum:page-vision]", error);
          updatePage(page.pageNumber, {
            needsManualReview: true,
            qualityFlags: [...new Set([...(page.qualityFlags ?? []), "ai_interpretation_failed"])],
          });
        }
      }
      toast.success(`تم تحليل ${completed} صفحة بصريًا. راجع النتائج قبل الاعتماد.`);
    } finally {
      setInterpretingPages(false);
    }
  }

  async function approveCurriculum() {
    if (!user || !reviewSource || !reviewBook) return;
    if (draftUnits.length === 0) {
      toast.error("أضف وحدة أو فصلًا واحدًا على الأقل قبل الاعتماد.");
      return;
    }

    const emptyLessons = draftUnits.flatMap((unit) =>
      unit.lessons.filter(
        (lesson) =>
          !buildLessonTextFromPages(
            visiblePages,
            lesson.pageStart,
            lesson.pageEnd,
            lesson.manualText,
          ).trim() &&
          !pagesForRange(visiblePages, lesson.pageStart, lesson.pageEnd).some(
            (page) => page.imageDataUrl,
          ),
      ),
    );
    if (emptyLessons.length > 0) {
      toast.error("توجد دروس بلا نص ولا صور صفحات. أضف نصًا يدويًا أو عدّل نطاق الصفحات.");
      return;
    }

    const reviewBlockers = draftUnits.flatMap((unit) =>
      unit.lessons.filter((lesson) => {
        const lessonPages = pagesForRange(visiblePages, lesson.pageStart, lesson.pageEnd);
        const structured = buildStructuredLessonContent({
          title: lesson.title,
          subjectName,
          gradeName: selectedGrade?.name_ar ?? "",
          pageStart: lesson.pageStart,
          pageEnd: lesson.pageEnd,
          pages: visiblePages,
          manualText: lesson.manualText,
          teacherNotes: lesson.teacherNotes,
        });
        const hasReviewedStudentContent =
          lesson.manualText.trim() ||
          lessonPages.some(
            (page) =>
              page.studentFacingText?.trim() ||
              page.aiInterpretedContent?.student_explanation?.trim(),
          );
        return structured.needsReview && !hasReviewedStudentContent;
      }),
    );
    if (reviewBlockers.length > 0) {
      toast.error("هذا الدرس يحتاج مراجعة قبل النشر بسبب ضعف جودة الاستخراج.");
      return;
    }

    setApproving(true);
    try {
      await saveReviewDraft(false);

      const { count } = await supabase
        .from("curriculum_units")
        .select("id", { count: "exact", head: true })
        .eq("book_id", reviewBook.id);
      if ((count ?? 0) > 0) {
        const ok = window.confirm(
          "يوجد تقسيم سابق لهذا الكتاب. هل تريد استبداله بالتقسيم المعتمد الحالي؟",
        );
        if (!ok) return;
        const { error: deleteError } = await supabase
          .from("curriculum_units")
          .delete()
          .eq("book_id", reviewBook.id);
        if (deleteError) throw deleteError;
      }

      const { error: deleteQuizError } = await supabase
        .from("quizzes")
        .delete()
        .eq("curriculum_book_id", reviewBook.id);
      if (deleteQuizError) throw deleteQuizError;

      const bookAssessmentSources: Array<{
        lessonId: string;
        unitId: string;
        title: string;
        content: StructuredLessonContent;
      }> = [];

      for (const [unitIndex, unit] of draftUnits.entries()) {
        const { data: savedUnit, error: unitError } = await supabase
          .from("curriculum_units")
          .insert({
            book_id: reviewBook.id,
            source_file_id: reviewSource.id,
            title_ar: unit.title.trim() || `${hierarchyLabels.unit} ${unitIndex + 1}`,
            unit_type: unit.unitType,
            page_start: unit.pageStart,
            page_end: unit.pageEnd,
            sort_order: unitIndex,
            is_approved: true,
            approved_at: new Date().toISOString(),
            source_references: sourceReference(reviewSource.id, unit.pageStart, unit.pageEnd),
          })
          .select("*")
          .single();
        if (unitError || !savedUnit) throw unitError ?? new Error("تعذّر حفظ الوحدة.");

        const unitAssessmentSources: Array<{
          lessonId: string;
          unitId: string;
          title: string;
          content: StructuredLessonContent;
        }> = [];

        for (const [lessonIndex, lesson] of unit.lessons.entries()) {
          const lessonPages = pagesForRange(visiblePages, lesson.pageStart, lesson.pageEnd);
          const structured = buildStructuredLessonContent({
            title: lesson.title.trim() || `${hierarchyLabels.lesson} ${lessonIndex + 1}`,
            subjectName,
            gradeName: selectedGrade?.name_ar ?? "",
            pageStart: lesson.pageStart,
            pageEnd: lesson.pageEnd,
            pages: visiblePages,
            manualText: lesson.manualText,
            teacherNotes: lesson.teacherNotes,
          });
          const lessonText = flattenStructuredLessonContent(structured);
          const summary = structured.shortIntroduction || summarizeForLesson(lessonText, lessonPages);

          const { data: savedLesson, error: lessonError } = await supabase
            .from("curriculum_lessons")
            .insert({
              unit_id: savedUnit.id,
              source_file_id: reviewSource.id,
              title_ar: lesson.title.trim() || `${hierarchyLabels.lesson} ${lessonIndex + 1}`,
              lesson_type: lesson.lessonType,
              summary,
              cleaned_explanation_text: lessonText,
              student_intro: structured.shortIntroduction,
              student_explanation: structured.explanation,
              examples: structured.examples as unknown as Json,
              exercises: structured.practiceQuestions as unknown as Json,
              activities: structured.activities as unknown as Json,
              key_points: structured.keyPoints as unknown as Json,
              common_mistakes: structured.commonMistakes as unknown as Json,
              revision_text: structured.simpleRevision,
              classified_content: {
                examples: structured.examples,
                activities: structured.activities,
                practice_questions: structured.practiceQuestions,
                review_questions: structured.reviewQuestions,
                visual_examples: structured.visualExamples,
                source_pages: structured.sourcePages,
              } as unknown as Json,
              source_quality_status: structured.needsReview ? "needs_review" : "ready",
              quality_flags: structured.qualityFlags as unknown as Json,
              teacher_notes: lesson.teacherNotes.trim(),
              page_start: lesson.pageStart,
              page_end: lesson.pageEnd,
              difficulty_level: lesson.difficultyLevel,
              estimated_duration_minutes: lesson.estimatedDurationMinutes,
              sort_order: lessonIndex,
              is_approved: true,
              approved_at: new Date().toISOString(),
              is_published: publishAfterApproval,
              assets: lessonPages
                .filter((page) => page.imageDataUrl)
                .map((page) => ({
                  page_number: page.pageNumber,
                  image_data_url: page.imageDataUrl,
                })) as unknown as Json,
              source_references: sourceReference(reviewSource.id, lesson.pageStart, lesson.pageEnd),
            })
            .select("*")
            .single();
          if (lessonError || !savedLesson) throw lessonError ?? new Error("تعذّر حفظ الدرس.");

          const parts = splitLessonContent(
            lessonText,
            lesson.title.trim() || hierarchyLabels.part,
            lesson.pageStart,
            lesson.pageEnd,
          );
          const partRows =
            parts.length > 0
              ? parts.map((part) => ({
                  lesson_id: savedLesson.id,
                  source_file_id: reviewSource.id,
                  ...part,
                  images: lessonPages
                    .filter((page) => page.imageDataUrl)
                    .map((page) => ({
                      page_number: page.pageNumber,
                      image_data_url: page.imageDataUrl,
                    })) as unknown as Json,
                  source_references: sourceReference(
                    reviewSource.id,
                    lesson.pageStart,
                    lesson.pageEnd,
                  ),
                  examples: structured.examples as unknown as Json,
                  exercises: structured.practiceQuestions as unknown as Json,
                  activities: structured.activities as unknown as Json,
                }))
              : [
                  {
                    lesson_id: savedLesson.id,
                    source_file_id: reviewSource.id,
                    title_ar: lesson.title.trim() || hierarchyLabels.part,
                    content_text: "",
                    chunk_index: 0,
                    sort_order: 0,
                    word_count: 0,
                    page_start: lesson.pageStart,
                    page_end: lesson.pageEnd,
                    images: lessonPages
                      .filter((page) => page.imageDataUrl)
                      .map((page) => ({
                        page_number: page.pageNumber,
                        image_data_url: page.imageDataUrl,
                      })) as unknown as Json,
                    source_references: sourceReference(
                      reviewSource.id,
                      lesson.pageStart,
                      lesson.pageEnd,
                    ),
                    examples: structured.examples as unknown as Json,
                    exercises: structured.practiceQuestions as unknown as Json,
                    activities: structured.activities as unknown as Json,
                  },
                ];

          const { data: savedParts, error: partsError } = await supabase
            .from("lesson_parts")
            .insert(partRows)
            .select("id, sort_order");
          if (partsError) throw partsError;

          await saveLessonAssets(savedLesson.id, savedParts ?? [], lessonPages);
          const assessmentSource = {
            lessonId: savedLesson.id,
            unitId: savedUnit.id,
            title: savedLesson.title_ar,
            content: structured,
          };
          unitAssessmentSources.push(assessmentSource);
          bookAssessmentSources.push(assessmentSource);
          await saveCurriculumAssessmentDraft({
            scope: "lesson",
            title: `اختبار ${savedLesson.title_ar}`,
            bookId: reviewBook.id,
            unitId: savedUnit.id,
            lessonId: savedLesson.id,
            sources: [assessmentSource],
            sourceReferences: sourceReference(reviewSource.id, lesson.pageStart, lesson.pageEnd),
          });
        }

        await saveCurriculumAssessmentDraft({
          scope: "unit",
          title: `اختبار ${savedUnit.title_ar}`,
          bookId: reviewBook.id,
          unitId: savedUnit.id,
          sources: unitAssessmentSources,
          sourceReferences: sourceReference(reviewSource.id, unit.pageStart, unit.pageEnd),
        });
      }

      await saveCurriculumAssessmentDraft({
        scope: "semester_exam",
        title: `اختبار شامل - ${reviewBook.title_ar}`,
        bookId: reviewBook.id,
        sources: bookAssessmentSources,
        sourceReferences: sourceReference(
          reviewSource.id,
          Math.min(...visiblePages.map((page) => page.pageNumber)),
          Math.max(...visiblePages.map((page) => page.pageNumber)),
        ),
      });

      const status: CurriculumImportStatus = publishAfterApproval ? "published" : "approved";
      await Promise.all([
        supabase
          .from("curriculum_books")
          .update({
            import_status: status,
            is_published: publishAfterApproval,
            approved_by: user.id,
            approved_at: new Date().toISOString(),
            published_at: publishAfterApproval ? new Date().toISOString() : null,
          })
          .eq("id", reviewBook.id),
        supabase
          .from("curriculum_source_files")
          .update({ import_status: status, extraction_status: "extracted" })
          .eq("id", reviewSource.id),
      ]);

      toast.success(
        publishAfterApproval
          ? "تم اعتماد المحتوى ونشره للطلاب."
          : "تم اعتماد المحتوى. يمكنك نشره لاحقًا من نفس الشاشة.",
      );
      await loadFoundations();
      await loadReview(reviewSource.id);
    } catch (error) {
      const message = arabicErrorMessage(error, "تعذّر اعتماد المنهج.");
      setLastError(message);
      toast.error(message);
    } finally {
      setApproving(false);
    }
  }

  async function saveLessonAssets(
    lessonId: string,
    parts: Array<{ id: string; sort_order: number }>,
    pages: ReviewPage[],
  ) {
    const pageRows = pages.filter((page) => page.imageDataUrl);
    if (pageRows.length === 0) return;
    const assets = pageRows.map((page, index) => ({
      lesson_id: lessonId,
      lesson_part_id: parts[0]?.id ?? null,
      page_id: page.id ?? null,
      asset_type: "page_image",
      title_ar: `صفحة ${page.pageNumber}`,
      image_data_url: page.imageDataUrl,
      page_number: page.pageNumber,
      sort_order: index,
    }));
    const { error } = await supabase.from("curriculum_lesson_assets").insert(assets);
    if (error) throw error;
  }

  async function saveCurriculumAssessmentDraft(args: {
    scope: "lesson" | "unit" | "semester_exam";
    title: string;
    bookId: string;
    unitId?: string;
    lessonId?: string;
    sources: Array<{
      lessonId: string;
      unitId: string;
      title: string;
      content: StructuredLessonContent;
    }>;
    sourceReferences: Json;
  }) {
    if (!user || args.sources.length === 0) return;
    const questions = buildAssessmentQuestions(args.sources, args.scope);
    if (questions.length === 0) return;

    const { data: quiz, error: quizError } = await supabase
      .from("quizzes")
      .insert({
        lesson_id: null,
        curriculum_lesson_id: args.lessonId ?? null,
        curriculum_unit_id: args.unitId ?? null,
        curriculum_book_id: args.bookId,
        title: args.title,
        quiz_scope: args.scope,
        passing_score: 60,
        generated_by: user.id,
        is_ai_generated: true,
        source_references: args.sourceReferences,
      })
      .select("id")
      .single();
    if (quizError || !quiz) throw quizError ?? new Error("تعذّر حفظ الاختبار.");

    const { error: questionsError } = await supabase.from("quiz_questions").insert(
      questions.map((question, index) => ({
        quiz_id: quiz.id,
        prompt: question.prompt,
        question_type: question.questionType,
        options: question.options as unknown as Json,
        correct_option: 0,
        correct_options: [] as unknown as Json,
        answer_text: question.answerText,
        explanation: question.explanation,
        difficulty: question.difficulty,
        related_curriculum_lesson_id: question.lessonId,
        related_curriculum_unit_id: question.unitId,
        source_reference: question.sourceReference as unknown as Json,
        sort_order: index,
        points: question.difficulty === "hard" ? 3 : question.difficulty === "medium" ? 2 : 1,
      })),
    );
    if (questionsError) throw questionsError;
  }

  async function publishCurrentBook(nextPublished: boolean) {
    if (!reviewBook) return;
    const nextStatus: CurriculumImportStatus = nextPublished ? "published" : "approved";
    const { data: unitRows, error: unitError } = await supabase
      .from("curriculum_units")
      .select("id")
      .eq("book_id", reviewBook.id);
    if (unitError) {
      toast.error(arabicErrorMessage(unitError, "تعذّر تحميل وحدات الكتاب."));
      return;
    }
    const unitIds = (unitRows ?? []).map((unit) => unit.id);
    const bookUpdate = supabase
      .from("curriculum_books")
      .update({
        is_published: nextPublished,
        import_status: nextStatus,
        published_at: nextPublished ? new Date().toISOString() : null,
      })
      .eq("id", reviewBook.id);
    const lessonUpdate =
      unitIds.length > 0
        ? supabase
            .from("curriculum_lessons")
            .update({ is_published: nextPublished })
            .in("unit_id", unitIds)
        : Promise.resolve({ error: null });
    const [{ error: bookError }, { error: lessonError }] = await Promise.all([
      bookUpdate,
      lessonUpdate,
    ]);
    const error = bookError ?? lessonError;
    if (error) {
      toast.error(arabicErrorMessage(error, "تعذّر تحديث حالة النشر."));
      return;
    }
    toast.success(nextPublished ? "تم نشر الكتاب للطلاب." : "تم إلغاء نشر الكتاب.");
    if (reviewSource) await loadReview(reviewSource.id);
  }

  function resetUploadFieldsAfterSuccess() {
    setFile(null);
    setBookPart("");
    setDescription("");
    setSourceName("");
    setNotes("");
    setCurriculumYear("");
  }

  function handleFileSelected(nextFile: File | null) {
    if (!nextFile) {
      setFile(null);
      return;
    }
    const message = validateBookFile(nextFile);
    if (message) {
      setFile(null);
      setLastError(message);
      toast.error(message);
      return;
    }
    setLastError("");
    setFile(nextFile);
  }

  function validateUploadForm(): string {
    if (!gradeId) return "اختر الصف قبل رفع الكتاب.";
    if (!subjectName.trim()) return "اكتب اسم المادة قبل رفع الكتاب.";
    if (!bookTitle.trim()) return "اكتب عنوان الكتاب قبل رفعه.";
    if (!file) return "اختر ملف الكتاب الرسمي أولًا.";
    return validateBookFile(file);
  }

  function updatePage(pageNumber: number, patch: Partial<ReviewPage>) {
    setReviewPages((current) =>
      current.map((page) => (page.pageNumber === pageNumber ? { ...page, ...patch } : page)),
    );
  }

  function updateUnit(index: number, patch: Partial<ReviewUnitDraft>) {
    setDraftUnits((current) =>
      current.map((unit, unitIndex) => (unitIndex === index ? { ...unit, ...patch } : unit)),
    );
  }

  function updateLesson(unitIndex: number, lessonIndex: number, patch: Partial<ReviewLessonDraft>) {
    setDraftUnits((current) =>
      current.map((unit, currentUnitIndex) =>
        currentUnitIndex === unitIndex
          ? {
              ...unit,
              lessons: unit.lessons.map((lesson, currentLessonIndex) =>
                currentLessonIndex === lessonIndex ? { ...lesson, ...patch } : lesson,
              ),
            }
          : unit,
      ),
    );
  }

  function addUnit() {
    const last = draftUnits[draftUnits.length - 1];
    const pageStart = last ? Math.min(last.pageEnd + 1, reviewPages.length || 1) : 1;
    const pageEnd = Math.max(pageStart, reviewPages.length || 1);
    setDraftUnits((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        title: `${hierarchyLabels.unit} ${current.length + 1}`,
        unitType: hierarchyLabels.unitType,
        pageStart,
        pageEnd,
        lessons: [
          {
            id: crypto.randomUUID(),
            title: `${hierarchyLabels.lesson} 1`,
            lessonType: hierarchyLabels.lessonType,
            pageStart,
            pageEnd,
            manualText: "",
            teacherNotes: "",
            difficultyLevel: "medium",
            estimatedDurationMinutes: 30,
          },
        ],
      },
    ]);
  }

  function addLesson(unitIndex: number) {
    setDraftUnits((current) =>
      current.map((unit, currentUnitIndex) =>
        currentUnitIndex === unitIndex
          ? {
              ...unit,
              lessons: [
                ...unit.lessons,
                {
                  id: crypto.randomUUID(),
                  title: `${hierarchyLabels.lesson} ${unit.lessons.length + 1}`,
                  lessonType: hierarchyLabels.lessonType,
                  pageStart: unit.pageStart,
                  pageEnd: unit.pageEnd,
                  manualText: "",
                  teacherNotes: "",
                  difficultyLevel: "medium",
                  estimatedDurationMinutes: 30,
                },
              ],
            }
          : unit,
      ),
    );
  }

  function splitLesson(unitIndex: number, lessonIndex: number) {
    setDraftUnits((current) =>
      current.map((unit, currentUnitIndex) => {
        if (currentUnitIndex !== unitIndex) return unit;
        const lesson = unit.lessons[lessonIndex];
        if (!lesson) return unit;
        const middle = Math.max(lesson.pageStart, Math.floor((lesson.pageStart + lesson.pageEnd) / 2));
        const first = { ...lesson, pageEnd: middle };
        const second = {
          ...lesson,
          id: crypto.randomUUID(),
          title: `${lesson.title} - ${hierarchyLabels.part} 2`,
          pageStart: Math.min(middle + 1, lesson.pageEnd),
          manualText: "",
        };
        return {
          ...unit,
          lessons: [
            ...unit.lessons.slice(0, lessonIndex),
            first,
            second,
            ...unit.lessons.slice(lessonIndex + 1),
          ],
        };
      }),
    );
  }

  function mergeWithPreviousLesson(unitIndex: number, lessonIndex: number) {
    if (lessonIndex <= 0) return;
    setDraftUnits((current) =>
      current.map((unit, currentUnitIndex) => {
        if (currentUnitIndex !== unitIndex) return unit;
        const previous = unit.lessons[lessonIndex - 1];
        const currentLesson = unit.lessons[lessonIndex];
        if (!previous || !currentLesson) return unit;
        const merged = {
          ...previous,
          title: `${previous.title} / ${currentLesson.title}`,
          pageEnd: Math.max(previous.pageEnd, currentLesson.pageEnd),
          manualText: [previous.manualText, currentLesson.manualText].filter(Boolean).join("\n\n"),
        };
        return {
          ...unit,
          lessons: [
            ...unit.lessons.slice(0, lessonIndex - 1),
            merged,
            ...unit.lessons.slice(lessonIndex + 1),
          ],
        };
      }),
    );
  }

  if (authLoading || adminAccessLoading || loading || (user && role === null)) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-7xl space-y-6">
        <Link
          to="/curriculum"
          className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline"
        >
          <ArrowRight className="size-4" />
          العودة للمنهاج
        </Link>

        <section className="rounded-[2rem] border border-border bg-card p-5 shadow-panel sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-extrabold text-brand">
                <Database className="size-3.5" />
                مصادر رسمية قابلة للمراجعة
              </div>
              <h1 className="flex items-center gap-2 text-3xl font-extrabold sm:text-4xl">
                <FileUp className="size-8 text-brand" />
                استيراد كتاب منهجي عام
              </h1>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
                ارفع الكتاب أولًا، ثم راجع تقسيمه إلى وحدات ودروس قبل النشر. الذكاء الاصطناعي لا
                يؤلف محتوى المنهج، بل يولّد موارد تعلم فقط من محتوى رسمي معتمد.
              </p>
            </div>
            <Button variant="soft" onClick={() => void loadFoundations()}>
              <RefreshCw className="size-4" />
              تحديث البيانات
            </Button>
          </div>
        </section>

        <WizardSteps active={activeStep} />

        {(schemaWarning || lastError) && (
          <section className="rounded-[2rem] border border-warning/35 bg-warning/10 p-4 text-sm leading-7 text-warning">
            <div className="flex gap-3">
              <AlertTriangle className="mt-1 size-5 shrink-0" />
              <p>{lastError || schemaWarning}</p>
            </div>
          </section>
        )}

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-[2rem] border border-border bg-card p-5 shadow-panel">
            <h2 className="mb-4 flex items-center gap-2 text-xl font-extrabold">
              <Upload className="size-5 text-brand" />
              رفع كتاب جديد
            </h2>

            <div className="grid gap-4 lg:grid-cols-3">
              <SelectField label="الصف" value={gradeId} onChange={setGradeId}>
                <option value="">اختر الصف</option>
                {grades.map((grade) => (
                  <option key={grade.id} value={grade.id}>
                    {grade.name_ar}
                  </option>
                ))}
              </SelectField>

              <SelectField label="المسار/الفرع (اختياري)" value={trackId} onChange={setTrackId}>
                <option value="">بدون مسار</option>
                {gradeTracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.name_ar}
                  </option>
                ))}
              </SelectField>

              <div className="space-y-2">
                <Label>الفصل</Label>
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary/60 p-1.5">
                  {[1, 2].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setSemester(value as 1 | 2)}
                      className={`rounded-xl px-3 py-2 text-sm font-bold ${
                        semester === value ? "bg-card shadow-sm" : "text-muted-foreground"
                      }`}
                    >
                      {value === 1 ? "الأول" : "الثاني"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <Field
                label="المادة"
                value={subjectName}
                onChange={setSubjectName}
                placeholder="مثال: اللغة العربية"
                list="subject-suggestions"
              />
              <datalist id="subject-suggestions">
                {SUBJECT_SUGGESTIONS.map((subject) => (
                  <option key={subject} value={subject} />
                ))}
              </datalist>
              <Field
                label="عنوان الكتاب"
                value={bookTitle}
                onChange={setBookTitle}
                placeholder="مثال: لغتنا الجميلة - الجزء الأول"
              />
            </div>

            <div className="mt-4 rounded-2xl border border-dashed border-brand/30 bg-brand/5 p-4 text-sm font-semibold leading-7 text-brand">
              ارفع الكتاب أولًا، ثم راجع تقسيمه إلى وحدات ودروس قبل النشر.
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <Field label="الجزء (اختياري)" value={bookPart} onChange={setBookPart} />
              <Field label="السنة المنهجية (اختياري)" value={curriculumYear} onChange={setCurriculumYear} />
              <Field label="المصدر (اختياري)" value={sourceName} onChange={setSourceName} />
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <Label>وصف مختصر (اختياري)</Label>
                <Textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={4}
                />
              </div>
              <div className="space-y-2">
                <Label>ملاحظات للمراجعين (اختياري)</Label>
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={4}
                />
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
              <div className="space-y-2">
                <Label>ملف الكتاب</Label>
                <Input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
                  onChange={(event) => handleFileSelected(event.target.files?.[0] ?? null)}
                />
                <p className="text-xs leading-6 text-muted-foreground">
                  المطلوب عند الرفع: الصف، الفصل، المادة، عنوان الكتاب، والملف فقط. الوحدة والدرس
                  يُنشآن في خطوة المراجعة.
                </p>
              </div>
              <Button
                variant="premium"
                size="lg"
                onClick={() => void uploadBook()}
                disabled={!canUpload}
              >
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                رفع واستخراج
              </Button>
            </div>
          </div>

          <aside className="rounded-[2rem] border border-border bg-card p-5 shadow-panel">
            <h2 className="mb-4 flex items-center gap-2 text-xl font-extrabold">
              <FileText className="size-5 text-brand" />
              آخر الكتب المرفوعة
            </h2>
            <div className="space-y-3">
              {recentSources.map((source) => (
                <button
                  key={source.id}
                  type="button"
                  onClick={() => void loadReview(source.id)}
                  className="block w-full rounded-2xl border border-border bg-surface p-3 text-right transition hover:bg-secondary"
                >
                  <p className="line-clamp-1 font-bold">{source.file_name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {statusLabel(source.import_status)} · {source.page_count || 0} صفحة
                  </p>
                </button>
              ))}
              {recentSources.length === 0 && (
                <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                  لا توجد مصادر بعد.
                </p>
              )}
            </div>
          </aside>
        </section>

        {reviewReady && reviewSource && reviewBook && (
          <section className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
            <div className="rounded-[2rem] border border-border bg-card p-4 shadow-panel">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-xl font-extrabold">
                    <Eye className="size-5 text-brand" />
                    صفحات الكتاب
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    تُعرض النصوص المنظفة فقط للمراجعة. النص الخام لا يُنشر للطلاب.
                  </p>
                </div>
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold">
                  {visiblePages.length}/{reviewPages.length}
                </span>
              </div>

              <div className="max-h-[760px] space-y-3 overflow-auto pe-1">
                {reviewPages.map((page) => (
                  <article
                    key={page.pageNumber}
                    className={`rounded-2xl border p-3 ${
                      page.isDeleted ? "border-destructive/25 bg-destructive/5" : "border-border bg-surface"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-sm font-extrabold">
                        <input
                          type="checkbox"
                          checked={!page.isDeleted}
                          onChange={(event) =>
                            updatePage(page.pageNumber, { isDeleted: !event.target.checked })
                          }
                        />
                        صفحة {page.pageNumber}
                      </label>
                      <span className="text-[11px] font-bold text-muted-foreground">
                        {confidenceLabel(page.extractionConfidence)}
                      </span>
                    </div>
                    <div className="mb-2 grid gap-2">
                      <select
                        value={page.pageType ?? "unknown"}
                        onChange={(event) =>
                          updatePage(page.pageNumber, {
                            pageType: event.target.value as CurriculumPageType,
                          })
                        }
                        className="h-9 rounded-xl border border-border bg-background px-2 text-xs font-bold"
                      >
                        {PAGE_TYPES.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                      {(page.needsManualReview || page.extractionStatus === "needs_manual_review") && (
                        <p className="rounded-xl bg-warning/10 px-3 py-2 text-xs leading-6 text-warning">
                          هذه الصفحة تحتاج مراجعة قبل النشر بسبب ضعف جودة الاستخراج.
                        </p>
                      )}
                    </div>
                    {page.imageDataUrl && (
                      <img
                        src={page.imageDataUrl}
                        alt={`صفحة ${page.pageNumber}`}
                        className="mb-3 aspect-[3/4] w-full rounded-xl border border-border object-contain bg-background"
                      />
                    )}
                    <div className="mb-2 space-y-1">
                      <Label className="text-xs">محتوى الطالب النهائي لهذه الصفحة</Label>
                      <Textarea
                        value={page.studentFacingText ?? ""}
                        onChange={(event) =>
                          updatePage(page.pageNumber, { studentFacingText: event.target.value })
                        }
                        rows={3}
                        className="text-xs leading-6"
                        placeholder="اكتب نصًا واضحًا للطلاب، أو استخدم تحليل الصورة ثم راجعه."
                      />
                    </div>
                    <Textarea
                      value={page.cleanedText}
                      onChange={(event) =>
                        updatePage(page.pageNumber, { cleanedText: event.target.value })
                      }
                      rows={5}
                      className="text-xs leading-6"
                      placeholder="أضف أو صحح النص المنظف لهذه الصفحة..."
                    />
                  </article>
                ))}
              </div>
            </div>

            <div className="space-y-5">
              <section className="rounded-[2rem] border border-border bg-card p-5 shadow-panel">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-extrabold text-brand">
                      <Sparkles className="size-3.5" />
                      {subjectProfile.code} · {subjectProfile.unitLabel} / {subjectProfile.lessonLabel}
                    </div>
                    <h2 className="text-2xl font-extrabold">{reviewBook.title_ar}</h2>
                    <p className="mt-1 max-w-3xl text-sm leading-7 text-muted-foreground">
                      {subjectProfile.generationGuidance} {subjectProfile.youngerGradeGuidance}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="soft"
                      onClick={() => void interpretReviewPagesWithAi()}
                      disabled={interpretingPages}
                    >
                      {interpretingPages ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Sparkles className="size-4" />
                      )}
                      تحليل الصفحات بالذكاء
                    </Button>
                    <Button
                      variant="soft"
                      onClick={() =>
                        void saveReviewDraft().catch((error) =>
                          toast.error(arabicErrorMessage(error, "تعذّر حفظ مسودة المراجعة.")),
                        )
                      }
                    >
                      <Save className="size-4" />
                      حفظ المسودة
                    </Button>
                    <Button
                      variant="premium"
                      onClick={() => void approveCurriculum()}
                      disabled={approving}
                    >
                      {approving ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                      اعتماد المحتوى
                    </Button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-secondary/50 p-3 text-sm">
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="checkbox"
                      checked={publishAfterApproval}
                      onChange={(event) => setPublishAfterApproval(event.target.checked)}
                    />
                    نشر للطلاب بعد الاعتماد
                  </label>
                  {reviewBook.import_status === "approved" && (
                    <Button size="sm" variant="premium" onClick={() => void publishCurrentBook(true)}>
                      نشر الآن
                    </Button>
                  )}
                  {reviewBook.import_status === "published" && (
                    <Button size="sm" variant="soft" onClick={() => void publishCurrentBook(false)}>
                      إلغاء النشر
                    </Button>
                  )}
                  <span className="ms-auto text-xs font-bold text-muted-foreground">
                    {statusLabel(reviewBook.import_status)}
                  </span>
                </div>
              </section>

              <section className="space-y-4">
                {draftUnits.map((unit, unitIndex) => (
                  <article key={unit.id} className="rounded-[2rem] border border-border bg-card p-4 shadow-panel">
                    <div className="grid gap-3 lg:grid-cols-[1fr_150px_110px_110px]">
                      <Field
                        label={hierarchyLabels.unit}
                        value={unit.title}
                        onChange={(value) => updateUnit(unitIndex, { title: value })}
                      />
                      <SelectField
                        label="النوع"
                        value={unit.unitType}
                        onChange={(value) => updateUnit(unitIndex, { unitType: value as UnitType })}
                      >
                        {UNIT_TYPES.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </SelectField>
                      <NumberField
                        label="من صفحة"
                        value={unit.pageStart}
                        onChange={(value) => updateUnit(unitIndex, { pageStart: value })}
                      />
                      <NumberField
                        label="إلى صفحة"
                        value={unit.pageEnd}
                        onChange={(value) => updateUnit(unitIndex, { pageEnd: value })}
                      />
                    </div>

                    <div className="mt-4 space-y-3">
                      {unit.lessons.map((lesson, lessonIndex) => (
                        <div key={lesson.id} className="rounded-2xl border border-border bg-surface p-3">
                          <div className="grid gap-3 lg:grid-cols-[1fr_150px_100px_100px]">
                            <Field
                              label={hierarchyLabels.lesson}
                              value={lesson.title}
                              onChange={(value) =>
                                updateLesson(unitIndex, lessonIndex, { title: value })
                              }
                            />
                            <SelectField
                              label="النوع"
                              value={lesson.lessonType}
                              onChange={(value) =>
                                updateLesson(unitIndex, lessonIndex, {
                                  lessonType: value as LessonType,
                                })
                              }
                            >
                              {LESSON_TYPES.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </SelectField>
                            <NumberField
                              label="من"
                              value={lesson.pageStart}
                              onChange={(value) =>
                                updateLesson(unitIndex, lessonIndex, { pageStart: value })
                              }
                            />
                            <NumberField
                              label="إلى"
                              value={lesson.pageEnd}
                              onChange={(value) =>
                                updateLesson(unitIndex, lessonIndex, { pageEnd: value })
                              }
                            />
                          </div>

                          <div className="mt-3 grid gap-3 lg:grid-cols-3">
                            <SelectField
                              label="الصعوبة"
                              value={lesson.difficultyLevel}
                              onChange={(value) =>
                                updateLesson(unitIndex, lessonIndex, {
                                  difficultyLevel: value as "easy" | "medium" | "hard",
                                })
                              }
                            >
                              <option value="easy">سهل</option>
                              <option value="medium">متوسط</option>
                              <option value="hard">متقدم</option>
                            </SelectField>
                            <NumberField
                              label="المدة المتوقعة"
                              value={lesson.estimatedDurationMinutes}
                              onChange={(value) =>
                                updateLesson(unitIndex, lessonIndex, {
                                  estimatedDurationMinutes: value,
                                })
                              }
                            />
                            <div className="flex items-end gap-2">
                              <Button
                                type="button"
                                variant="soft"
                                size="sm"
                                onClick={() => splitLesson(unitIndex, lessonIndex)}
                              >
                                <Scissors className="size-3.5" />
                                تقسيم
                              </Button>
                              <Button
                                type="button"
                                variant="soft"
                                size="sm"
                                disabled={lessonIndex === 0}
                                onClick={() => mergeWithPreviousLesson(unitIndex, lessonIndex)}
                              >
                                دمج
                              </Button>
                            </div>
                          </div>

                          <div className="mt-3 grid gap-3 lg:grid-cols-2">
                            <div className="space-y-2">
                              <Label>نص يدوي إضافي</Label>
                              <Textarea
                                value={lesson.manualText}
                                onChange={(event) =>
                                  updateLesson(unitIndex, lessonIndex, {
                                    manualText: event.target.value,
                                  })
                                }
                                rows={4}
                                placeholder="استخدمه لتصحيح OCR أو إضافة نص من الكتاب يدويًا."
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>ملاحظات المعلم</Label>
                              <Textarea
                                value={lesson.teacherNotes}
                                onChange={(event) =>
                                  updateLesson(unitIndex, lessonIndex, {
                                    teacherNotes: event.target.value,
                                  })
                                }
                                rows={4}
                              />
                            </div>
                          </div>

                          {!buildLessonTextFromPages(
                            visiblePages,
                            lesson.pageStart,
                            lesson.pageEnd,
                            lesson.manualText,
                          ).trim() && (
                            <p className="mt-3 rounded-xl bg-warning/10 p-3 text-xs leading-6 text-warning">
                              هذا الدرس يعتمد على الصور فقط أو يحتاج نصًا يدويًا. أدوات AI ستعرض:
                              {` "${INSUFFICIENT_APPROVED_CONTENT_MESSAGE}"`}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 flex justify-end">
                      <Button type="button" variant="soft" onClick={() => addLesson(unitIndex)}>
                        <Plus className="size-4" />
                        إضافة {hierarchyLabels.lesson}
                      </Button>
                    </div>
                  </article>
                ))}

                <Button type="button" variant="soft" onClick={addUnit}>
                  <Plus className="size-4" />
                  إضافة {hierarchyLabels.unit}
                </Button>
              </section>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

function WizardSteps({ active }: { active: number }) {
  return (
    <section className="grid gap-2 rounded-[2rem] border border-border bg-card p-3 shadow-panel sm:grid-cols-4 lg:grid-cols-8">
      {WIZARD_STEPS.map((step, index) => (
        <div
          key={step}
          className={`rounded-2xl px-3 py-2 text-center text-xs font-extrabold leading-5 ${
            index <= active ? "bg-brand text-brand-foreground" : "bg-secondary text-muted-foreground"
          }`}
        >
          {step}
        </div>
      ))}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  list,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  list?: string;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        list={list}
      />
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input
        type="number"
        min={1}
        value={value}
        onChange={(event) => onChange(Math.max(1, Number(event.target.value) || 1))}
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold"
      >
        {children}
      </select>
    </div>
  );
}

function buildAssessmentQuestions(
  sources: Array<{
    lessonId: string;
    unitId: string;
    title: string;
    content: StructuredLessonContent;
  }>,
  scope: "lesson" | "unit" | "semester_exam",
) {
  const limit = scope === "lesson" ? 6 : scope === "unit" ? 10 : 16;
  const rows: Array<{
    prompt: string;
    questionType: string;
    options: string[];
    answerText: string;
    explanation: string;
    difficulty: "easy" | "medium" | "hard";
    lessonId: string;
    unitId: string;
    sourceReference: Record<string, string>;
  }> = [];

  for (const source of sources) {
    const content = source.content;
    const baseReference = {
      lesson_id: source.lessonId,
      unit_id: source.unitId,
      source_pages: content.sourcePages,
    };

    for (const question of [...content.practiceQuestions, ...content.reviewQuestions].slice(0, 4)) {
      rows.push({
        prompt: question,
        questionType: "short_answer",
        options: [],
        answerText: content.keyPoints[0] || content.explanation.slice(0, 220),
        explanation: `اعتمد في الإجابة على ${content.sourcePages}.`,
        difficulty: "medium",
        lessonId: source.lessonId,
        unitId: source.unitId,
        sourceReference: baseReference,
      });
    }

    for (const example of content.examples.slice(0, 2)) {
      rows.push({
        prompt: `اذكر مثالًا ورد في ${source.title}.`,
        questionType: "short_answer",
        options: [],
        answerText: example,
        explanation: `المثال مأخوذ من ${content.sourcePages}.`,
        difficulty: "easy",
        lessonId: source.lessonId,
        unitId: source.unitId,
        sourceReference: baseReference,
      });
    }

    for (const point of content.keyPoints.slice(0, 3)) {
      rows.push({
        prompt: `اشرح الفكرة الآتية بإيجاز: ${point}`,
        questionType: "short_answer",
        options: [],
        answerText: point,
        explanation: `هذه الفكرة من المحتوى المعتمد في ${content.sourcePages}.`,
        difficulty: scope === "semester_exam" ? "hard" : "medium",
        lessonId: source.lessonId,
        unitId: source.unitId,
        sourceReference: baseReference,
      });
    }
  }

  const unique = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const key = row.prompt.replace(/\s+/g, " ").trim();
    if (!unique.has(key) && row.prompt.trim() && row.answerText.trim()) unique.set(key, row);
  }
  return [...unique.values()].slice(0, limit);
}

function pageRowToReviewPage(row: BookPage): ReviewPage {
  return {
    id: row.id,
    pageNumber: row.page_number,
    rawText: row.raw_text,
    cleanedText: row.cleaned_text,
    imageDataUrl: row.image_data_url,
    extractionStatus: row.extraction_status as BookExtractionStatus,
    extractionConfidence: Number(row.extraction_confidence ?? 0),
    pageType: (row.page_type || "unknown") as CurriculumPageType,
    qualityFlags: jsonStringArray(row.quality_flags),
    needsManualReview: Boolean(row.needs_manual_review),
    aiInterpretedContent: jsonToPageUnderstanding(row.ai_interpreted_content),
    finalApprovedContent: row.final_approved_content,
    studentFacingText: row.student_facing_text,
    isDeleted: row.is_deleted,
  };
}

function structureToDraft(
  structure: CurriculumReviewStructure,
  pageCount: number,
): ReviewUnitDraft[] {
  return structure.units.map((unit) => ({
    id: unit.id || crypto.randomUUID(),
    title: unit.title,
    unitType: unit.unitType,
    pageStart: clampPage(unit.pageStart, pageCount),
    pageEnd: clampPage(unit.pageEnd, pageCount),
    lessons: unit.lessons.map((lesson) => ({
      id: lesson.id || crypto.randomUUID(),
      title: lesson.title,
      lessonType: lesson.lessonType,
      pageStart: clampPage(lesson.pageStart, pageCount),
      pageEnd: clampPage(lesson.pageEnd, pageCount),
      manualText: "",
      teacherNotes: "",
      difficultyLevel: "medium",
      estimatedDurationMinutes: 30,
    })),
  }));
}

function draftToStructure(units: ReviewUnitDraft[]): CurriculumReviewStructure {
  return {
    profile: "general",
    unitLabel: "الوحدة/الفصل",
    lessonLabel: "الدرس/الموضوع",
    units: units.map((unit) => ({
      id: unit.id,
      title: unit.title,
      unitType: unit.unitType,
      pageStart: unit.pageStart,
      pageEnd: unit.pageEnd,
      confidence: 1,
      lessons: unit.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        lessonType: lesson.lessonType,
        pageStart: lesson.pageStart,
        pageEnd: lesson.pageEnd,
        confidence: 1,
      })),
    })),
  };
}

function jsonToReviewStructure(value: Json): CurriculumReviewStructure | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const maybe = value as unknown as Partial<CurriculumReviewStructure>;
  if (!Array.isArray(maybe.units)) return null;
  return maybe as CurriculumReviewStructure;
}

function jsonStringArray(value: Json): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function jsonToPageUnderstanding(value: Json): CurriculumPageUnderstanding | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const maybe = value as Partial<CurriculumPageUnderstanding>;
  if (!maybe.page_type) return null;
  return {
    page_type: maybe.page_type,
    unit_title: maybe.unit_title ?? "",
    lesson_title: maybe.lesson_title ?? "",
    student_explanation: maybe.student_explanation ?? "",
    examples: Array.isArray(maybe.examples) ? maybe.examples.filter(Boolean) : [],
    activities: Array.isArray(maybe.activities) ? maybe.activities.filter(Boolean) : [],
    questions: Array.isArray(maybe.questions) ? maybe.questions.filter(Boolean) : [],
    exercises: Array.isArray(maybe.exercises) ? maybe.exercises.filter(Boolean) : [],
    visual_meaning: maybe.visual_meaning ?? "",
    student_instructions: Array.isArray(maybe.student_instructions)
      ? maybe.student_instructions.filter(Boolean)
      : [],
    teacher_notes: maybe.teacher_notes ?? "",
    needs_review: Boolean(maybe.needs_review),
  };
}

function sourceReference(sourceFileId: string, pageStart: number, pageEnd: number): Json {
  return [{ source_file_id: sourceFileId, page_start: pageStart, page_end: pageEnd }] as unknown as Json;
}

function pagesForRange(pages: ReviewPage[], pageStart: number, pageEnd: number) {
  return pages.filter((page) => page.pageNumber >= pageStart && page.pageNumber <= pageEnd);
}

function summarizeForLesson(text: string, pages: ReviewPage[]) {
  const firstLine = text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 20);
  if (firstLine) return firstLine.slice(0, 220);
  if (pages.some((page) => page.imageDataUrl)) return "درس بصري مرتبط بصور صفحات الكتاب الرسمي.";
  return "";
}

function averageConfidence(pages: ExtractedBookPage[]) {
  if (pages.length === 0) return 0;
  return Number(
    (pages.reduce((sum, page) => sum + page.extractionConfidence, 0) / pages.length).toFixed(2),
  );
}

function confidenceLabel(value: number) {
  if (value >= 0.8) return "ثقة عالية";
  if (value >= 0.45) return "ثقة متوسطة";
  return "تحتاج مراجعة";
}

function clampPage(value: number, pageCount: number) {
  return Math.max(1, Math.min(value || 1, Math.max(pageCount, 1)));
}

function validateBookFile(file: File): string {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension = SUPPORTED_BOOK_EXTENSIONS.some((extension) =>
    lowerName.endsWith(extension),
  );
  const hasAllowedMimeType = !file.type || SUPPORTED_BOOK_MIME_TYPES.has(file.type);

  if (!hasAllowedExtension || !hasAllowedMimeType) {
    return "صيغة الملف غير مدعومة. ارفع PDF أو Word أو نصًا أو صورة واضحة للكتاب.";
  }
  if (file.size <= 0) {
    return "ملف الكتاب فارغ. اختر ملفًا صحيحًا من المصدر الرسمي.";
  }
  if (file.size > MAX_BOOK_UPLOAD_BYTES) {
    return "حجم الملف أكبر من الحد المسموح (50MB). قلّل الحجم أو ارفع نسخة مضغوطة.";
  }
  return "";
}

function statusLabel(status: string): string {
  return IMPORT_STATUS_LABELS[(status as CurriculumImportStatus) || "uploaded"] ?? status;
}

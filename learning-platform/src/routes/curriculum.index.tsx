import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { PointsWidget } from "@/components/PointsWidget";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import {
  callAi,
  generateAudioScript,
  generateFlashcards,
  generateMindMap,
  generateQuizQuestions,
  generateSummary,
  type MindMapNode,
} from "@/lib/ai";
import { getArabicHierarchyLabels } from "@/lib/curriculum";
import { INSUFFICIENT_CONTENT_MESSAGE, awardPoints, runPointGatedAi } from "@/lib/points";
import { offlineDb } from "@/offline/db";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  GraduationCap,
  Headphones,
  Layers,
  Loader2,
  MessageSquare,
  Network,
  Sparkles,
  Wand2,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";

type Grade = Tables<"curriculum_grades">;
type Track = Tables<"curriculum_tracks">;
type Subject = Tables<"curriculum_subjects">;
type Book = Tables<"curriculum_books">;
type Unit = Tables<"curriculum_units">;
type CurriculumLesson = Tables<"curriculum_lessons">;
type LessonPart = Tables<"lesson_parts">;
type BookPage = Tables<"curriculum_book_pages">;

type StudioTab =
  | "summary"
  | "explain"
  | "cards"
  | "mindmap"
  | "practice"
  | "revision"
  | "question"
  | "audio";

type Flashcard = {
  front: string;
  back: string;
  hint: string;
};

type PracticeQuestion = {
  prompt: string;
  options: string[];
  correct_option: number;
  explanation: string;
};

const AI_TABS: Array<{
  id: StudioTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: "summary", label: "ملخص", icon: FileText },
  { id: "explain", label: "شرح", icon: Wand2 },
  { id: "cards", label: "بطاقات", icon: Layers },
  { id: "mindmap", label: "خريطة", icon: Network },
  { id: "practice", label: "تدريب", icon: ClipboardList },
  { id: "revision", label: "مراجعة", icon: CheckCircle2 },
  { id: "question", label: "اسأل", icon: MessageSquare },
  { id: "audio", label: "صوتي", icon: Headphones },
];

export const Route = createFileRoute("/curriculum/")({
  head: () => ({
    meta: [
      { title: "المنهاج الرسمي — منصة التعلم" },
      {
        name: "description",
        content:
          "تصفح المنهاج الرسمي حسب الصف والفصل والمادة، مع حفظ الدروس واستخدام أدوات AI بالنقاط من المحتوى الرسمي فقط.",
      },
    ],
  }),
  component: CurriculumPage,
});

function CurriculumPage() {
  const { user, role, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [grades, setGrades] = useState<Grade[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [lessons, setLessons] = useState<CurriculumLesson[]>([]);
  const [parts, setParts] = useState<LessonPart[]>([]);
  const [lessonPages, setLessonPages] = useState<BookPage[]>([]);
  const [gradeId, setGradeId] = useState("");
  const [trackId, setTrackId] = useState("");
  const [semester, setSemester] = useState<1 | 2>(1);
  const [subjectId, setSubjectId] = useState("");
  const [bookId, setBookId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [loading, setLoading] = useState(true);
  const [pathLoading, setPathLoading] = useState(false);
  const [fromCache, setFromCache] = useState(false);
  const [completingLesson, setCompletingLesson] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate({ to: "/auth", search: { redirect: "/curriculum" } });
    }
  }, [authLoading, navigate, user]);

  useEffect(() => {
    if (!user) return;
    void loadFoundations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    setSubjectId("");
    setBookId("");
    setUnitId("");
    setLessonId("");
    setBooks([]);
    setUnits([]);
    setLessons([]);
    setParts([]);
    setLessonPages([]);
    if (gradeId) void loadSubjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gradeId, trackId, semester]);

  useEffect(() => {
    setBookId("");
    setUnitId("");
    setLessonId("");
    setUnits([]);
    setLessons([]);
    setParts([]);
    setLessonPages([]);
    if (subjectId) void loadBooks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);

  useEffect(() => {
    setUnitId("");
    setLessonId("");
    setLessons([]);
    setParts([]);
    setLessonPages([]);
    if (bookId) void loadUnits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  useEffect(() => {
    setLessonId("");
    setParts([]);
    setLessonPages([]);
    if (unitId) void loadLessons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId]);

  useEffect(() => {
    if (lessonId) void loadParts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  const selectedGrade = useMemo(
    () => grades.find((grade) => grade.id === gradeId) ?? null,
    [gradeId, grades],
  );
  const gradeTracks = useMemo(
    () => tracks.filter((track) => track.grade_id === gradeId),
    [gradeId, tracks],
  );
  const selectedLesson = useMemo(
    () => lessons.find((lesson) => lesson.id === lessonId) ?? null,
    [lessonId, lessons],
  );

  useEffect(() => {
    if (selectedLesson) void loadLessonPages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLesson?.id]);

  const selectedSubject = useMemo(
    () => subjects.find((subject) => subject.id === subjectId) ?? null,
    [subjectId, subjects],
  );
  const selectedBook = useMemo(
    () => books.find((book) => book.id === bookId) ?? null,
    [bookId, books],
  );
  const selectedUnit = useMemo(
    () => units.find((unit) => unit.id === unitId) ?? null,
    [unitId, units],
  );
  const hierarchyLabels = useMemo(
    () => getArabicHierarchyLabels(selectedSubject?.name_ar ?? "", selectedGrade?.name_ar ?? ""),
    [selectedGrade?.name_ar, selectedSubject?.name_ar],
  );
  const lessonText = useMemo(
    () => parts.map((part) => `${part.title_ar}\n${part.content_text}`).join("\n\n"),
    [parts],
  );

  async function loadFoundations() {
    setLoading(true);
    setFromCache(false);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const [
        { data: profile },
        { data: gradeRows, error: gradeError },
        { data: trackRows, error: trackError },
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("student_grade_id, student_track_id, student_semester")
          .eq("user_id", user!.id)
          .maybeSingle(),
        supabase.from("curriculum_grades").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("curriculum_tracks").select("*").eq("is_active", true).order("sort_order"),
      ]);
      if (gradeError) throw gradeError;
      if (trackError) throw trackError;

      const now = new Date().toISOString();
      const nextGrades = gradeRows ?? [];
      const nextTracks = trackRows ?? [];
      setGrades(nextGrades);
      setTracks(nextTracks);
      await offlineDb.curriculumGrades.bulkPut(
        nextGrades.map((grade) => ({
          id: grade.id,
          code: grade.code,
          nameAr: grade.name_ar,
          sortOrder: grade.sort_order,
          downloadedAt: now,
        })),
      );
      await offlineDb.curriculumTracks.bulkPut(
        nextTracks.map((track) => ({
          id: track.id,
          gradeId: track.grade_id,
          code: track.code,
          nameAr: track.name_ar,
          sortOrder: track.sort_order,
          downloadedAt: now,
        })),
      );

      const profileGrade = profile?.student_grade_id ?? "";
      const nextGradeId = gradeId || profileGrade || nextGrades[0]?.id || "";
      setGradeId(nextGradeId);
      setTrackId(profile?.student_track_id ?? "");
      setSemester((profile?.student_semester as 1 | 2 | null) ?? 1);
    } catch {
      const [cachedGrades, cachedTracks] = await Promise.all([
        offlineDb.curriculumGrades.orderBy("sortOrder").toArray(),
        offlineDb.curriculumTracks.orderBy("sortOrder").toArray(),
      ]);
      setGrades(
        cachedGrades.map((grade) => ({
          id: grade.id,
          code: grade.code,
          name_ar: grade.nameAr,
          sort_order: grade.sortOrder,
          is_active: true,
          created_at: grade.downloadedAt,
        })),
      );
      setTracks(
        cachedTracks.map((track) => ({
          id: track.id,
          grade_id: track.gradeId,
          code: track.code,
          name_ar: track.nameAr,
          sort_order: track.sortOrder,
          is_active: true,
          created_at: track.downloadedAt,
        })),
      );
      if (!gradeId && cachedGrades[0]) setGradeId(cachedGrades[0].id);
      setFromCache(true);
    } finally {
      setLoading(false);
    }
  }

  async function loadSubjects() {
    setPathLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      let query = supabase
        .from("curriculum_subjects")
        .select("*")
        .eq("grade_id", gradeId)
        .eq("semester", semester)
        .eq("is_active", true)
        .order("sort_order");
      query = trackId ? query.eq("track_id", trackId) : query.is("track_id", null);
      const { data, error } = await query;
      if (error) throw error;
      const now = new Date().toISOString();
      setSubjects(data ?? []);
      await offlineDb.curriculumSubjects.bulkPut(
        (data ?? []).map((subject) => ({
          id: subject.id,
          gradeId: subject.grade_id,
          trackId: subject.track_id ?? undefined,
          semester: subject.semester,
          nameAr: subject.name_ar,
          sortOrder: subject.sort_order,
          downloadedAt: now,
        })),
      );
    } catch {
      const cached = await offlineDb.curriculumSubjects
        .where("gradeId")
        .equals(gradeId)
        .filter(
          (subject) =>
            subject.semester === semester &&
            (trackId ? subject.trackId === trackId : !subject.trackId),
        )
        .sortBy("sortOrder");
      setSubjects(
        cached.map((subject) => ({
          id: subject.id,
          grade_id: subject.gradeId,
          track_id: subject.trackId ?? null,
          semester: subject.semester,
          code: null,
          name_ar: subject.nameAr,
          sort_order: subject.sortOrder,
          is_active: true,
          created_at: subject.downloadedAt,
          updated_at: subject.downloadedAt,
        })),
      );
      setFromCache(true);
    } finally {
      setPathLoading(false);
    }
  }

  async function loadBooks() {
    setPathLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("curriculum_books")
        .select("*")
        .eq("subject_id", subjectId)
        .eq("is_published", true)
        .order("sort_order");
      if (error) throw error;
      const now = new Date().toISOString();
      setBooks(data ?? []);
      await offlineDb.curriculumBooks.bulkPut(
        (data ?? []).map((book) => ({
          id: book.id,
          subjectId: book.subject_id,
          titleAr: book.title_ar,
          sortOrder: book.sort_order,
          importStatus: book.import_status,
          downloadedAt: now,
        })),
      );
    } catch {
      const cached = await offlineDb.curriculumBooks
        .where("subjectId")
        .equals(subjectId)
        .sortBy("sortOrder");
      setBooks(
        cached.map((book) => ({
          id: book.id,
          subject_id: book.subjectId,
          source_file_id: null,
          title_ar: book.titleAr,
          description: "",
          source_name: "",
          notes: "",
          curriculum_year: "",
          book_part: "",
          import_status: book.importStatus ?? "published",
          review_structure: {},
          unit_type: "unit",
          lesson_type: "lesson",
          approved_by: null,
          approved_at: null,
          published_at: null,
          sort_order: book.sortOrder,
          is_published: true,
          created_at: book.downloadedAt,
          updated_at: book.downloadedAt,
        })),
      );
      setFromCache(true);
    } finally {
      setPathLoading(false);
    }
  }

  async function loadUnits() {
    setPathLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("curriculum_units")
        .select("*")
        .eq("book_id", bookId)
        .order("sort_order");
      if (error) throw error;
      const now = new Date().toISOString();
      setUnits(data ?? []);
      await offlineDb.curriculumUnits.bulkPut(
        (data ?? []).map((unit) => ({
          id: unit.id,
          bookId: unit.book_id,
          titleAr: unit.title_ar,
          unitType: unit.unit_type,
          pageStart: unit.page_start,
          pageEnd: unit.page_end,
          sortOrder: unit.sort_order,
          downloadedAt: now,
        })),
      );
    } catch {
      const cached = await offlineDb.curriculumUnits
        .where("bookId")
        .equals(bookId)
        .sortBy("sortOrder");
      setUnits(
        cached.map((unit) => ({
          id: unit.id,
          book_id: unit.bookId,
          source_file_id: null,
          title_ar: unit.titleAr,
          unit_type: unit.unitType ?? "unit",
          page_start: unit.pageStart ?? null,
          page_end: unit.pageEnd ?? null,
          source_references: [],
          is_approved: true,
          approved_at: null,
          sort_order: unit.sortOrder,
          created_at: unit.downloadedAt,
          updated_at: unit.downloadedAt,
        })),
      );
      setFromCache(true);
    } finally {
      setPathLoading(false);
    }
  }

  async function loadLessons() {
    setPathLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("curriculum_lessons")
        .select("*")
        .eq("unit_id", unitId)
        .eq("is_published", true)
        .order("sort_order");
      if (error) throw error;
      const now = new Date().toISOString();
      setLessons(data ?? []);
      await offlineDb.curriculumLessons.bulkPut(
        (data ?? []).map((lesson) => ({
          id: lesson.id,
          unitId: lesson.unit_id,
          sourceFileId: lesson.source_file_id,
          titleAr: lesson.title_ar,
          lessonType: lesson.lesson_type,
          summary: lesson.summary,
          studentIntro: lesson.student_intro,
          sourceQualityStatus: lesson.source_quality_status,
          keyPoints: Array.isArray(lesson.key_points) ? lesson.key_points : [],
          pageStart: lesson.page_start,
          pageEnd: lesson.page_end,
          isApproved: lesson.is_approved,
          sortOrder: lesson.sort_order,
          downloadedAt: now,
        })),
      );
    } catch {
      const cached = await offlineDb.curriculumLessons
        .where("unitId")
        .equals(unitId)
        .sortBy("sortOrder");
      setLessons(
        cached.map((lesson) => ({
          id: lesson.id,
          unit_id: lesson.unitId,
          source_file_id: lesson.sourceFileId ?? null,
          title_ar: lesson.titleAr,
          lesson_type: lesson.lessonType ?? "lesson",
          summary: lesson.summary,
          student_intro: lesson.studentIntro ?? "",
          student_explanation: "",
          key_points: (lesson.keyPoints ?? []) as Json,
          common_mistakes: [] as Json,
          revision_text: "",
          classified_content: {} as Json,
          source_quality_status: lesson.sourceQualityStatus ?? "ready",
          quality_flags: [] as Json,
          page_start: lesson.pageStart ?? null,
          page_end: lesson.pageEnd ?? null,
          cleaned_explanation_text: "",
          examples: [],
          exercises: [],
          activities: [],
          assets: [],
          teacher_notes: "",
          source_references: [],
          difficulty_level: "medium",
          estimated_duration_minutes: 30,
          is_approved: lesson.isApproved ?? true,
          approved_at: null,
          sort_order: lesson.sortOrder,
          is_published: true,
          created_at: lesson.downloadedAt,
          updated_at: lesson.downloadedAt,
        })),
      );
      setFromCache(true);
    } finally {
      setPathLoading(false);
    }
  }

  async function loadParts() {
    setPathLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("lesson_parts")
        .select("*")
        .eq("lesson_id", lessonId)
        .order("sort_order");
      if (error) throw error;
      const now = new Date().toISOString();
      setParts(data ?? []);
      await offlineDb.lessonParts.bulkPut(
        (data ?? []).map((part) => ({
          id: part.id,
          lessonId: part.lesson_id,
          titleAr: part.title_ar,
          contentText: part.content_text,
          pageStart: part.page_start,
          pageEnd: part.page_end,
          images: Array.isArray(part.images) ? part.images : [],
          sortOrder: part.sort_order,
          wordCount: part.word_count,
          downloadedAt: now,
        })),
      );
    } catch {
      const cached = await offlineDb.lessonParts
        .where("lessonId")
        .equals(lessonId)
        .sortBy("sortOrder");
      setParts(
        cached.map((part) => ({
          id: part.id,
          lesson_id: part.lessonId,
          source_file_id: null,
          title_ar: part.titleAr,
          content_text: part.contentText,
          chunk_index: part.sortOrder,
          page_start: part.pageStart ?? null,
          page_end: part.pageEnd ?? null,
          images: (part.images ?? []) as Json,
          examples: [],
          exercises: [],
          activities: [],
          source_references: [],
          sort_order: part.sortOrder,
          word_count: part.wordCount,
          created_at: part.downloadedAt,
          updated_at: part.downloadedAt,
        })),
      );
      setFromCache(true);
    } finally {
      setPathLoading(false);
    }
  }

  async function loadLessonPages() {
    if (!selectedLesson?.source_file_id || !selectedLesson.page_start || !selectedLesson.page_end) {
      setLessonPages([]);
      return;
    }
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("curriculum_book_pages")
        .select("*")
        .eq("source_file_id", selectedLesson.source_file_id)
        .eq("is_deleted", false)
        .gte("page_number", selectedLesson.page_start)
        .lte("page_number", selectedLesson.page_end)
        .order("page_number");
      if (error) throw error;
      const rows = data ?? [];
      setLessonPages(rows);
      const now = new Date().toISOString();
      await offlineDb.curriculumPages.bulkPut(
        rows.map((page) => ({
          id: page.id,
          sourceFileId: page.source_file_id,
          bookId: page.book_id,
          pageNumber: page.page_number,
          cleanedText: page.cleaned_text,
          studentFacingText: page.student_facing_text,
          imageDataUrl: page.image_data_url,
          extractionStatus: page.extraction_status,
          pageType: page.page_type,
          needsManualReview: page.needs_manual_review,
          isDeleted: page.is_deleted,
          downloadedAt: now,
        })),
      );
    } catch {
      const cached = await offlineDb.curriculumPages
        .where("sourceFileId")
        .equals(selectedLesson.source_file_id)
        .filter(
          (page) =>
            !page.isDeleted &&
            page.pageNumber >= (selectedLesson.page_start ?? 1) &&
            page.pageNumber <= (selectedLesson.page_end ?? 1),
        )
        .sortBy("pageNumber");
      setLessonPages(
        cached.map((page) => ({
          id: page.id,
          source_file_id: page.sourceFileId,
          book_id: page.bookId ?? null,
          page_number: page.pageNumber,
          raw_text: "",
          cleaned_text: page.cleanedText,
          student_facing_text: page.studentFacingText ?? "",
          page_type: page.pageType ?? "unknown",
          quality_flags: [],
          needs_manual_review: page.needsManualReview ?? false,
          ai_interpreted_content: {},
          final_approved_content: {},
          image_data_url: page.imageDataUrl ?? null,
          image_storage_path: null,
          extraction_status: page.extractionStatus,
          extraction_confidence: 0,
          is_deleted: page.isDeleted,
          created_at: page.downloadedAt,
          updated_at: page.downloadedAt,
        })),
      );
      setFromCache(true);
    }
  }

  async function saveLessonOffline() {
    if (!selectedLesson || parts.length === 0) return;
    const now = new Date().toISOString();
    await offlineDb.curriculumLessons.put({
      id: selectedLesson.id,
      unitId: selectedLesson.unit_id,
      sourceFileId: selectedLesson.source_file_id,
      titleAr: selectedLesson.title_ar,
      lessonType: selectedLesson.lesson_type,
      summary: selectedLesson.summary,
      studentIntro: selectedLesson.student_intro,
      sourceQualityStatus: selectedLesson.source_quality_status,
      keyPoints: Array.isArray(selectedLesson.key_points) ? selectedLesson.key_points : [],
      pageStart: selectedLesson.page_start,
      pageEnd: selectedLesson.page_end,
      isApproved: selectedLesson.is_approved,
      sortOrder: selectedLesson.sort_order,
      downloadedAt: now,
    });
    await offlineDb.lessonParts.bulkPut(
      parts.map((part) => ({
        id: part.id,
        lessonId: part.lesson_id,
        titleAr: part.title_ar,
        contentText: part.content_text,
        pageStart: part.page_start,
        pageEnd: part.page_end,
        images: Array.isArray(part.images) ? part.images : [],
        sortOrder: part.sort_order,
        wordCount: part.word_count,
        downloadedAt: now,
      })),
    );
    await offlineDb.curriculumPages.bulkPut(
      lessonPages.map((page) => ({
        id: page.id,
        sourceFileId: page.source_file_id,
        bookId: page.book_id,
        pageNumber: page.page_number,
        cleanedText: page.cleaned_text,
        studentFacingText: page.student_facing_text,
        imageDataUrl: page.image_data_url,
        extractionStatus: page.extraction_status,
        pageType: page.page_type,
        needsManualReview: page.needs_manual_review,
        isDeleted: page.is_deleted,
        downloadedAt: now,
      })),
    );
    toast.success("تم حفظ الدرس وأجزائه للعمل دون إنترنت.");
  }

  async function completeLesson() {
    if (!selectedLesson || !user) return;
    setCompletingLesson(true);
    try {
      const result = await awardPoints({
        actionType: "lesson_completed",
        reason: "إكمال درس من المنهاج الرسمي",
        relatedCurriculumLessonId: selectedLesson.id,
        idempotencyKey: `curriculum-lesson-completed:${user.id}:${selectedLesson.id}`,
      });
      if (result.awarded && result.points_change > 0) {
        toast.success(`+${result.points_change} نقاط لإكمال الدرس`);
      } else {
        toast.info("تم تسجيل الدرس سابقًا، لذلك لم تُضاف نقاط جديدة.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تسجيل إكمال الدرس.");
    } finally {
      setCompletingLesson(false);
    }
  }

  if (authLoading || !user || loading) {
    return (
      <main className="flex flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </main>
    );
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <section className="rounded-[2rem] border border-border bg-card p-5 shadow-soft sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="flex items-center gap-2 text-3xl font-extrabold sm:text-4xl">
                  <GraduationCap className="size-8 text-brand" />
                  المنهاج الرسمي
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
                  اختر الصف والفصل والمادة، ثم افتح الكتاب والوحدة والدرس. أدوات AI هنا تعتمد على
                  المحتوى الرسمي المرفوع فقط، وتُحفظ النتائج في مكتبتك للمراجعة دون إنترنت.
                </p>
              </div>
              {(role === "admin" || role === "teacher") && (
                <Link to="/curriculum/admin">
                  <Button variant="premium">إدارة المنهاج</Button>
                </Link>
              )}
            </div>
            {fromCache && (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-warning/40 bg-warning/10 px-4 py-2 text-sm font-semibold text-warning">
                <WifiOff className="size-4" />
                يتم عرض بيانات محفوظة محليًا.
              </div>
            )}
          </section>

          <section className="rounded-3xl border border-border bg-card p-4 shadow-panel">
            <div className="grid gap-3 lg:grid-cols-[1.2fr_0.8fr_0.7fr]">
              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground">الصف</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                  {grades.map((grade) => (
                    <button
                      key={grade.id}
                      type="button"
                      onClick={() => {
                        setGradeId(grade.id);
                        setTrackId("");
                      }}
                      className={`rounded-2xl border px-3 py-2 text-sm font-bold transition ${
                        gradeId === grade.id
                          ? "border-brand bg-brand/10 text-brand"
                          : "border-border bg-surface hover:bg-secondary"
                      }`}
                    >
                      {grade.name_ar}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground">المسار</p>
                {gradeTracks.length > 0 ? (
                  <select
                    value={trackId}
                    onChange={(event) => setTrackId(event.target.value)}
                    className="h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm font-bold"
                  >
                    <option value="">اختر المسار</option>
                    {gradeTracks.map((track) => (
                      <option key={track.id} value={track.id}>
                        {track.name_ar}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex h-11 items-center rounded-2xl bg-secondary/60 px-3 text-sm font-bold text-muted-foreground">
                    لا يحتاج هذا الصف لمسار
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground">الفصل</p>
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
                      الفصل {value === 1 ? "الأول" : "الثاني"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <PathColumn
              icon={BookOpen}
              title="المواد"
              empty={
                selectedGrade && gradeTracks.length > 0 && !trackId
                  ? "اختر المسار أولًا."
                  : "لا توجد مواد منشورة لهذا الاختيار."
              }
              items={subjects.map((subject) => ({ id: subject.id, label: subject.name_ar }))}
              activeId={subjectId}
              onPick={setSubjectId}
            />
            <PathColumn
              icon={Layers}
              title="الكتب"
              empty="اختر مادة لعرض الكتب."
              items={books.map((book) => ({ id: book.id, label: book.title_ar }))}
              activeId={bookId}
              onPick={setBookId}
            />
            <PathColumn
              icon={Network}
              title={hierarchyLabels.unit}
              empty={`اختر كتابًا لعرض ${hierarchyLabels.unit}.`}
              items={units.map((unit) => ({ id: unit.id, label: unit.title_ar }))}
              activeId={unitId}
              onPick={setUnitId}
            />
          </section>

          <section className="rounded-3xl border border-border bg-card p-4 shadow-panel">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-xl font-extrabold">
                <FileText className="size-5 text-brand" />
                {hierarchyLabels.lesson}
              </h2>
              {pathLoading && <Loader2 className="size-4 animate-spin text-primary" />}
            </div>
            {lessons.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                اختر {hierarchyLabels.unit} لعرض {hierarchyLabels.lesson} المنشورة.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {lessons.map((lesson, index) => (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setLessonId(lesson.id)}
                    className={`rounded-2xl border p-4 text-right transition ${
                      lessonId === lesson.id
                        ? "border-brand bg-brand/10"
                        : "border-border bg-surface hover:bg-secondary/60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary font-extrabold">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-extrabold">{lesson.title_ar}</p>
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {lesson.summary || "درس من المنهاج الرسمي."}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {selectedLesson && (
            <section className="rounded-[2rem] border border-border bg-card p-5 shadow-soft sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-extrabold">{selectedLesson.title_ar}</h2>
                  <p className="mt-1 text-sm leading-7 text-muted-foreground">
                    {selectedLesson.summary ||
                      "محتوى الدرس مقسّم إلى أجزاء قابلة للحفظ دون إنترنت."}
                  </p>
                  {selectedLesson.source_quality_status === "needs_review" && (
                    <p className="mt-3 rounded-2xl bg-warning/10 px-4 py-2 text-sm font-semibold text-warning">
                      هذا الدرس يحتاج مراجعة قبل النشر بسبب ضعف جودة الاستخراج.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="soft"
                    onClick={() => void saveLessonOffline()}
                    disabled={parts.length === 0}
                  >
                    <Download className="size-4" />
                    حفظ دون إنترنت
                  </Button>
                  <Button
                    variant="premium"
                    onClick={() => void completeLesson()}
                    disabled={completingLesson}
                  >
                    {completingLesson ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-4" />
                    )}
                    إكمال الدرس
                  </Button>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                {lessonPages.some((page) => page.image_data_url) && (
                  <div className="rounded-3xl border border-border bg-surface p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h3 className="font-extrabold">صور صفحات الدرس</h3>
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
                        الصفحات {selectedLesson.page_start} - {selectedLesson.page_end}
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {lessonPages
                        .filter((page) => page.image_data_url)
                        .map((page) => (
                          <figure
                            key={page.id}
                            className="rounded-2xl border border-border bg-background p-2"
                          >
                            <img
                              src={page.image_data_url ?? ""}
                              alt={`صفحة ${page.page_number}`}
                              className="aspect-[3/4] w-full rounded-xl object-contain"
                            />
                            <figcaption className="mt-2 text-center text-xs font-bold text-muted-foreground">
                              صفحة {page.page_number}
                            </figcaption>
                          </figure>
                        ))}
                    </div>
                  </div>
                )}

                {parts.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    لا توجد أجزاء منشورة لهذا الدرس بعد.
                  </p>
                ) : (
                  parts.map((part, index) => (
                    <article
                      key={part.id}
                      className="rounded-3xl border border-border bg-surface p-4 sm:p-5"
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="flex items-center gap-2 font-extrabold">
                          <CheckCircle2 className="size-4 text-success" />
                          {part.title_ar || `الجزء ${index + 1}`}
                        </h3>
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-muted-foreground">
                          {part.word_count} كلمة
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-base leading-9">{part.content_text}</p>
                    </article>
                  ))
                )}
              </div>
            </section>
          )}

          {selectedLesson && (
            <CurriculumAiStudio lesson={selectedLesson} parts={parts} lessonText={lessonText} />
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <PointsWidget />
          <div className="rounded-3xl border border-border bg-card p-4 shadow-panel">
            <p className="text-sm font-extrabold">مسار التعلم الحالي</p>
            <div className="mt-3 space-y-2 text-sm text-muted-foreground">
              <PathLine label="الصف" value={selectedGrade?.name_ar} />
              <PathLine
                label="المسار"
                value={gradeTracks.find((track) => track.id === trackId)?.name_ar}
              />
              <PathLine label="الفصل" value={`الفصل ${semester}`} />
              <PathLine label="المادة" value={selectedSubject?.name_ar} />
              <PathLine label="الكتاب" value={selectedBook?.title_ar} />
              <PathLine label={hierarchyLabels.unit} value={selectedUnit?.title_ar} />
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}

function CurriculumAiStudio({
  lesson,
  parts,
  lessonText,
}: {
  lesson: CurriculumLesson;
  parts: LessonPart[];
  lessonText: string;
}) {
  const { user, role } = useAuth();
  const [tab, setTab] = useState<StudioTab>("summary");
  const [loadingFeature, setLoadingFeature] = useState(false);
  const [textOutput, setTextOutput] = useState("");
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [mindMap, setMindMap] = useState<{ root: MindMapNode } | null>(null);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [chatQuestion, setChatQuestion] = useState("");
  const sourcePages =
    lesson.page_start && lesson.page_end ? `صفحات ${lesson.page_start}-${lesson.page_end}` : "";
  const sourcePagesJson =
    lesson.page_start && lesson.page_end
      ? ([{ page_start: lesson.page_start, page_end: lesson.page_end }] as Json)
      : ([] as Json);

  useEffect(() => {
    setTextOutput("");
    setCards([]);
    setCardIndex(0);
    setCardFlipped(false);
    setMindMap(null);
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);
    setChatQuestion("");
  }, [lesson.id]);

  async function generateCurrent() {
    if (!user) return;
    if (!hasEnoughContent(lessonText)) {
      toast.error(INSUFFICIENT_CONTENT_MESSAGE);
      return;
    }

    setLoadingFeature(true);
    try {
      if (tab === "summary") {
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "lesson_summary",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: () => generateSummary(lessonText, "medium", { sourcePages }),
          toOutputText: (next) =>
            `${next.summary}\n\n${next.key_points.map((point) => `• ${point}`).join("\n")}`,
          toOutputJson: (next) => next as unknown as Json,
        });
        setTextOutput(
          `${result.summary}\n\n${result.key_points.map((point) => `• ${point}`).join("\n")}`,
        );
        showAiSuccess(deducted);
      }

      if (tab === "explain") {
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "simple_explanation",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: async () => {
            const response = await callAi({
              system:
                "أنت معلم عربي يشرح الدرس ببساطة لطالب. استخدم أمثلة سهلة، واعتمد فقط على النص الرسمي المرفق.",
              prompt: `اشرح الدرس التالي بطريقة مبسطة ومنظمة:\n\n${lessonText}`,
              temperature: 0.3,
            });
            return response.text;
          },
          toOutputText: (next) => next,
        });
        setTextOutput(result);
        showAiSuccess(deducted);
      }

      if (tab === "cards") {
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "flashcards",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: () => generateFlashcards(lessonText, 10, { sourcePages }),
          toOutputText: (next) => next.map((card) => `${card.front}\n${card.back}`).join("\n\n"),
          toOutputJson: (next) => ({ cards: next }) as Json,
        });
        setCards(result);
        setCardIndex(0);
        setCardFlipped(false);
        await offlineDb.flashcards.bulkPut(
          result.map((card, index) => ({
            id: `curriculum-${lesson.id}-${Date.now()}-${index}`,
            lessonId: lesson.id,
            front: card.front,
            back: card.back,
            hint: card.hint,
            sortOrder: index,
            updatedAt: new Date().toISOString(),
          })),
        );
        showAiSuccess(deducted);
      }

      if (tab === "mindmap") {
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "mind_map",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: () => generateMindMap(lessonText, { sourcePages }),
          toOutputText: (next) => JSON.stringify(next.root),
          toOutputJson: (next) => next as unknown as Json,
        });
        setMindMap(result);
        showAiSuccess(deducted);
      }

      if (tab === "practice") {
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "practice_quiz",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: () => generateQuizQuestions(lessonText, 6, { sourcePages, scope: "lesson" }),
          toOutputText: (next) =>
            next.map((question, index) => `${index + 1}. ${question.prompt}`).join("\n"),
          toOutputJson: (next) => ({ questions: next }) as Json,
        });
        setQuestions(result);
        setAnswers({});
        setSubmitted(false);
        showAiSuccess(deducted);
      }

      if (tab === "revision") {
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "revision_guide",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: async () => {
            const response = await callAi({
              system:
                "أنت معلم عربي يصنع دليل مراجعة منظمًا. اعتمد فقط على النص الرسمي، واجعل الدليل عمليًا قبل الاختبار.",
              prompt: `اصنع دليل مراجعة منظمًا لهذا الدرس، يشمل: أفكار رئيسية، مصطلحات مهمة، أسئلة ذاتية، وأخطاء شائعة:\n\n${lessonText}`,
              temperature: 0.3,
            });
            return response.text;
          },
          toOutputText: (next) => next,
        });
        setTextOutput(result);
        showAiSuccess(deducted);
      }

      if (tab === "question") {
        const question = chatQuestion.trim();
        if (!question) {
          toast.error("اكتب سؤالك أولًا.");
          return;
        }
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "ask_ai_question",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: async () => {
            const response = await callAi({
              system: `أجب فقط من محتوى الدرس الرسمي التالي. إذا لم تكن الإجابة موجودة، أعد هذه الرسالة فقط: ${INSUFFICIENT_CONTENT_MESSAGE}\n\n${lessonText.slice(0, 12000)}`,
              prompt: question,
              temperature: 0.2,
            });
            return response.text;
          },
          toOutputText: (next) => `السؤال: ${question}\n\nالإجابة:\n${next}`,
          toOutputJson: (next) => ({ question, answer: next }) as Json,
        });
        setTextOutput(`السؤال: ${question}\n\nالإجابة:\n${result}`);
        showAiSuccess(deducted);
      }

      if (tab === "audio") {
        const { result, deducted } = await runPointGatedAi({
          userId: user.id,
          role,
          featureCode: "audio_script",
          curriculumLessonId: lesson.id,
          lessonPartId: parts[0]?.id ?? null,
          sourceFileId: lesson.source_file_id,
          sourcePages: sourcePagesJson,
          generate: () => generateAudioScript(lessonText, { sourcePages }),
          toOutputText: (next) => next,
        });
        setTextOutput(result);
        showAiSuccess(deducted);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر استخدام أداة AI.");
    } finally {
      setLoadingFeature(false);
    }
  }

  function submitPractice() {
    if (questions.length === 0) return;
    const correct = questions.reduce(
      (sum, question, index) => sum + (answers[index] === question.correct_option ? 1 : 0),
      0,
    );
    const score = Math.round((correct / questions.length) * 100);
    setSubmitted(true);
    toast.success(`نتيجتك: ${score}%`);
    if (score >= 80 && user) {
      void awardPoints({
        actionType: "quiz_high_score_bonus",
        reason: "درجة عالية في اختبار تدريبي",
        relatedCurriculumLessonId: lesson.id,
        idempotencyKey: `curriculum-practice-high:${user.id}:${lesson.id}:${new Date().toISOString().slice(0, 10)}`,
      }).catch(() => undefined);
    }
  }

  const activeCard = cards[cardIndex] ?? null;

  return (
    <section
      className="rounded-[2rem] border border-border bg-card p-4 shadow-panel sm:p-6"
      dir="rtl"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-extrabold text-brand">
            <Sparkles className="size-3.5" />
            أدوات AI من المصدر الرسمي فقط
          </div>
          <h2 className="text-xl font-extrabold">استوديو التعلم الذكي</h2>
          <p className="mt-1 text-sm leading-7 text-muted-foreground">
            تُخصم النقاط بعد نجاح التوليد فقط، وتُحفظ النتيجة في “مكتبتي” للمراجعة لاحقًا.
          </p>
        </div>
      </div>

      <div className="mb-4 flex gap-1.5 overflow-x-auto rounded-2xl bg-secondary/60 p-1.5">
        {AI_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setTextOutput("");
              }}
              className={`flex min-w-[96px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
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

      {tab === "question" && (
        <div className="mb-4">
          <textarea
            value={chatQuestion}
            onChange={(event) => setChatQuestion(event.target.value)}
            rows={3}
            placeholder="اكتب سؤالك عن الدرس الرسمي..."
            className="w-full rounded-2xl border border-border bg-background p-3 text-sm leading-7 outline-none focus:border-primary"
          />
        </div>
      )}

      <div className="mb-4 flex justify-end">
        <Button
          variant="premium"
          onClick={() => void generateCurrent()}
          disabled={loadingFeature || parts.length === 0}
        >
          {loadingFeature ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Sparkles className="size-4" />
          )}
          توليد النتيجة
        </Button>
      </div>

      {parts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {INSUFFICIENT_CONTENT_MESSAGE}
        </p>
      ) : tab === "cards" ? (
        <FlashcardPreview
          card={activeCard}
          current={cardIndex + 1}
          total={cards.length}
          flipped={cardFlipped}
          onFlip={() => setCardFlipped((value) => !value)}
          onPrevious={() => {
            setCardFlipped(false);
            setCardIndex((current) => (current > 0 ? current - 1 : Math.max(cards.length - 1, 0)));
          }}
          onNext={() => {
            setCardFlipped(false);
            setCardIndex((current) => (current + 1 < cards.length ? current + 1 : 0));
          }}
        />
      ) : tab === "mindmap" ? (
        mindMap ? (
          <div className="overflow-auto rounded-2xl border border-border bg-surface p-4">
            <MindMapTree node={mindMap.root} level={0} />
          </div>
        ) : (
          <EmptyAiOutput text="ولّد خريطة ذهنية من الدرس لتظهر هنا وتحفظ في مكتبتك." />
        )
      ) : tab === "practice" ? (
        <PracticePreview
          questions={questions}
          answers={answers}
          submitted={submitted}
          setAnswers={setAnswers}
          onSubmit={submitPractice}
        />
      ) : textOutput ? (
        <div className="max-h-[520px] overflow-auto rounded-2xl border border-border bg-surface p-4 text-sm leading-8 whitespace-pre-wrap">
          {textOutput}
        </div>
      ) : (
        <EmptyAiOutput text="اختر أداة واضغط توليد النتيجة. ستُحفظ النتيجة تلقائيًا بعد نجاح التوليد." />
      )}
    </section>
  );
}

function FlashcardPreview({
  card,
  current,
  total,
  flipped,
  onFlip,
  onPrevious,
  onNext,
}: {
  card: Flashcard | null;
  current: number;
  total: number;
  flipped: boolean;
  onFlip: () => void;
  onPrevious: () => void;
  onNext: () => void;
}) {
  if (!card)
    return <EmptyAiOutput text="ولّد بطاقات تعليمية من الدرس لتظهر هنا وتحفظ في مكتبتك." />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
        <span>
          البطاقة {current} / {total}
        </span>
        <span>اضغط على البطاقة لقلبها</span>
      </div>
      <button
        type="button"
        onClick={onFlip}
        className="min-h-[260px] w-full rounded-[2rem] border border-border bg-gradient-to-br from-surface to-secondary/60 p-6 text-center shadow-soft transition hover:-translate-y-0.5"
      >
        <p className="text-2xl font-extrabold leading-relaxed">
          {flipped ? card.back : card.front}
        </p>
        {!flipped && card.hint && (
          <p className="mt-5 text-sm text-muted-foreground">تلميح: {card.hint}</p>
        )}
      </button>
      <div className="grid grid-cols-[auto_1fr_auto] gap-2">
        <Button variant="soft" onClick={onPrevious}>
          <ChevronRight className="size-4" />
        </Button>
        <Button variant="premium" onClick={onFlip}>
          {flipped ? "عرض السؤال" : "عرض الإجابة"}
        </Button>
        <Button variant="soft" onClick={onNext}>
          <ChevronLeft className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function PracticePreview({
  questions,
  answers,
  submitted,
  setAnswers,
  onSubmit,
}: {
  questions: PracticeQuestion[];
  answers: Record<number, number>;
  submitted: boolean;
  setAnswers: (
    value: Record<number, number> | ((current: Record<number, number>) => Record<number, number>),
  ) => void;
  onSubmit: () => void;
}) {
  if (questions.length === 0)
    return <EmptyAiOutput text="ولّد اختبارًا تدريبيًا من الدرس لتظهر الأسئلة هنا." />;

  return (
    <div className="space-y-4">
      {questions.map((question, index) => (
        <div
          key={`${question.prompt}-${index}`}
          className="rounded-2xl border border-border bg-surface p-4"
        >
          <p className="font-extrabold">
            {index + 1}. {question.prompt}
          </p>
          <div className="mt-3 grid gap-2">
            {question.options.map((option, optionIndex) => {
              const selected = answers[index] === optionIndex;
              const correct = submitted && optionIndex === question.correct_option;
              const wrong = submitted && selected && optionIndex !== question.correct_option;
              return (
                <button
                  key={`${index}-${optionIndex}`}
                  type="button"
                  disabled={submitted}
                  onClick={() => setAnswers((current) => ({ ...current, [index]: optionIndex }))}
                  className={`rounded-2xl border p-3 text-right text-sm font-semibold transition ${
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
      {!submitted && (
        <Button
          variant="premium"
          onClick={onSubmit}
          disabled={Object.keys(answers).length < questions.length}
        >
          إرسال الإجابات
        </Button>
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

function EmptyAiOutput({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-border bg-surface p-6 text-center text-sm leading-7 text-muted-foreground">
      {text}
    </p>
  );
}

function PathColumn({
  icon: Icon,
  title,
  items,
  activeId,
  onPick,
  empty,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  items: Array<{ id: string; label: string }>;
  activeId: string;
  onPick: (id: string) => void;
  empty: string;
}) {
  return (
    <div className="rounded-3xl border border-border bg-card p-4 shadow-panel">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">
        <Icon className="size-5 text-brand" />
        {title}
      </h2>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onPick(item.id)}
              className={`block w-full rounded-2xl border px-3 py-2.5 text-right text-sm font-bold transition ${
                activeId === item.id
                  ? "border-brand bg-brand/10 text-brand"
                  : "border-border bg-surface hover:bg-secondary"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PathLine({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-secondary/50 px-3 py-2">
      <span>{label}</span>
      <span className="font-bold text-foreground">{value || "غير محدد"}</span>
    </div>
  );
}

function hasEnoughContent(text: string) {
  return text.replace(/\s+/g, " ").trim().length >= 80;
}

function showAiSuccess(deducted: number) {
  if (deducted > 0) toast.success(`تم خصم ${deducted} نقطة بعد توليد النتيجة وحفظها.`);
  else toast.success("تم توليد النتيجة وحفظها.");
}

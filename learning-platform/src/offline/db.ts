import Dexie, { type Table } from "dexie";

export type LessonKind = "text" | "pdf" | "video";
export type SyncStatus = "pending" | "synced" | "failed";

export interface CachedCourse {
  id: string;
  teacherId: string;
  title: string;
  description: string;
  levelLabel: string;
  coverTone: string;
  isPublished: boolean;
  lessonCount: number;
  downloadedAt: string;
  updatedAt: string;
  dirty?: boolean;
}

export interface CachedLesson {
  id: string;
  courseId: string;
  title: string;
  summary: string;
  kind: LessonKind;
  body: string;
  assetUrl?: string;
  durationMinutes: number;
  downloadedAt: string;
  updatedAt: string;
}

export interface LocalProgress {
  id?: number;
  lessonId: string;
  status: "not_started" | "in_progress" | "completed";
  progressPercent: number;
  lastPosition?: string;
  clientUpdatedAt: string;
  dirty: boolean;
}

export interface LocalQuizAttempt {
  id?: number;
  quizId: string;
  clientAttemptId: string;
  answers: Record<string, number>;
  score: number;
  completed: boolean;
  clientUpdatedAt: string;
  dirty: boolean;
}

export interface CachedQuizQuestion {
  id: string;
  quizId: string;
  prompt: string;
  options: string[];
  correctOption: number;
  questionType: string;
  correctOptions: number[];
  answerText: string;
  explanation: string;
  sortOrder: number;
  updatedAt: string;
}

export interface CachedFlashcard {
  id: string;
  lessonId: string;
  front: string;
  back: string;
  hint: string;
  sortOrder: number;
  updatedAt: string;
}

export interface CachedSource {
  id: string;
  userId: string;
  title: string;
  sourceType: "text" | "url" | "youtube" | "pdf" | "docx";
  content: string;
  url?: string;
  updatedAt: string;
  dirty?: boolean;
}

export interface CachedCurriculumGrade {
  id: string;
  code: string;
  nameAr: string;
  sortOrder: number;
  downloadedAt: string;
}

export interface CachedCurriculumTrack {
  id: string;
  gradeId: string;
  code: string;
  nameAr: string;
  sortOrder: number;
  downloadedAt: string;
}

export interface CachedCurriculumSubject {
  id: string;
  gradeId: string;
  trackId?: string;
  semester: number;
  nameAr: string;
  sortOrder: number;
  downloadedAt: string;
}

export interface CachedCurriculumBook {
  id: string;
  subjectId: string;
  titleAr: string;
  sortOrder: number;
  importStatus?: string;
  downloadedAt: string;
}

export interface CachedCurriculumUnit {
  id: string;
  bookId: string;
  titleAr: string;
  unitType?: string;
  pageStart?: number | null;
  pageEnd?: number | null;
  sortOrder: number;
  downloadedAt: string;
}

export interface CachedCurriculumLesson {
  id: string;
  unitId: string;
  sourceFileId?: string | null;
  titleAr: string;
  lessonType?: string;
  summary: string;
  studentIntro?: string;
  sourceQualityStatus?: string;
  keyPoints?: unknown[];
  pageStart?: number | null;
  pageEnd?: number | null;
  isApproved?: boolean;
  sortOrder: number;
  downloadedAt: string;
}

export interface CachedLessonPart {
  id: string;
  lessonId: string;
  titleAr: string;
  contentText: string;
  pageStart?: number | null;
  pageEnd?: number | null;
  images?: unknown[];
  sortOrder: number;
  wordCount: number;
  downloadedAt: string;
}

export interface CachedCurriculumPage {
  id: string;
  sourceFileId: string;
  bookId?: string | null;
  pageNumber: number;
  cleanedText: string;
  studentFacingText?: string;
  imageDataUrl?: string | null;
  extractionStatus: string;
  pageType?: string;
  needsManualReview?: boolean;
  isDeleted: boolean;
  downloadedAt: string;
}

export interface CachedCurriculumLessonAsset {
  id: string;
  lessonId?: string | null;
  lessonPartId?: string | null;
  pageId?: string | null;
  assetType: string;
  titleAr: string;
  imageDataUrl?: string | null;
  pageNumber?: number | null;
  sortOrder: number;
  downloadedAt: string;
}

export interface CachedAiOutput {
  id: string;
  userId: string;
  featureCode: string;
  lessonId?: string;
  curriculumLessonId?: string;
  lessonPartId?: string;
  outputText: string;
  outputJson: unknown;
  costPoints: number;
  createdAt: string;
}

export interface CachedPointsSnapshot {
  userId: string;
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  currentStreak: number;
  earnedToday: number;
  updatedAt: string;
}

export interface CachedLeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  gradeName?: string | null;
  semester?: number | null;
  points: number;
  weeklyPoints: number;
  monthlyPoints: number;
}

export interface CachedLeaderboardSnapshot {
  id: string;
  scope: "overall" | "weekly" | "monthly";
  gradeId?: string;
  semester?: number;
  entries: CachedLeaderboardEntry[];
  generatedAt: string;
}

export interface SyncQueueItem {
  id?: number;
  clientEventId: string;
  entityType:
    | "lesson_progress"
    | "quiz_attempt"
    | "lesson_cache"
    | "course"
    | "lesson"
    | "personal_source"
    | "curriculum_source"
    | "lesson_part"
    | "points_transaction"
    | "ai_output";
  entityId: string;
  operation: "upsert" | "delete" | "download";
  payload: unknown;
  status: SyncStatus;
  retryCount: number;
  lastError?: string;
  clientCreatedAt: string;
}

class OfflineLearningDB extends Dexie {
  courses!: Table<CachedCourse, string>;
  lessons!: Table<CachedLesson, string>;
  progress!: Table<LocalProgress, number>;
  quizAttempts!: Table<LocalQuizAttempt, number>;
  quizQuestions!: Table<CachedQuizQuestion, string>;
  flashcards!: Table<CachedFlashcard, string>;
  sources!: Table<CachedSource, string>;
  curriculumGrades!: Table<CachedCurriculumGrade, string>;
  curriculumTracks!: Table<CachedCurriculumTrack, string>;
  curriculumSubjects!: Table<CachedCurriculumSubject, string>;
  curriculumBooks!: Table<CachedCurriculumBook, string>;
  curriculumUnits!: Table<CachedCurriculumUnit, string>;
  curriculumLessons!: Table<CachedCurriculumLesson, string>;
  curriculumPages!: Table<CachedCurriculumPage, string>;
  curriculumLessonAssets!: Table<CachedCurriculumLessonAsset, string>;
  lessonParts!: Table<CachedLessonPart, string>;
  aiOutputs!: Table<CachedAiOutput, string>;
  pointsSnapshots!: Table<CachedPointsSnapshot, string>;
  leaderboardSnapshots!: Table<CachedLeaderboardSnapshot, string>;
  syncQueue!: Table<SyncQueueItem, number>;

  constructor() {
    super("offline_first_learning_platform");

    this.version(1).stores({
      lessons: "id, courseId, updatedAt, downloadedAt",
      progress: "++id, &lessonId, dirty, clientUpdatedAt",
      quizAttempts: "++id, &[quizId+clientAttemptId], quizId, dirty, clientUpdatedAt",
      syncQueue: "++id, &clientEventId, status, entityType, entityId, clientCreatedAt",
    });

    this.version(2).stores({
      lessons: "id, courseId, updatedAt, downloadedAt",
      progress: "++id, &lessonId, dirty, clientUpdatedAt",
      quizAttempts: "++id, &[quizId+clientAttemptId], quizId, dirty, clientUpdatedAt",
      quizQuestions: "id, quizId, sortOrder, updatedAt",
      flashcards: "id, lessonId, sortOrder, updatedAt",
      sources: "id, userId, sourceType, updatedAt, dirty",
      syncQueue: "++id, &clientEventId, status, entityType, entityId, clientCreatedAt",
    });

    this.version(3).stores({
      courses: "id, teacherId, isPublished, updatedAt, downloadedAt, dirty",
      lessons: "id, courseId, updatedAt, downloadedAt",
      progress: "++id, &lessonId, dirty, clientUpdatedAt",
      quizAttempts: "++id, &[quizId+clientAttemptId], quizId, dirty, clientUpdatedAt",
      quizQuestions: "id, quizId, sortOrder, updatedAt",
      flashcards: "id, lessonId, sortOrder, updatedAt",
      sources: "id, userId, sourceType, updatedAt",
      syncQueue: "++id, &clientEventId, status, entityType, entityId, clientCreatedAt",
    });

    this.version(4).stores({
      courses: "id, teacherId, isPublished, updatedAt, downloadedAt, dirty",
      lessons: "id, courseId, updatedAt, downloadedAt",
      progress: "++id, &lessonId, dirty, clientUpdatedAt",
      quizAttempts: "++id, &[quizId+clientAttemptId], quizId, dirty, clientUpdatedAt",
      quizQuestions: "id, quizId, sortOrder, updatedAt",
      flashcards: "id, lessonId, sortOrder, updatedAt",
      sources: "id, userId, sourceType, updatedAt",
      curriculumGrades: "id, code, sortOrder, downloadedAt",
      curriculumTracks: "id, gradeId, code, sortOrder, downloadedAt",
      curriculumSubjects: "id, gradeId, trackId, semester, sortOrder, downloadedAt",
      curriculumBooks: "id, subjectId, sortOrder, downloadedAt",
      curriculumUnits: "id, bookId, sortOrder, downloadedAt",
      curriculumLessons: "id, unitId, sortOrder, downloadedAt",
      lessonParts: "id, lessonId, sortOrder, downloadedAt",
      aiOutputs: "id, userId, featureCode, lessonId, curriculumLessonId, lessonPartId, createdAt",
      pointsSnapshots: "userId, updatedAt",
      syncQueue: "++id, &clientEventId, status, entityType, entityId, clientCreatedAt",
    });

    this.version(5).stores({
      courses: "id, teacherId, isPublished, updatedAt, downloadedAt, dirty",
      lessons: "id, courseId, updatedAt, downloadedAt",
      progress: "++id, &lessonId, dirty, clientUpdatedAt",
      quizAttempts: "++id, &[quizId+clientAttemptId], quizId, dirty, clientUpdatedAt",
      quizQuestions: "id, quizId, sortOrder, updatedAt",
      flashcards: "id, lessonId, sortOrder, updatedAt",
      sources: "id, userId, sourceType, updatedAt",
      curriculumGrades: "id, code, sortOrder, downloadedAt",
      curriculumTracks: "id, gradeId, code, sortOrder, downloadedAt",
      curriculumSubjects: "id, gradeId, trackId, semester, sortOrder, downloadedAt",
      curriculumBooks: "id, subjectId, sortOrder, downloadedAt",
      curriculumUnits: "id, bookId, sortOrder, downloadedAt",
      curriculumLessons: "id, unitId, sortOrder, downloadedAt",
      lessonParts: "id, lessonId, sortOrder, downloadedAt",
      aiOutputs: "id, userId, featureCode, lessonId, curriculumLessonId, lessonPartId, createdAt",
      pointsSnapshots: "userId, updatedAt",
      leaderboardSnapshots: "id, scope, gradeId, semester, generatedAt",
      syncQueue: "++id, &clientEventId, status, entityType, entityId, clientCreatedAt",
    });

    this.version(6).stores({
      courses: "id, teacherId, isPublished, updatedAt, downloadedAt, dirty",
      lessons: "id, courseId, updatedAt, downloadedAt",
      progress: "++id, &lessonId, dirty, clientUpdatedAt",
      quizAttempts: "++id, &[quizId+clientAttemptId], quizId, dirty, clientUpdatedAt",
      quizQuestions: "id, quizId, sortOrder, updatedAt",
      flashcards: "id, lessonId, sortOrder, updatedAt",
      sources: "id, userId, sourceType, updatedAt",
      curriculumGrades: "id, code, sortOrder, downloadedAt",
      curriculumTracks: "id, gradeId, code, sortOrder, downloadedAt",
      curriculumSubjects: "id, gradeId, trackId, semester, sortOrder, downloadedAt",
      curriculumBooks: "id, subjectId, sortOrder, importStatus, downloadedAt",
      curriculumUnits: "id, bookId, unitType, sortOrder, downloadedAt",
      curriculumLessons:
        "id, unitId, sourceFileId, lessonType, isApproved, sortOrder, downloadedAt",
      curriculumPages:
        "id, sourceFileId, bookId, pageNumber, extractionStatus, isDeleted, downloadedAt",
      curriculumLessonAssets:
        "id, lessonId, lessonPartId, pageId, assetType, pageNumber, sortOrder, downloadedAt",
      lessonParts: "id, lessonId, sortOrder, downloadedAt",
      aiOutputs: "id, userId, featureCode, lessonId, curriculumLessonId, lessonPartId, createdAt",
      pointsSnapshots: "userId, updatedAt",
      leaderboardSnapshots: "id, scope, gradeId, semester, generatedAt",
      syncQueue: "++id, &clientEventId, status, entityType, entityId, clientCreatedAt",
    });

    this.version(7).stores({
      courses: "id, teacherId, isPublished, updatedAt, downloadedAt, dirty",
      lessons: "id, courseId, updatedAt, downloadedAt",
      progress: "++id, &lessonId, dirty, clientUpdatedAt",
      quizAttempts: "++id, &[quizId+clientAttemptId], quizId, dirty, clientUpdatedAt",
      quizQuestions: "id, quizId, sortOrder, updatedAt",
      flashcards: "id, lessonId, sortOrder, updatedAt",
      sources: "id, userId, sourceType, updatedAt",
      curriculumGrades: "id, code, sortOrder, downloadedAt",
      curriculumTracks: "id, gradeId, code, sortOrder, downloadedAt",
      curriculumSubjects: "id, gradeId, trackId, semester, sortOrder, downloadedAt",
      curriculumBooks: "id, subjectId, sortOrder, importStatus, downloadedAt",
      curriculumUnits: "id, bookId, unitType, sortOrder, downloadedAt",
      curriculumLessons:
        "id, unitId, sourceFileId, lessonType, sourceQualityStatus, isApproved, sortOrder, downloadedAt",
      curriculumPages:
        "id, sourceFileId, bookId, pageNumber, extractionStatus, pageType, needsManualReview, isDeleted, downloadedAt",
      curriculumLessonAssets:
        "id, lessonId, lessonPartId, pageId, assetType, pageNumber, sortOrder, downloadedAt",
      lessonParts: "id, lessonId, sortOrder, downloadedAt",
      aiOutputs: "id, userId, featureCode, lessonId, curriculumLessonId, lessonPartId, createdAt",
      pointsSnapshots: "userId, updatedAt",
      leaderboardSnapshots: "id, scope, gradeId, semester, generatedAt",
      syncQueue: "++id, &clientEventId, status, entityType, entityId, clientCreatedAt",
    });
  }
}

export const offlineDb = new OfflineLearningDB();

export function makeClientEventId(prefix: string) {
  const random = crypto.getRandomValues(new Uint32Array(2)).join("");
  return `${prefix}_${Date.now()}_${random}`;
}

export async function queueSync(
  item: Omit<SyncQueueItem, "status" | "retryCount" | "clientCreatedAt">,
) {
  const existing = await offlineDb.syncQueue
    .where("clientEventId")
    .equals(item.clientEventId)
    .first();
  if (existing) return existing.id;

  return offlineDb.syncQueue.add({
    ...item,
    status: "pending",
    retryCount: 0,
    clientCreatedAt: new Date().toISOString(),
  });
}

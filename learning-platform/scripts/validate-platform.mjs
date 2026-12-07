import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const checks = [];

function file(path) {
  return readFileSync(resolve(root, path), "utf8");
}

function expect(name, condition, detail = "") {
  checks.push({ name, ok: Boolean(condition), detail });
}

function includesAll(text, values) {
  return values.every((value) => text.includes(value));
}

const authProvider = file("src/auth/AuthProvider.tsx");
const authRoute = file("src/routes/auth.tsx");
const security = file("src/lib/security.ts");
const curriculumAdmin = file("src/routes/curriculum.admin.tsx");
const curriculumLib = file("src/lib/curriculum.ts");
const sourceExtractors = file("src/lib/sourceExtractors.ts");
const aiLib = file("src/lib/ai.ts");
const aiRoute = file("src/routes/api/ai.ts");
const offlineDb = file("src/offline/db.ts");
const errors = file("src/lib/errors.ts");
const universalMigration = file("supabase/migrations/20260515120000_universal_curriculum_import.sql");
const securityMigration = file("supabase/migrations/20260515123000_admin_security_and_schema_reload.sql");
const smartIngestionMigration = file("supabase/migrations/20260515133000_smart_curriculum_ingestion.sql");
const packageJson = JSON.parse(file("package.json"));

expect(
  "Admin role is not seeded from user_metadata in frontend auth",
  !/metaRole\s*===\s*["']admin["']/.test(authProvider) &&
    !/setRole\(metaRole/.test(authProvider),
);

expect(
  "Auth redirects are sanitized and role-aware",
  authRoute.includes("resolveSafePostAuthRedirect") &&
    !authRoute.includes("navigate({ to: search.redirect })"),
);

expect(
  "Security helper protects admin and staff-only routes",
  includesAll(security, ["ADMIN_PATHS", "TEACHER_PATHS", "isAdminEmailLocallyAllowed", "fetchCurrentAdminAccess"]),
);

expect(
  "Admin access is checked through allowlist-aware server RPC",
  includesAll(securityMigration, [
    "platform_admin_allowlist",
    "public.is_platform_admin",
    "public.current_admin_access",
    "notify pgrst, 'reload schema'",
  ]),
);

expect(
  "ensure_user_account does not add teacher role after a role already exists",
  securityMigration.includes("if role_count = 0 then") &&
    !securityMigration.includes("if requested_role = 'teacher' then"),
);

expect(
  "Universal curriculum migration contains required book import tables/columns",
  includesAll(universalMigration, [
    "curriculum_book_pages",
    "curriculum_lesson_assets",
    "raw_extracted_text",
    "cleaned_extracted_text",
    "review_structure",
    "unit_type",
    "lesson_type",
  ]),
);

expect(
  "Book upload form only requires grade, semester, subject, title, and file",
  includesAll(curriculumAdmin, [
    "ارفع الكتاب أولًا، ثم راجع تقسيمه إلى وحدات ودروس قبل النشر",
    "Boolean(gradeId) && subjectName.trim() && bookTitle.trim() && Boolean(file)",
    "validateBookFile",
  ]) &&
    !/const canUpload[\s\S]{0,200}(unit|chapter|lesson)/i.test(curriculumAdmin),
);

expect(
  "Curriculum admin route requires teacher or allowed admin",
  curriculumAdmin.includes('role === "teacher" || (role === "admin" && canAccessAdmin)'),
);

expect(
  "Extraction keeps page images and cleaned/raw text",
  includesAll(sourceExtractors, [
    "extractBookFromFile",
    "renderPdfPagePreview",
    "imageDataUrl",
    "rawText",
    "cleanedText",
    "assessArabicExtractionQuality",
    "needs_manual_review",
  ]),
);

expect(
  "Cleaning and structure detection utilities exist",
  includesAll(curriculumLib, [
    "normalizeArabicText",
    "fixBrokenArabicGlyphs",
    "removeReplacementCharacters",
    "fixArabicSpacing",
    "cleanExtractedPdfText",
    "assessArabicExtractionQuality",
    "classifyCurriculumPage",
    "buildStructuredLessonContent",
    "cleanExtractedBookText",
    "removeRepeatedHeadersFooters",
    "removePageNumbers",
    "detectTableOfContents",
    "detectUnitOrChapterTitles",
    "detectLessonTitles",
    "detectExerciseBlocks",
    "detectActivityBlocks",
  ]),
);

expect(
  "Smart ingestion migration adds page quality, final content, and curriculum assessments",
  includesAll(smartIngestionMigration, [
    "page_type",
    "quality_flags",
    "needs_manual_review",
    "ai_interpreted_content",
    "student_facing_text",
    "source_quality_status",
    "curriculum_lesson_id",
    "curriculum_book_id",
    "notify pgrst, 'reload schema'",
  ]),
);

expect(
  "Review wizard supports AI page interpretation before approval",
  includesAll(curriculumAdmin, [
    "interpretReviewPagesWithAi",
    "interpretCurriculumPage",
    "studentFacingText",
    "buildStructuredLessonContent",
    "هذا الدرس يحتاج مراجعة قبل النشر بسبب ضعف جودة الاستخراج.",
  ]),
);

expect(
  "AI proxy accepts page images for vision-assisted interpretation",
  includesAll(aiLib, ["interpretCurriculumPage", "images:", "curriculum_page_understanding"]) &&
    includesAll(aiRoute, ["inlineData", "imageParts", "Unsupported image type"]),
);

expect(
  "AI insufficient-content guard uses required Arabic message",
  curriculumLib.includes(
    "لا يوجد محتوى كافٍ لتوليد نتيجة دقيقة. يرجى رفع مصدر تعليمي أو مراجعة المحتوى أولًا.",
  ),
);

expect(
  "Offline database caches imported curriculum pages and AI resources",
  includesAll(offlineDb, [
    "curriculumPages",
    "curriculumLessonAssets",
    "studentFacingText",
    "sourceQualityStatus",
    "aiOutputs",
    "quizAttempts",
  ]),
);

expect(
  "Schema-cache errors are mapped to the migration/reload message",
  includesAll(errors, ["schema cache", "pgrst204", "طبّق migrations ثم نفّذ reload schema"]),
);

expect(
  "Validation script is exposed through npm",
  packageJson.scripts?.["test:validation"] === "node scripts/validate-platform.mjs",
);

expect(
  "Security migration file exists",
  existsSync(resolve(root, "supabase/migrations/20260515123000_admin_security_and_schema_reload.sql")),
);

const failed = checks.filter((check) => !check.ok);

for (const check of checks) {
  const marker = check.ok ? "PASS" : "FAIL";
  console.log(`${marker} ${check.name}${check.detail ? ` - ${check.detail}` : ""}`);
}

if (failed.length > 0) {
  console.error(`\n${failed.length} validation check(s) failed.`);
  process.exit(1);
}

console.log(`\nAll ${checks.length} validation checks passed.`);

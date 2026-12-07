export function arabicErrorMessage(
  error: unknown,
  fallback = "حدث خطأ غير متوقع. حاول مرة أخرى.",
): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : typeof error === "string"
          ? error
          : "";
  const msg = raw.toLowerCase();

  if (!raw.trim()) return fallback;
  if (msg.includes("permission denied for function has_role")) {
    return "صلاحيات قاعدة البيانات غير محدّثة لفحص دور المستخدم. طبّق آخر migrations ثم أعد تسجيل الدخول.";
  }
  if (msg.includes("row-level security") || msg.includes("violates row-level security")) {
    return "لا تملك صلاحية تنفيذ هذه العملية. تأكد من دور الحساب والصلاحيات المرتبطة به.";
  }
  if (
    msg.includes("could not find the table") ||
    msg.includes("could not find the column") ||
    msg.includes("schema cache") ||
    msg.includes("pgrst204")
  ) {
    return "الجداول أو الأعمدة غير ظاهرة في Supabase schema cache. طبّق migrations ثم نفّذ reload schema.";
  }
  if (msg.includes("duplicate key") || msg.includes("already exists")) {
    return "هذا السجل موجود مسبقًا. غيّر البيانات أو حدّث السجل الحالي.";
  }
  if (msg.includes("insufficient")) {
    return "رصيدك غير كافٍ لاستخدام هذه الأداة.";
  }
  if (msg.includes("network") || msg.includes("fetch") || msg.includes("failed to fetch")) {
    return "تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.";
  }
  if (msg.includes("jwt") || msg.includes("invalid session") || msg.includes("not authenticated")) {
    return "انتهت الجلسة أو لم يتم التحقق منها. سجّل الدخول مرة أخرى.";
  }
  if (msg.includes("storage") || msg.includes("bucket")) {
    return "تعذّر رفع الملف إلى التخزين. تأكد من وجود bucket والصلاحيات المطلوبة.";
  }

  return raw || fallback;
}

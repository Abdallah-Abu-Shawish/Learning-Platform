import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { offlineDb, type SyncQueueItem } from "@/offline/db";

export type SyncSummary = {
  pushed: number;
  failed: number;
  pulled: number;
  online: boolean;
};

const MAX_RETRIES = 3;

async function pushQueueItem(item: SyncQueueItem) {
  if (item.retryCount >= MAX_RETRIES) {
    throw new Error("تعذر إرسال العملية بعد عدة محاولات");
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("يجب تسجيل الدخول قبل مزامنة البيانات مع السحابة");
  }

  const syncedAt = new Date().toISOString();

  if (item.entityType === "course" && item.operation === "upsert") {
    const payload = item.payload as {
      id: string;
      teacherId: string;
      title: string;
      description: string;
      levelLabel: string;
      coverTone?: string;
      isPublished: boolean;
      clientUpdatedAt: string;
    };

    const { error } = await supabase.from("courses").upsert(
      {
        id: payload.id,
        teacher_id: payload.teacherId,
        title: payload.title,
        description: payload.description,
        level_label: payload.levelLabel,
        cover_tone: payload.coverTone ?? "sage",
        is_published: payload.isPublished,
        updated_at: payload.clientUpdatedAt,
      },
      { onConflict: "id" },
    );

    if (error) throw error;
    await offlineDb.courses.update(payload.id, { dirty: false, updatedAt: syncedAt });
  }

  if (item.entityType === "lesson" && item.operation === "upsert") {
    const payload = item.payload as {
      id: string;
      courseId: string;
      title: string;
      summary: string;
      contentText: string;
      contentType: "text" | "pdf" | "video";
      assetUrl?: string | null;
      durationMinutes: number;
      sortOrder: number;
      downloadable: boolean;
      clientUpdatedAt: string;
    };

    const { error } = await supabase.from("lessons").upsert(
      {
        id: payload.id,
        course_id: payload.courseId,
        title: payload.title,
        summary: payload.summary,
        content_text: payload.contentText,
        content_type: payload.contentType,
        asset_url: payload.assetUrl ?? null,
        duration_minutes: payload.durationMinutes,
        sort_order: payload.sortOrder,
        downloadable: payload.downloadable,
        updated_at: payload.clientUpdatedAt,
      },
      { onConflict: "id" },
    );

    if (error) throw error;
    await offlineDb.lessons.update(payload.id, { updatedAt: syncedAt });
  }

  if (item.entityType === "personal_source" && item.operation === "upsert") {
    const payload = item.payload as {
      id: string;
      userId: string;
      title: string;
      sourceType: "text" | "url" | "youtube" | "pdf" | "docx";
      content: string;
      url?: string | null;
      clientUpdatedAt: string;
    };

    const { error } = await supabase.from("personal_sources").upsert(
      {
        id: payload.id,
        user_id: payload.userId,
        title: payload.title,
        source_type: payload.sourceType,
        content: payload.content,
        url: payload.url ?? null,
        updated_at: payload.clientUpdatedAt,
      },
      { onConflict: "id" },
    );

    if (error) throw error;
    await offlineDb.sources.update(payload.id, { dirty: false, updatedAt: syncedAt });
  }

  if (item.entityType === "lesson_progress" && item.operation === "upsert") {
    const payload = item.payload as {
      lessonId: string;
      status: "not_started" | "in_progress" | "completed";
      progressPercent: number;
      lastPosition?: string;
      clientUpdatedAt: string;
    };

    const { error } = await supabase.from("lesson_progress").upsert(
      {
        user_id: user.id,
        lesson_id: payload.lessonId,
        status: payload.status,
        progress_percent: payload.progressPercent,
        last_position: payload.lastPosition ?? null,
        client_updated_at: payload.clientUpdatedAt,
        synced_at: syncedAt,
      },
      { onConflict: "user_id,lesson_id" },
    );

    if (error) throw error;
  }

  if (item.entityType === "quiz_attempt" && item.operation === "upsert") {
    const payload = item.payload as {
      quizId: string;
      clientAttemptId: string;
      answers: Record<string, number>;
      score: number;
      completed: boolean;
      clientUpdatedAt: string;
    };

    const { error } = await supabase.from("quiz_attempts").upsert(
      {
        user_id: user.id,
        quiz_id: payload.quizId,
        client_attempt_id: payload.clientAttemptId,
        answers: payload.answers,
        score: payload.score,
        completed: payload.completed,
        client_updated_at: payload.clientUpdatedAt,
        synced_at: syncedAt,
      },
      { onConflict: "user_id,quiz_id,client_attempt_id" },
    );

    if (error) throw error;
  }

  const { error: eventError } = await supabase.from("sync_events").upsert(
    [
      {
        user_id: user.id,
        client_event_id: item.clientEventId,
        entity_type: item.entityType,
        entity_id: item.entityId,
        operation: item.operation,
        payload: item.payload as Json,
        status: "synced",
        retry_count: item.retryCount,
        client_created_at: item.clientCreatedAt,
        synced_at: syncedAt,
      },
    ],
    { onConflict: "client_event_id" },
  );

  if (eventError) throw eventError;

  return { syncedAt };
}

export async function runOfflineFirstSync(): Promise<SyncSummary> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { pushed: 0, failed: 0, pulled: 0, online: false };
  }

  const pending = await offlineDb.syncQueue.where("status").anyOf("pending", "failed").toArray();
  let pushed = 0;
  let failed = 0;

  for (const item of pending) {
    try {
      await pushQueueItem(item);
      await offlineDb.syncQueue.update(item.id!, {
        status: "synced",
        lastError: undefined,
      });
      pushed += 1;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "خطأ غير معروف";
      console.warn(`[sync] Failed to push item ${item.clientEventId}:`, msg);
      await offlineDb.syncQueue.update(item.id!, {
        status: item.retryCount + 1 >= MAX_RETRIES ? "failed" : "pending",
        retryCount: item.retryCount + 1,
        lastError: msg,
      });
      failed += 1;
    }
  }

  // Pull: count how many synced events exist for this user (informational)
  let pulled = 0;
  try {
    const { count } = await supabase
      .from("sync_events")
      .select("id", { count: "exact", head: true })
      .eq("status", "synced");
    pulled = count ?? 0;
  } catch {
    // non-fatal — just leave pulled at 0
  }

  return { pushed, failed, pulled, online: true };
}

export function installConnectivitySync(onSync?: (summary: SyncSummary) => void) {
  const syncNow = () => {
    void runOfflineFirstSync()
      .then(onSync)
      .catch(() => undefined);
  };

  window.addEventListener("online", syncNow);
  return () => window.removeEventListener("online", syncNow);
}

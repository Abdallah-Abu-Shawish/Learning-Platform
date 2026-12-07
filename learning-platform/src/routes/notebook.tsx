import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Award,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Youtube,
  Notebook as NotebookIcon,
} from "lucide-react";
import { chatWithContext, generateSummary } from "@/lib/ai";
import { arabicErrorMessage } from "@/lib/errors";
import { offlineDb, makeClientEventId, queueSync } from "@/offline/db";
import { runOfflineFirstSync } from "@/sync/sync-engine";
import {
  detectYouTubeId,
  extractFromUrl,
  extractFromYouTube,
  extractFromFile,
} from "@/lib/sourceExtractors";

export const Route = createFileRoute("/notebook")({
  head: () => ({ meta: [{ title: "دفتري الذكي — منصة التعلم" }] }),
  component: NotebookPage,
});

type Source = {
  id: string;
  title: string;
  content: string;
  source_type: string;
  url: string | null;
  updated_at: string;
};

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };

type Badge = {
  id: string;
  earned_at: string;
  badges: { code: string; title: string; description: string; icon: string; color: string; points: number };
};

function NotebookPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"sources" | "badges">("sources");
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [sourceType, setSourceType] = useState<"text" | "url" | "youtube" | "file">("text");
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [summary, setSummary] = useState<{ summary: string; key_points: string[] } | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);

  const active = useMemo(() => sources.find((s) => s.id === activeId) ?? null, [sources, activeId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate({ to: "/auth", search: { redirect: "/notebook" } });
      return;
    }
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user]);

  async function loadAll() {
    setLoading(true);
    try {
      if (!navigator.onLine) throw new Error("offline");
      const [{ data: src, error: sourceError }, { data: bdg }] = await Promise.all([
        supabase
          .from("personal_sources")
          .select("id, title, content, source_type, url, updated_at")
          .eq("user_id", user!.id)
          .order("updated_at", { ascending: false }),
        supabase
          .from("student_badges")
          .select("id, earned_at, badges(code, title, description, icon, color, points)")
          .eq("user_id", user!.id)
          .order("earned_at", { ascending: false }),
      ]);
      if (sourceError) throw sourceError;
      setSources(src ?? []);
      setBadges((bdg as Badge[] | null) ?? []);
      await offlineDb.sources.bulkPut((src ?? []).map((source) => ({
        id: source.id,
        userId: user!.id,
        title: source.title,
        sourceType: source.source_type as "text" | "url" | "youtube" | "pdf" | "docx",
        content: source.content,
        url: source.url ?? undefined,
        updatedAt: source.updated_at,
        dirty: false,
      })));
    } catch {
      const cached = (await offlineDb.sources.where("userId").equals(user!.id).toArray()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      );
      setSources(cached.map((source) => ({
        id: source.id,
        title: source.title,
        content: source.content,
        source_type: source.sourceType,
        url: source.url ?? null,
        updated_at: source.updatedAt,
      })));
      setBadges([]);
      if (cached.length) toast.info("يتم عرض مصادر الدفتر المحفوظة محليًا.");
    }
    setLoading(false);
  }

  async function persistSource(payload: {
    title: string;
    content: string;
    source_type: string;
    url: string | null;
  }) {
    const id = crypto.randomUUID();
    const updatedAt = new Date().toISOString();
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { data, error } = await supabase
        .from("personal_sources")
        .insert({ id, user_id: user!.id, ...payload })
        .select()
        .single();
      if (error) throw error;
      await offlineDb.sources.put({
        id: data.id,
        userId: user!.id,
        title: data.title,
        sourceType: data.source_type as "text" | "url" | "youtube" | "pdf" | "docx",
        content: data.content,
        url: data.url ?? undefined,
        updatedAt: data.updated_at,
        dirty: false,
      });
      setSources((s) => [data as Source, ...s]);
      setActiveId((data as Source).id);
      void awardBadge("source_builder");
      return data as Source;
    } catch (error) {
      const raw = error instanceof Error ? error.message.toLowerCase() : "";
      const canQueue = !navigator.onLine || raw.includes("offline") || raw.includes("network") || raw.includes("fetch");
      if (!canQueue) {
        toast.error(arabicErrorMessage(error, "تعذّر حفظ المصدر."));
        return null;
      }
      const localSource: Source = {
        id,
        title: payload.title,
        content: payload.content,
        source_type: payload.source_type,
        url: payload.url,
        updated_at: updatedAt,
      };
      await offlineDb.sources.put({
        id,
        userId: user!.id,
        title: payload.title,
        sourceType: payload.source_type as "text" | "url" | "youtube" | "pdf" | "docx",
        content: payload.content,
        url: payload.url ?? undefined,
        updatedAt,
        dirty: true,
      });
      await queueSync({
        clientEventId: makeClientEventId("source"),
        entityType: "personal_source",
        entityId: id,
        operation: "upsert",
        payload: {
          id,
          userId: user!.id,
          title: payload.title,
          sourceType: payload.source_type,
          content: payload.content,
          url: payload.url,
          clientUpdatedAt: updatedAt,
        },
      });
      setSources((s) => [localSource, ...s]);
      setActiveId(id);
      if (navigator.onLine) {
        const sync = await runOfflineFirstSync();
        toast[sync.failed ? "warning" : "success"](
          sync.failed ? "تم حفظ المصدر محليًا وستُعاد المحاولة لاحقًا." : "تم حفظ المصدر ومزامنته.",
        );
      } else {
        toast.success("تم حفظ المصدر محليًا. سيُزامن عند عودة الاتصال.");
      }
      return localSource;
    }
  }

  async function createSource() {
    if (sourceType === "youtube") {
      if (!detectYouTubeId(url)) {
        toast.error("الرجاء إدخال رابط YouTube صالح.");
        return;
      }
      setImporting(true);
      try {
        const ext = await extractFromYouTube(url);
        await persistSource({
          title: title.trim() || ext.title,
          content: ext.content + (content.trim() ? `\n\nملاحظاتي:\n${content.trim()}` : ""),
          source_type: "youtube",
          url: ext.url,
        });
        toast.success("تم استيراد الفيديو.");
        setTitle(""); setContent(""); setUrl(""); setShowForm(false);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setImporting(false);
      }
      return;
    }
    if (sourceType === "url") {
      if (!url.trim()) {
        toast.error("أدخل رابطًا صحيحًا أولًا.");
        return;
      }
      setImporting(true);
      try {
        const ext = await extractFromUrl(url);
        await persistSource({
          title: title.trim() || ext.title,
          content: ext.content + (content.trim() ? `\n\nملاحظاتي:\n${content.trim()}` : ""),
          source_type: "url",
          url: ext.url,
        });
        toast.success("تم استخراج الرابط وحفظه.");
        setTitle(""); setContent(""); setUrl(""); setShowForm(false);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setImporting(false);
      }
      return;
    }
    if (!title.trim()) return;
    setSaving(true);
    const data = await persistSource({
      title: title.trim(),
      content: content.trim(),
      source_type: "text",
      url: null,
    });
    setSaving(false);
    if (!data) return;
    setTitle(""); setContent(""); setUrl(""); setShowForm(false);
    toast.success("تم حفظ المصدر.");
  }

  async function handleFileUpload(file: File) {
    if (file.size > 20 * 1024 * 1024) {
      toast.error("الحد الأقصى لحجم الملف 20MB.");
      return;
    }
    setImporting(true);
    try {
      const ext = await extractFromFile(file);
      await persistSource({
        title: title.trim() || ext.title,
        content: ext.content,
        source_type: ext.source_type,
        url: null,
      });
      toast.success("تم استيراد الملف.");
      setTitle(""); setContent(""); setUrl(""); setShowForm(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  async function deleteSource(id: string) {
    if (!confirm("حذف هذا المصدر؟")) return;
    const cached = await offlineDb.sources.get(id);
    if (cached?.dirty) {
      await offlineDb.sources.delete(id);
      await offlineDb.syncQueue.where("entityId").equals(id).delete();
      setSources((s) => s.filter((x) => x.id !== id));
      if (activeId === id) { setActiveId(null); setChat([]); setChatId(null); setSummary(null); }
      toast.success("تم حذف المصدر المحلي قبل المزامنة.");
      return;
    }
    const { error } = await supabase.from("personal_sources").delete().eq("id", id);
    if (error) return toast.error(arabicErrorMessage(error, "تعذّر حذف المصدر."));
    await offlineDb.sources.delete(id);
    setSources((s) => s.filter((x) => x.id !== id));
    if (activeId === id) { setActiveId(null); setChat([]); setChatId(null); setSummary(null); }
    toast.success("تم الحذف.");
  }

  async function openSource(s: Source) {
    setActiveId(s.id);
    setChat([]); setSummary(null); setChatId(null);
    // load existing chat
    const { data: chatRow } = await supabase
      .from("source_chats")
      .select("id")
      .eq("user_id", user!.id)
      .eq("source_id", s.id)
      .maybeSingle();
    if (chatRow) {
      setChatId(chatRow.id);
      const { data: msgs } = await supabase
        .from("source_chat_messages")
        .select("id, role, content")
        .eq("chat_id", chatRow.id)
        .order("created_at", { ascending: true });
      setChat((msgs as ChatMessage[] | null) ?? []);
    }
  }

  async function ensureChatId(): Promise<string | null> {
    if (chatId) return chatId;
    if (!active) return null;
    const { data, error } = await supabase
      .from("source_chats")
      .insert({ user_id: user!.id, source_id: active.id, title: active.title })
      .select("id").single();
    if (error) { toast.error(arabicErrorMessage(error, "تعذّر إنشاء محادثة المصدر.")); return null; }
    setChatId(data.id);
    return data.id;
  }

  async function sendChat() {
    if (!chatInput.trim() || !active) return;
    const userMsg = chatInput.trim();
    setChatInput("");
    setChatBusy(true);
    const cid = await ensureChatId();
    if (!cid) { setChatBusy(false); return; }
    const tempUser: ChatMessage = { id: `tmp_${Date.now()}`, role: "user", content: userMsg };
    setChat((c) => [...c, tempUser]);
    await supabase.from("source_chat_messages").insert({ chat_id: cid, role: "user", content: userMsg });
    try {
      const reply = await chatWithContext(active.content, chat.map((m) => ({ role: m.role, content: m.content })), userMsg);
      const tempAss: ChatMessage = { id: `tmp_a_${Date.now()}`, role: "assistant", content: reply };
      setChat((c) => [...c, tempAss]);
      await supabase.from("source_chat_messages").insert({ chat_id: cid, role: "assistant", content: reply });
    } catch (e) {
      toast.error((e as Error).message);
    }
    setChatBusy(false);
  }

  async function summarize() {
    if (!active) return;
    setSummarizing(true);
    try {
      const r = await generateSummary(active.content, "medium");
      setSummary(r);
    } catch (e) { toast.error((e as Error).message); }
    setSummarizing(false);
  }

  async function awardBadge(code: string) {
    const { data: badge } = await supabase.from("badges").select("id").eq("code", code).maybeSingle();
    if (!badge) return;
    const { data: existing } = await supabase
      .from("student_badges").select("id")
      .eq("user_id", user!.id).eq("badge_id", badge.id).maybeSingle();
    if (existing) return;
    await supabase.from("student_badges").insert({ user_id: user!.id, badge_id: badge.id, source_type: "source" });
    toast.success("🏅 شارة جديدة!");
    void loadAll();
  }

  if (authLoading || loading) {
    return <main className="flex flex-1 items-center justify-center"><Loader2 className="size-6 animate-spin text-primary" /></main>;
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-extrabold sm:text-4xl">
            <NotebookIcon className="size-7 text-brand" /> دفتري الذكي
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            ارفع مصادرك الخاصة (نصوص، روابط، ملاحظات)، تحدّث معها، ولخّصها بالـAI.
          </p>
        </div>

        <div className="flex gap-1.5 rounded-xl bg-secondary/60 p-1.5">
          <button onClick={() => setTab("sources")} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition ${tab === "sources" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
            <FileText className="size-4" /> مصادري ({sources.length})
          </button>
          <button onClick={() => setTab("badges")} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition ${tab === "badges" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
            <Award className="size-4" /> شاراتي ({badges.length})
          </button>
        </div>

        {tab === "badges" ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {badges.length === 0 ? (
              <div className="col-span-full rounded-3xl border border-dashed border-border bg-card p-10 text-center">
                <Award className="mx-auto mb-3 size-10 text-brand" />
                <p className="text-lg font-bold">لا شارات بعد</p>
                <p className="mt-1 text-sm text-muted-foreground">أكمل دروسًا، اجتز اختبارات، وأضف مصادر لتحصيل الشارات.</p>
              </div>
            ) : badges.map((b) => (
              <div key={b.id} className="rounded-3xl border border-border bg-card p-5 shadow-soft">
                <div className="text-3xl">{b.badges.icon}</div>
                <h3 className="mt-2 text-lg font-bold">{b.badges.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{b.badges.description}</p>
                <p className="mt-2 text-xs font-bold text-brand">{b.badges.points} نقطة</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <div className="space-y-3">
              <Button variant="premium" className="w-full" onClick={() => setShowForm(!showForm)}>
                <Plus className="size-4" /> مصدر جديد
              </Button>
              {showForm && (
                <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { id: "text", label: "نص" },
                      { id: "url", label: "رابط" },
                      { id: "youtube", label: "YouTube" },
                      { id: "file", label: "ملف" },
                    ] as const).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setSourceType(t.id)}
                        className={`rounded-lg px-1.5 py-1.5 text-[11px] font-bold ${sourceType === t.id ? "bg-brand text-brand-foreground" : "bg-secondary text-muted-foreground"}`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {sourceType === "file" ? (
                    <div className="space-y-2">
                      <Label>اختر ملفًا (PDF / DOCX / TXT — حتى 20MB)</Label>
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-secondary/30 p-6 text-center text-sm font-bold text-muted-foreground transition hover:border-brand hover:text-brand">
                        {importing ? (
                          <>
                            <Loader2 className="size-6 animate-spin" />
                            جاري الاستخراج...
                          </>
                        ) : (
                          <>
                            <Upload className="size-6" />
                            انقر للاختيار
                          </>
                        )}
                        <input
                          type="file"
                          accept=".pdf,.docx,.txt,.md"
                          className="hidden"
                          disabled={importing}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleFileUpload(f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <p className="text-[11px] text-muted-foreground">سيُستخرج النص محليًا في متصفحك ثم يُحفظ كمصدر.</p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <Label>العنوان {sourceType === "youtube" && <span className="text-xs text-muted-foreground">(اختياري)</span>}</Label>
                        <Input value={title} onChange={(e) => setTitle(e.target.value)} />
                      </div>
                      {(sourceType === "url" || sourceType === "youtube") && (
                        <div className="space-y-1.5">
                          <Label className="flex items-center gap-1.5">
                            {sourceType === "youtube" && <Youtube className="size-3.5 text-brand" />}
                            الرابط
                          </Label>
                          <Input
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            dir="ltr"
                            placeholder={sourceType === "youtube" ? "https://youtube.com/watch?v=..." : "https://..."}
                          />
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <Label>{sourceType === "youtube" ? "ملاحظاتي (اختياري)" : "المحتوى / الملاحظات"}</Label>
                        <Textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} />
                      </div>
                      <Button
                        variant="premium"
                        className="w-full"
                        disabled={
                          saving ||
                          importing ||
                          (sourceType === "youtube" || sourceType === "url" ? !url.trim() : !title.trim())
                        }
                        onClick={() => void createSource()}
                      >
                        {(saving || importing) && <Loader2 className="size-4 animate-spin" />}
                        {sourceType === "youtube" ? "استيراد الفيديو" : sourceType === "url" ? "استخراج الرابط" : "حفظ"}
                      </Button>
                    </>
                  )}
                </div>
              )}
              <div className="space-y-2">
                {sources.map((s) => (
                  <button key={s.id} onClick={() => void openSource(s)} className={`group block w-full rounded-2xl border p-3 text-right transition ${activeId === s.id ? "border-brand bg-brand/5" : "border-border bg-card hover:bg-secondary/50"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold">{s.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{s.content || "—"}</p>
                      </div>
                      <span onClick={(e) => { e.stopPropagation(); void deleteSource(s.id); }} className="shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100">
                        <Trash2 className="size-4" />
                      </span>
                    </div>
                  </button>
                ))}
                {sources.length === 0 && !showForm && (
                  <p className="rounded-2xl border border-dashed border-border bg-card p-6 text-center text-sm text-muted-foreground">لا توجد مصادر بعد.</p>
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-card p-5 shadow-panel">
              {!active ? (
                <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center text-muted-foreground">
                  <Sparkles className="mb-3 size-10 text-brand" />
                  <p className="font-bold">اختر مصدرًا لبدء المحادثة والتلخيص.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-extrabold">{active.title}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">{active.content.length} حرف · آخر تحديث {new Date(active.updated_at).toLocaleDateString("ar")}</p>
                    </div>
                    <Button variant="soft" size="sm" disabled={summarizing} onClick={() => void summarize()}>
                      {summarizing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                      تلخيص
                    </Button>
                  </div>

                  {summary && (
                    <div className="rounded-2xl border border-brand/30 bg-brand/5 p-4">
                      <p className="text-sm font-bold text-brand">📌 الملخّص</p>
                      <p className="mt-2 text-sm leading-relaxed">{summary.summary}</p>
                      {summary.key_points.length > 0 && (
                        <ul className="mt-3 space-y-1 text-sm">
                          {summary.key_points.map((k, i) => <li key={i}>• {k}</li>)}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="rounded-2xl border border-border bg-secondary/30 p-4">
                    <p className="mb-2 flex items-center gap-1.5 text-sm font-bold"><MessageSquare className="size-4" /> اسأل المصدر</p>
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {chat.length === 0 && <p className="text-xs text-muted-foreground">اطرح سؤالًا حول المصدر، وسيجيب الـAI من محتواه فقط.</p>}
                      {chat.map((m) => (
                        <div key={m.id} className={`rounded-xl p-3 text-sm ${m.role === "user" ? "bg-brand/10 text-foreground" : "bg-card"}`}>
                          <p className="mb-1 text-[10px] font-bold text-muted-foreground">{m.role === "user" ? "أنت" : "المساعد"}</p>
                          <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                        </div>
                      ))}
                      {chatBusy && <div className="rounded-xl bg-card p-3 text-sm text-muted-foreground"><Loader2 className="inline size-3 animate-spin" /> يفكّر...</div>}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="اسأل عن المصدر..." onKeyDown={(e) => { if (e.key === "Enter") void sendChat(); }} disabled={chatBusy} />
                      <Button variant="premium" size="sm" disabled={chatBusy || !chatInput.trim()} onClick={() => void sendChat()}><Send className="size-4" /></Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

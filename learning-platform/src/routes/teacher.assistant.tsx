import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, Sparkles, Wand2, ArrowRight, Check, Edit3 } from "lucide-react";
import { generateCourseOutline } from "@/lib/ai";

export const Route = createFileRoute("/teacher/assistant")({
  head: () => ({ meta: [{ title: "مساعد المعلم الذكي — لوحة المعلم" }] }),
  component: TeacherAssistant,
});

type DraftLesson = {
  title: string;
  summary: string;
  content_text: string;
  duration_minutes: number;
  selected: boolean;
};

function TeacherAssistant() {
  const { user, role, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState("ثانوي");
  const [lessonCount, setLessonCount] = useState(6);
  const [generating, setGenerating] = useState(false);
  const [outline, setOutline] = useState<{
    course_title: string; course_description: string; lessons: DraftLesson[];
  } | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    // Wait for both auth AND role to settle (role===null means still loading from DB)
    if (authLoading || role === null) return;
    if (!user) { navigate({ to: "/auth", search: { redirect: "/teacher/assistant" } }); return; }
    if (role === "student") navigate({ to: "/courses" });
  }, [authLoading, user, role, navigate]);

  async function generate() {
    if (!topic.trim()) return;
    setGenerating(true);
    setOutline(null);
    try {
      const r = await generateCourseOutline(topic.trim(), level.trim(), lessonCount);
      setOutline({
        course_title: r.course_title,
        course_description: r.course_description,
        lessons: r.lessons.map((l) => ({ ...l, selected: true })),
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
    setGenerating(false);
  }

  function updateLesson(i: number, patch: Partial<DraftLesson>) {
    if (!outline) return;
    const ls = [...outline.lessons];
    ls[i] = { ...ls[i], ...patch };
    setOutline({ ...outline, lessons: ls });
  }

  async function publishCourse() {
    if (!outline || !user) return;
    setCreating(true);
    const { data: course, error } = await supabase
      .from("courses")
      .insert({
        teacher_id: user.id,
        title: outline.course_title,
        description: outline.course_description,
        level_label: level,
        is_published: false,
      })
      .select().single();
    if (error || !course) {
      setCreating(false);
      toast.error(error?.message ?? "فشل إنشاء الدورة");
      return;
    }
    const selected = outline.lessons.filter((l) => l.selected);
    if (selected.length > 0) {
      const rows = selected.map((l, i) => ({
        course_id: course.id,
        title: l.title,
        summary: l.summary,
        content_text: l.content_text,
        content_type: "text" as const,
        duration_minutes: l.duration_minutes,
        sort_order: i,
      }));
      const { error: lErr } = await supabase.from("lessons").insert(rows);
      if (lErr) {
        toast.error("فشل إضافة بعض الدروس: " + lErr.message);
      }
    }
    setCreating(false);
    toast.success("تم إنشاء الدورة من المساعد الذكي.");
    navigate({ to: "/teacher/$courseId", params: { courseId: course.id } });
  }

  if (authLoading || role === null) {
    return <main className="flex flex-1 items-center justify-center"><Loader2 className="size-6 animate-spin text-primary" /></main>;
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-extrabold sm:text-4xl">
              <Wand2 className="size-7 text-brand" /> المساعد الذكي للمعلم
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              صف الموضوع، ودع الـAI يصمّم لك دورة كاملة بالدروس والشروحات الجاهزة للمراجعة والنشر.
            </p>
          </div>
          <Link to="/teacher"><Button variant="soft" size="sm"><ArrowRight className="size-4" /> رجوع</Button></Link>
        </div>

        <div className="rounded-3xl border border-border bg-card p-6 shadow-panel">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>الموضوع</Label>
              <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="مثال: مقدّمة في الذكاء الاصطناعي للصف الحادي عشر" />
            </div>
            <div className="space-y-2">
              <Label>المستوى</Label>
              <Input value={level} onChange={(e) => setLevel(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>عدد الدروس</Label>
              <Input type="number" min={3} max={12} value={lessonCount} onChange={(e) => setLessonCount(Math.max(3, Math.min(12, parseInt(e.target.value) || 6)))} />
            </div>
          </div>
          <Button variant="premium" className="mt-4" disabled={generating || !topic.trim()} onClick={() => void generate()}>
            {generating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            توليد هيكل الدورة
          </Button>
        </div>

        {generating && (
          <div className="rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">
            <Loader2 className="mx-auto mb-3 size-8 animate-spin text-brand" />
            <p>يُنشئ الذكاء الاصطناعي دروسًا متكاملة...</p>
          </div>
        )}

        {outline && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-brand/30 bg-brand/5 p-5">
              <Label>عنوان الدورة</Label>
              <Input className="mt-2 text-lg font-bold" value={outline.course_title} onChange={(e) => setOutline({ ...outline, course_title: e.target.value })} />
              <Label className="mt-3 block">الوصف</Label>
              <Textarea className="mt-2" rows={2} value={outline.course_description} onChange={(e) => setOutline({ ...outline, course_description: e.target.value })} />
            </div>

            <h2 className="text-xl font-bold">الدروس المقترحة ({outline.lessons.filter(l => l.selected).length} مختار)</h2>
            <div className="space-y-3">
              {outline.lessons.map((l, i) => (
                <details key={i} className={`group rounded-2xl border p-4 transition ${l.selected ? "border-brand/40 bg-card" : "border-border bg-secondary/30"}`}>
                  <summary className="flex cursor-pointer items-center justify-between gap-3 list-none">
                    <div className="flex items-center gap-3">
                      <input type="checkbox" checked={l.selected} onClick={(e) => e.stopPropagation()} onChange={(e) => updateLesson(i, { selected: e.target.checked })} className="size-4 accent-brand" />
                      <span className="text-sm font-bold">{i + 1}. {l.title}</span>
                    </div>
                    <Edit3 className="size-4 text-muted-foreground transition group-open:rotate-90" />
                  </summary>
                  <div className="mt-4 space-y-3">
                    <div><Label>العنوان</Label><Input value={l.title} onChange={(e) => updateLesson(i, { title: e.target.value })} /></div>
                    <div><Label>الملخّص</Label><Input value={l.summary} onChange={(e) => updateLesson(i, { summary: e.target.value })} /></div>
                    <div><Label>المحتوى</Label><Textarea rows={6} value={l.content_text} onChange={(e) => updateLesson(i, { content_text: e.target.value })} /></div>
                    <div className="w-32"><Label>المدّة (دقائق)</Label><Input type="number" value={l.duration_minutes} onChange={(e) => updateLesson(i, { duration_minutes: parseInt(e.target.value) || 10 })} /></div>
                  </div>
                </details>
              ))}
            </div>

            <Button variant="premium" size="lg" className="w-full" disabled={creating} onClick={() => void publishCourse()}>
              {creating ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              إنشاء الدورة في حسابي
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  CheckCircle2,
  CloudOff,
  Download,
  GraduationCap,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { offlineDb } from "@/offline/db";
import { runOfflineFirstSync, type SyncSummary } from "@/sync/sync-engine";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "منصة التعلم بدون إنترنت" },
      {
        name: "description",
        content: "تعلّم عربي يعمل تحت ضغط ضعف الإنترنت — تقدّم محفوظ محليًا ومزامنة تلقائية.",
      },
      { property: "og:title", content: "منصة التعلم بدون إنترنت" },
      { property: "og:description", content: "تطبيق تعليمي عربي يعمل بثقة عند ضعف الاتصال." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { user, role } = useAuth();
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [cachedLessons, setCachedLessons] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [summary, setSummary] = useState<SyncSummary | null>(null);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    void refresh();
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  async function refresh() {
    const [q, l] = await Promise.all([
      offlineDb.syncQueue.where("status").anyOf("pending", "failed").count(),
      offlineDb.lessons.count(),
    ]);
    setQueued(q);
    setCachedLessons(l);
  }

  async function syncNow() {
    setSyncing(true);
    const s = await runOfflineFirstSync();
    setSummary(s);
    await refresh();
    setSyncing(false);
  }

  return (
    <main className="learning-shell flex-1 px-4 py-8 sm:px-6 lg:px-8" dir="rtl">
      <div className="mx-auto max-w-6xl space-y-10">
        {/* Hero */}
        <section className="rise-in rounded-[2rem] border border-border bg-card p-8 shadow-soft sm:p-12">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-bold text-secondary-foreground">
              <ShieldCheck className="size-3.5" />
              يعمل بدون إنترنت
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-bold">
              {online ? <Wifi className="size-3.5 text-primary" /> : <WifiOff className="size-3.5 text-warning" />}
              {online ? "أنت متصل الآن" : "أنت بدون إنترنت — كل شيء محفوظ"}
            </span>
          </div>

          <h1 className="mt-5 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl lg:text-6xl">
            تعلّم عربي هادئ يتكيّف مع الشبكة، لا العكس.
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
            دروس عربية تُحمَّل ديناميكيًا عند توفر الاتصال، وتعمل تلقائيًا من نسختك المحلية عند الانقطاع. التقدّم والاختبارات تُحفظ في طابور مزامنة آمن.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {user ? (
              <>
                <Link to="/courses">
                  <Button variant="premium" size="lg">
                    <BookOpen className="size-5" /> تصفح الدورات
                  </Button>
                </Link>
                {(role === "teacher" || role === "admin") && (
                  <Link to="/teacher">
                    <Button variant="soft" size="lg">
                      <LayoutDashboard className="size-5" /> لوحة المعلم
                    </Button>
                  </Link>
                )}
              </>
            ) : (
              <>
                <Link to="/auth">
                  <Button variant="premium" size="lg">
                    <Sparkles className="size-5" /> ابدأ مجانًا
                  </Button>
                </Link>
                <Link to="/auth">
                  <Button variant="soft" size="lg">
                    <GraduationCap className="size-5" /> أنا معلم
                  </Button>
                </Link>
              </>
            )}
          </div>
        </section>

        {/* Status + sync */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={Download} label="دروس محفوظة محليًا" value={`${cachedLessons}`} />
          <Stat icon={RefreshCw} label="عمليات بانتظار المزامنة" value={`${queued}`} />
          <Stat icon={CheckCircle2} label="آخر مزامنة ناجحة" value={summary ? `${summary.pushed}` : "—"} />
          <div className="rounded-3xl border border-border bg-card p-5 shadow-panel flex flex-col justify-between">
            <p className="text-sm font-semibold text-muted-foreground">حالة الاتصال</p>
            <div className="mt-2 flex items-center gap-2 text-base font-bold">
              {online ? (
                <><Wifi className="size-5 text-primary" /> متصل</>
              ) : (
                <><CloudOff className="size-5 text-warning" /> بدون نت</>
              )}
            </div>
            <Button variant="soft" size="sm" className="mt-3" onClick={() => void syncNow()} disabled={syncing || !online}>
              <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
              مزامنة الآن
            </Button>
          </div>
        </section>

        {/* Features */}
        <section>
          <h2 className="mb-5 text-2xl font-bold">لماذا هذه المنصة؟</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Feature
              icon={CloudOff}
              title="Offline-First حقيقي"
              desc="كل درس وكل تقدم يُحفظ في IndexedDB أولًا، ثم يُزامن لاحقًا."
            />
            <Feature
              icon={Zap}
              title="سريع تحت الضغط"
              desc="تجربة استخدام مصممة للحظات انقطاع الكهرباء وضعف الإشارة."
            />
            <Feature
              icon={ShieldCheck}
              title="بدون فقدان بيانات"
              desc="طابور مزامنة بمعرّف فريد لكل عملية يمنع التكرار ويعيد المحاولة."
            />
            <Feature
              icon={GraduationCap}
              title="للطلاب والمعلمين"
              desc="حسابات مستقلة، صلاحيات واضحة، ولوحة معلم لإدارة الدروس."
            />
            <Feature
              icon={BookOpen}
              title="عربي بالكامل"
              desc="واجهة RTL، خط IBM Plex Sans Arabic، ودعم إنجليزي عند الحاجة."
            />
            <Feature
              icon={Sparkles}
              title="قابل للتطوير"
              desc="كود نظيف على TanStack Start + Supabase + Dexie، جاهز لإضافات لاحقة."
            />
          </div>
        </section>
      </div>
    </main>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Wifi; label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-panel">
      <Icon className="mb-3 size-5 text-primary" />
      <p className="text-3xl font-extrabold">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function Feature({ icon: Icon, title, desc }: { icon: typeof Wifi; title: string; desc: string }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-panel">
      <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
        <Icon className="size-5" />
      </div>
      <h3 className="font-bold">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{desc}</p>
    </div>
  );
}

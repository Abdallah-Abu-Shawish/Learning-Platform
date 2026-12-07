# منصة التعلم بدون إنترنت — Offline First Learning Platform

تطبيق تعليمي عربي (RTL) يعمل بشكل كامل بدون إنترنت، ويزامن البيانات تلقائيًا عند عودة الاتصال.

## ✨ الميزات

- **Offline-first**: قاعدة بيانات محلية (IndexedDB عبر Dexie) لكل الدروس والتقدم.
- **مزامنة آمنة**: طابور عمليات بـ `clientEventId` فريد يمنع التكرار ويعيد المحاولة.
- **حسابات وصلاحيات**: تسجيل دخول/تسجيل بـ Supabase Auth، أدوار `student` / `teacher` / `admin`.
- **لوحة معلم**: إنشاء دورات ودروس، نشر/إخفاء، حذف.
- **تطبيق طالب**: تصفح الدورات، عرض الدرس، اختبار MCQ، حفظ التقدم محليًا.
- **PWA**: يمكن تثبيته على اللابتوب من المتصفح (Manifest فقط، بدون Service Worker تجنّبًا لمشاكل الكاش).

## 🛠️ التقنيات

- TanStack Start v1 + React 19 + Vite 7
- Tailwind CSS v4 (ألوان `oklch`)
- Supabase (Postgres + Auth + RLS)
- Dexie.js (IndexedDB)
- shadcn/ui + lucide-react

---

## 🚀 تشغيل المشروع محليًا على لابتوبك

### المتطلبات
- **Node.js 20+** (موصى به: استعمل [nvm](https://github.com/nvm-sh/nvm))
- **bun** (موصى به) أو npm. تثبيت bun:
  ```bash
  curl -fsSL https://bun.sh/install | bash
  ```

### الخطوات

1. **استنسخ المشروع** (من GitHub بعد ربطه عبر زر GitHub في Lovable):
   ```bash
   git clone <YOUR_GITHUB_URL>
   cd <PROJECT_FOLDER>
   ```

2. **ثبّت الاعتماديات**:
   ```bash
   bun install
   # أو: npm install
   ```

3. **أنشئ ملف `.env`** في جذر المشروع بالمحتوى التالي:
   ```env
   VITE_SUPABASE_URL=https://lqdnroqmkedfigdfverv.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxxZG5yb3Fta2VkZmlnZGZ2ZXJ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0ODI5MDAsImV4cCI6MjA5MzA1ODkwMH0.Z-0vmCAnRFE74yikcxN9yHo5anYWuLRcQyEY6h0uIzw
   VITE_SUPABASE_PROJECT_ID=lqdnroqmkedfigdfverv
   ```

   > هذه مفاتيح **عامة** (publishable) — آمنة للاستعمال في الواجهة الأمامية. الحماية الفعلية تأتي من سياسات RLS على قاعدة البيانات.

4. **شغّل خادم التطوير**:
   ```bash
   bun run dev
   # أو: npm run dev
   ```

5. افتح [http://localhost:3000](http://localhost:3000) في المتصفح.

### بناء نسخة الإنتاج
```bash
bun run build
bun run start
```

---

## 📦 تثبيت كتطبيق على اللابتوب (PWA)

1. افتح المنصة في **Chrome** أو **Edge**.
2. ستظهر أيقونة "تثبيت" في شريط العنوان (⊕)، أو من القائمة: **More tools → Create shortcut / Install**.
3. سيظهر التطبيق كأيقونة مستقلة على سطح المكتب ويُفتح كتطبيق منفرد.

> ملاحظة: هذا تثبيت "Manifest-only" — أي أن التشغيل الكامل بدون إنترنت يتم عبر IndexedDB لا عبر Service Worker كاش. هذا قرار مقصود لتجنّب مشاكل الكاش القديم.

---

## 🗄️ بنية المجلدات

```
src/
├── auth/
│   └── AuthProvider.tsx       ← Context للجلسة والدور
├── offline/
│   └── db.ts                  ← Dexie schema
├── sync/
│   └── sync-engine.ts         ← دفع طابور المزامنة
├── routes/
│   ├── __root.tsx             ← Header + AuthProvider
│   ├── index.tsx              ← الصفحة الرئيسية
│   ├── auth.tsx               ← دخول/تسجيل
│   ├── courses.index.tsx      ← قائمة الدورات
│   ├── courses.$courseId.tsx  ← تفاصيل الدورة
│   ├── lessons.$lessonId.tsx  ← عرض الدرس + اختبار
│   ├── teacher.index.tsx      ← لوحة المعلم
│   └── teacher.$courseId.tsx  ← إدارة دروس دورة
└── integrations/supabase/     ← (auto-generated, لا تعدّله)
```

## 👥 الأدوار

عند التسجيل تختار: **طالب** أو **معلم**. الدور يُحفظ في `user_roles` بشكل آمن. يمكن لمشرف (admin) رفعه يدويًا في قاعدة البيانات.

## 🔐 الأمان

- Row-Level Security مفعّل على كل الجداول.
- المعلم يرى/يعدّل دوراته فقط.
- الطالب يرى الدورات المنشورة فقط، ويعدّل تقدمه فقط.
- دالة `has_role` بـ `SECURITY DEFINER` لمنع الـ recursive RLS.

---

تم البناء على [Lovable](https://lovable.dev).

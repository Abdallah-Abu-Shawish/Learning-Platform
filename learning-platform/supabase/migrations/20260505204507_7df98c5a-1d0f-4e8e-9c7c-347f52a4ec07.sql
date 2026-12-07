-- Teacher subscription gate for admin-managed monetization
create table if not exists public.teacher_subscriptions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null unique,
  status text not null default 'trial',
  plan_name text not null default 'teacher_starter',
  monthly_fee integer not null default 0,
  currency text not null default 'JOD',
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  can_publish boolean not null default true,
  can_create_courses boolean not null default true,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.teacher_subscriptions enable row level security;

create policy "Teachers can view their own subscription"
on public.teacher_subscriptions
for select
to authenticated
using (teacher_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "Admins manage teacher subscriptions"
on public.teacher_subscriptions
for all
to authenticated
using (public.has_role(auth.uid(), 'admin'))
with check (public.has_role(auth.uid(), 'admin'));

create trigger update_teacher_subscriptions_updated_at
before update on public.teacher_subscriptions
for each row execute function public.update_updated_at_column();

-- Safer teacher access helpers used by the app and RLS policies
create or replace function public.teacher_can_create(_teacher_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select ts.can_create_courses and ts.status in ('trial', 'active', 'paid')
    from public.teacher_subscriptions ts
    where ts.teacher_id = _teacher_id
  ), true)
$$;

create or replace function public.teacher_can_publish(_teacher_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select ts.can_publish and ts.status in ('trial', 'active', 'paid')
    from public.teacher_subscriptions ts
    where ts.teacher_id = _teacher_id
  ), true)
$$;

-- Enforce subscription status when teachers create/update/publish courses
drop policy if exists "Teachers can create courses" on public.courses;
create policy "Teachers can create courses"
on public.courses
for insert
to authenticated
with check (
  teacher_id = auth.uid()
  and (public.has_role(auth.uid(), 'teacher') or public.has_role(auth.uid(), 'admin'))
  and (public.teacher_can_create(auth.uid()) or public.has_role(auth.uid(), 'admin'))
);

drop policy if exists "Teachers can update their courses" on public.courses;
create policy "Teachers can update their courses"
on public.courses
for update
to authenticated
using ((teacher_id = auth.uid()) or public.has_role(auth.uid(), 'admin'))
with check (
  ((teacher_id = auth.uid()) or public.has_role(auth.uid(), 'admin'))
  and ((is_published = false) or public.teacher_can_publish(teacher_id) or public.has_role(auth.uid(), 'admin'))
);

-- Multi-type quiz questions
alter table public.quiz_questions
  add column if not exists question_type text not null default 'single_choice',
  add column if not exists correct_options jsonb not null default '[]'::jsonb,
  add column if not exists answer_text text not null default '',
  add column if not exists points integer not null default 1,
  add column if not exists grading_hint text not null default '';

create index if not exists idx_quiz_questions_type on public.quiz_questions(question_type);

-- Student badges and progress achievements
create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text not null default '',
  icon text not null default 'award',
  color text not null default 'brand',
  points integer not null default 10,
  created_at timestamptz not null default now()
);

alter table public.badges enable row level security;

create policy "Badges are visible to signed in users"
on public.badges
for select
to authenticated
using (true);

create policy "Admins manage badges"
on public.badges
for all
to authenticated
using (public.has_role(auth.uid(), 'admin'))
with check (public.has_role(auth.uid(), 'admin'));

create table if not exists public.student_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  badge_id uuid not null,
  earned_at timestamptz not null default now(),
  source_type text not null default 'manual',
  source_id uuid,
  unique(user_id, badge_id)
);

alter table public.student_badges enable row level security;

create policy "Students view their own earned badges"
on public.student_badges
for select
to authenticated
using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "Students can record their earned badges"
on public.student_badges
for insert
to authenticated
with check (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "Admins manage earned badges"
on public.student_badges
for all
to authenticated
using (public.has_role(auth.uid(), 'admin'))
with check (public.has_role(auth.uid(), 'admin'));

insert into public.badges (code, title, description, icon, color, points)
values
  ('first_lesson', 'أول درس', 'أكملت أول درس على المنصة.', 'book-open-check', 'brand', 10),
  ('quiz_passed', 'نجاح في اختبار', 'اجتزت اختبارًا بدرجة النجاح أو أكثر.', 'badge-check', 'success', 20),
  ('offline_ready', 'جاهز بدون إنترنت', 'حفظت درسًا للمذاكرة بدون إنترنت.', 'wifi-off', 'info', 15),
  ('card_reviewer', 'مراجع نشيط', 'راجعت بطاقات تعليمية بنظام التكرار المتباعد.', 'layers', 'warning', 15),
  ('source_builder', 'باحث منظّم', 'أضفت مصدرًا شخصيًا إلى دفتر الطالب.', 'folder-plus', 'brand', 10)
on conflict (code) do update set
  title = excluded.title,
  description = excluded.description,
  icon = excluded.icon,
  color = excluded.color,
  points = excluded.points;
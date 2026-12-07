-- Phases 5-14 additive hardening: leaderboard snapshots, admin analytics helpers,
-- safer public ranking access, and quiz/exam extensibility.

create table if not exists public.leaderboard_snapshots (
  id uuid primary key default gen_random_uuid(),
  scope text not null default 'overall' check (scope in ('overall', 'weekly', 'monthly')),
  grade_id uuid references public.curriculum_grades(id) on delete set null,
  semester integer check (semester in (1, 2)),
  entries jsonb not null default '[]'::jsonb,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_leaderboard_snapshots_scope
  on public.leaderboard_snapshots(scope, grade_id, semester, generated_at desc);

alter table public.leaderboard_snapshots enable row level security;

create policy "Leaderboard snapshots are readable"
  on public.leaderboard_snapshots for select to authenticated
  using (true);

create policy "Admins manage leaderboard snapshots"
  on public.leaderboard_snapshots for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

alter table public.quizzes
  add column if not exists quiz_scope text not null default 'lesson'
    check (quiz_scope in ('lesson', 'unit', 'semester_exam', 'practice')),
  add column if not exists curriculum_unit_id uuid references public.curriculum_units(id) on delete set null,
  add column if not exists generated_by uuid,
  add column if not exists is_ai_generated boolean not null default false;

create index if not exists idx_quizzes_scope
  on public.quizzes(quiz_scope, lesson_id, curriculum_unit_id);

create table if not exists public.platform_analytics_snapshots (
  id uuid primary key default gen_random_uuid(),
  metrics jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.platform_analytics_snapshots enable row level security;

create policy "Admins read analytics snapshots"
  on public.platform_analytics_snapshots for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "Admins manage analytics snapshots"
  on public.platform_analytics_snapshots for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create or replace function public.get_leaderboard(
  _grade_id uuid default null,
  _semester integer default null,
  _limit integer default 30
) returns table (
  rank integer,
  user_id uuid,
  display_name text,
  grade_name text,
  semester integer,
  points integer,
  weekly_points integer,
  monthly_points integer
)
language sql
security definer
set search_path = public
as $$
  with earned as (
    select
      pt.user_id,
      coalesce(sum(pt.points_change) filter (
        where pt.points_change > 0
          and pt.created_at >= now() - interval '7 days'
      ), 0)::integer as weekly_points,
      coalesce(sum(pt.points_change) filter (
        where pt.points_change > 0
          and pt.created_at >= now() - interval '30 days'
      ), 0)::integer as monthly_points
    from public.points_transactions pt
    group by pt.user_id
  ),
  ranked as (
    select
      spb.user_id,
      coalesce(nullif(p.display_name, ''), 'طالب مجتهد') as safe_name,
      cg.name_ar as grade_name,
      p.student_semester as semester,
      spb.balance,
      coalesce(e.weekly_points, 0) as weekly_points,
      coalesce(e.monthly_points, 0) as monthly_points,
      row_number() over (order by spb.balance desc, coalesce(e.monthly_points, 0) desc, spb.updated_at asc) as row_rank
    from public.student_point_balances spb
    left join public.profiles p on p.user_id = spb.user_id
    left join public.curriculum_grades cg on cg.id = p.student_grade_id
    left join earned e on e.user_id = spb.user_id
    where spb.balance > 0
      and (_grade_id is null or p.student_grade_id = _grade_id)
      and (_semester is null or p.student_semester = _semester)
  )
  select
    row_rank::integer as rank,
    ranked.user_id,
    safe_name as display_name,
    ranked.grade_name,
    ranked.semester,
    ranked.balance::integer as points,
    ranked.weekly_points,
    ranked.monthly_points
  from ranked
  order by row_rank
  limit least(greatest(_limit, 1), 100);
$$;

revoke all on function public.get_leaderboard(uuid, integer, integer) from public, anon;
grant execute on function public.get_leaderboard(uuid, integer, integer) to authenticated;

create or replace function public.admin_platform_metrics()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_metrics jsonb;
begin
  if v_actor is null or not public.has_role(v_actor, 'admin') then
    raise exception 'Not authorized';
  end if;

  select jsonb_build_object(
    'total_users', (select count(*) from public.profiles),
    'students', (select count(distinct user_id) from public.user_roles where role = 'student'),
    'teachers', (select count(distinct user_id) from public.user_roles where role = 'teacher'),
    'admins', (select count(distinct user_id) from public.user_roles where role = 'admin'),
    'courses', (select count(*) from public.courses),
    'lessons', (select count(*) from public.lessons),
    'curriculum_books', (select count(*) from public.curriculum_books),
    'curriculum_lessons', (select count(*) from public.curriculum_lessons),
    'quiz_attempts', (select count(*) from public.quiz_attempts where completed),
    'ai_requests', (select count(*) from public.generated_ai_outputs),
    'total_points_earned', (select coalesce(sum(points_change), 0) from public.points_transactions where points_change > 0),
    'total_points_spent', (select coalesce(abs(sum(points_change)), 0) from public.points_transactions where points_change < 0)
  ) into v_metrics;

  return v_metrics;
end;
$$;

revoke all on function public.admin_platform_metrics() from public, anon;
grant execute on function public.admin_platform_metrics() to authenticated;

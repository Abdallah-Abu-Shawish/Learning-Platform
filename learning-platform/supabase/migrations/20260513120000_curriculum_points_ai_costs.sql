-- Phase 1-4 foundation: official curriculum hierarchy, source import pipeline,
-- configurable student points, and point-gated AI outputs.

create table if not exists public.curriculum_grades (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ar text not null,
  sort_order integer not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.curriculum_tracks (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.curriculum_grades(id) on delete cascade,
  code text not null,
  name_ar text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (grade_id, code)
);

create table if not exists public.curriculum_subjects (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.curriculum_grades(id) on delete cascade,
  track_id uuid references public.curriculum_tracks(id) on delete set null,
  semester integer not null check (semester in (1, 2)),
  code text,
  name_ar text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curriculum_source_files (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid,
  storage_bucket text not null default 'curriculum-sources',
  storage_path text,
  public_url text,
  file_name text not null,
  mime_type text,
  file_size_bytes bigint,
  source_type text not null default 'text' check (source_type in ('pdf', 'docx', 'txt', 'md', 'image', 'manual', 'other')),
  extraction_status text not null default 'pending' check (extraction_status in ('pending', 'extracted', 'manual_required', 'failed')),
  extraction_error text,
  extracted_text text not null default '',
  grade_id uuid references public.curriculum_grades(id) on delete set null,
  track_id uuid references public.curriculum_tracks(id) on delete set null,
  semester integer check (semester in (1, 2)),
  subject_id uuid references public.curriculum_subjects(id) on delete set null,
  book_id uuid,
  unit_id uuid,
  lesson_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curriculum_books (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.curriculum_subjects(id) on delete cascade,
  source_file_id uuid references public.curriculum_source_files(id) on delete set null,
  title_ar text not null,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curriculum_units (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.curriculum_books(id) on delete cascade,
  source_file_id uuid references public.curriculum_source_files(id) on delete set null,
  title_ar text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.curriculum_lessons (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.curriculum_units(id) on delete cascade,
  source_file_id uuid references public.curriculum_source_files(id) on delete set null,
  title_ar text not null,
  summary text not null default '',
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lesson_parts (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.curriculum_lessons(id) on delete cascade,
  source_file_id uuid references public.curriculum_source_files(id) on delete set null,
  title_ar text not null,
  content_text text not null default '',
  chunk_index integer not null default 0,
  sort_order integer not null default 0,
  word_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'profiles') then
    alter table public.profiles
      add column if not exists student_grade_id uuid references public.curriculum_grades(id) on delete set null,
      add column if not exists student_track_id uuid references public.curriculum_tracks(id) on delete set null,
      add column if not exists student_semester integer check (student_semester in (1, 2));
  end if;
end $$;

alter table public.curriculum_source_files
  add constraint curriculum_source_files_book_id_fkey
  foreign key (book_id) references public.curriculum_books(id) on delete set null;

alter table public.curriculum_source_files
  add constraint curriculum_source_files_unit_id_fkey
  foreign key (unit_id) references public.curriculum_units(id) on delete set null;

alter table public.curriculum_source_files
  add constraint curriculum_source_files_lesson_id_fkey
  foreign key (lesson_id) references public.curriculum_lessons(id) on delete set null;

create index if not exists idx_curriculum_tracks_grade on public.curriculum_tracks(grade_id, sort_order);
create index if not exists idx_curriculum_subjects_path on public.curriculum_subjects(grade_id, track_id, semester, sort_order);
create index if not exists idx_curriculum_books_subject on public.curriculum_books(subject_id, sort_order);
create index if not exists idx_curriculum_units_book on public.curriculum_units(book_id, sort_order);
create index if not exists idx_curriculum_lessons_unit on public.curriculum_lessons(unit_id, sort_order);
create index if not exists idx_lesson_parts_lesson on public.lesson_parts(lesson_id, sort_order);
create index if not exists idx_curriculum_source_assignment on public.curriculum_source_files(grade_id, track_id, semester, subject_id, book_id, unit_id, lesson_id);

create trigger trg_curriculum_subjects_updated
before update on public.curriculum_subjects
for each row execute function public.update_updated_at_column();

create trigger trg_curriculum_source_files_updated
before update on public.curriculum_source_files
for each row execute function public.update_updated_at_column();

create trigger trg_curriculum_books_updated
before update on public.curriculum_books
for each row execute function public.update_updated_at_column();

create trigger trg_curriculum_units_updated
before update on public.curriculum_units
for each row execute function public.update_updated_at_column();

create trigger trg_curriculum_lessons_updated
before update on public.curriculum_lessons
for each row execute function public.update_updated_at_column();

create trigger trg_lesson_parts_updated
before update on public.lesson_parts
for each row execute function public.update_updated_at_column();

insert into public.curriculum_grades (code, name_ar, sort_order) values
  ('grade_1', 'الصف الأول', 1),
  ('grade_2', 'الصف الثاني', 2),
  ('grade_3', 'الصف الثالث', 3),
  ('grade_4', 'الصف الرابع', 4),
  ('grade_5', 'الصف الخامس', 5),
  ('grade_6', 'الصف السادس', 6),
  ('grade_7', 'الصف السابع', 7),
  ('grade_8', 'الصف الثامن', 8),
  ('grade_9', 'الصف التاسع', 9),
  ('grade_10', 'الصف العاشر', 10),
  ('grade_11', 'الصف الحادي عشر', 11)
on conflict (code) do update
set name_ar = excluded.name_ar,
    sort_order = excluded.sort_order,
    is_active = true;

insert into public.curriculum_tracks (grade_id, code, name_ar, sort_order)
select g.id, t.code, t.name_ar, t.sort_order
from public.curriculum_grades g
cross join (values
  ('scientific', 'العلمي', 1),
  ('literary', 'الأدبي', 2),
  ('sharia', 'الشرعي', 3),
  ('industrial', 'الصناعي', 4),
  ('commercial', 'التجاري', 5),
  ('other', 'مسارات مستقبلية', 99)
) as t(code, name_ar, sort_order)
where g.code = 'grade_11'
on conflict (grade_id, code) do update
set name_ar = excluded.name_ar,
    sort_order = excluded.sort_order,
    is_active = true;

create table if not exists public.point_rules (
  code text primary key,
  title_ar text not null,
  points integer not null,
  daily_limit integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.student_point_balances (
  user_id uuid primary key,
  balance integer not null default 0 check (balance >= 0),
  lifetime_earned integer not null default 0 check (lifetime_earned >= 0),
  lifetime_spent integer not null default 0 check (lifetime_spent >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  last_activity_date date,
  updated_at timestamptz not null default now()
);

create table if not exists public.points_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  action_type text not null,
  points_change integer not null,
  reason text not null default '',
  related_course_id uuid references public.courses(id) on delete set null,
  related_lesson_id uuid references public.lessons(id) on delete set null,
  related_quiz_id uuid references public.quizzes(id) on delete set null,
  related_curriculum_lesson_id uuid references public.curriculum_lessons(id) on delete set null,
  related_lesson_part_id uuid references public.lesson_parts(id) on delete set null,
  idempotency_key text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_points_transactions_idempotency
  on public.points_transactions(user_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists idx_points_transactions_user_created
  on public.points_transactions(user_id, created_at desc);

create index if not exists idx_points_transactions_action_created
  on public.points_transactions(action_type, created_at desc);

create table if not exists public.ai_feature_costs (
  feature_code text primary key,
  title_ar text not null,
  cost_points integer not null check (cost_points >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.generated_ai_outputs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  feature_code text not null references public.ai_feature_costs(feature_code) on delete restrict,
  lesson_id uuid references public.lessons(id) on delete set null,
  curriculum_lesson_id uuid references public.curriculum_lessons(id) on delete set null,
  lesson_part_id uuid references public.lesson_parts(id) on delete set null,
  source_file_id uuid references public.curriculum_source_files(id) on delete set null,
  prompt_hash text,
  output_text text not null default '',
  output_json jsonb not null default '{}'::jsonb,
  cost_points integer not null default 0 check (cost_points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_generated_ai_outputs_user_feature
  on public.generated_ai_outputs(user_id, feature_code, created_at desc);

create index if not exists idx_generated_ai_outputs_lesson
  on public.generated_ai_outputs(lesson_id, feature_code, created_at desc);

create trigger trg_point_rules_updated
before update on public.point_rules
for each row execute function public.update_updated_at_column();

create trigger trg_ai_feature_costs_updated
before update on public.ai_feature_costs
for each row execute function public.update_updated_at_column();

create trigger trg_generated_ai_outputs_updated
before update on public.generated_ai_outputs
for each row execute function public.update_updated_at_column();

insert into public.point_rules (code, title_ar, points, daily_limit) values
  ('lesson_completed', 'إكمال درس', 5, null),
  ('lesson_quiz_passed', 'اجتياز اختبار درس', 10, null),
  ('quiz_high_score_bonus', 'مكافأة 80% أو أكثر', 5, null),
  ('unit_completed', 'إكمال وحدة', 25, null),
  ('semester_exam_completed', 'إكمال اختبار فصل', 50, null),
  ('flashcards_reviewed', 'مراجعة بطاقات تعليمية', 5, 20),
  ('daily_learning_streak', 'استمرارية تعلم يومية', 5, 5),
  ('first_perfect_quiz', 'أول محاولة كاملة في اختبار', 15, null)
on conflict (code) do update
set title_ar = excluded.title_ar,
    points = excluded.points,
    daily_limit = excluded.daily_limit,
    is_active = true;

insert into public.ai_feature_costs (feature_code, title_ar, cost_points) values
  ('lesson_summary', 'تلخيص الدرس', 15),
  ('simple_explanation', 'شرح مبسط للدرس', 20),
  ('ask_ai_question', 'سؤال الذكاء الاصطناعي', 5),
  ('flashcards', 'توليد بطاقات تعليمية', 20),
  ('mind_map', 'توليد خريطة ذهنية', 25),
  ('practice_quiz', 'توليد اختبار تدريبي', 20),
  ('revision_guide', 'توليد دليل مراجعة', 25),
  ('audio_script', 'نص شرح صوتي', 30)
on conflict (feature_code) do update
set title_ar = excluded.title_ar,
    cost_points = excluded.cost_points,
    is_active = true;

alter table public.curriculum_grades enable row level security;
alter table public.curriculum_tracks enable row level security;
alter table public.curriculum_subjects enable row level security;
alter table public.curriculum_source_files enable row level security;
alter table public.curriculum_books enable row level security;
alter table public.curriculum_units enable row level security;
alter table public.curriculum_lessons enable row level security;
alter table public.lesson_parts enable row level security;
alter table public.point_rules enable row level security;
alter table public.student_point_balances enable row level security;
alter table public.points_transactions enable row level security;
alter table public.ai_feature_costs enable row level security;
alter table public.generated_ai_outputs enable row level security;

create policy "Curriculum grades are readable"
  on public.curriculum_grades for select to authenticated
  using (is_active or public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Admins and teachers manage grades"
  on public.curriculum_grades for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Curriculum tracks are readable"
  on public.curriculum_tracks for select to authenticated
  using (is_active or public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Admins and teachers manage tracks"
  on public.curriculum_tracks for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Curriculum subjects are readable"
  on public.curriculum_subjects for select to authenticated
  using (is_active or public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Admins and teachers manage subjects"
  on public.curriculum_subjects for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Published books are readable"
  on public.curriculum_books for select to authenticated
  using (is_published or public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Admins and teachers manage books"
  on public.curriculum_books for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Units follow book visibility"
  on public.curriculum_units for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'teacher')
    or exists (
      select 1 from public.curriculum_books b
      where b.id = curriculum_units.book_id and b.is_published
    )
  );

create policy "Admins and teachers manage units"
  on public.curriculum_units for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Lessons follow publication visibility"
  on public.curriculum_lessons for select to authenticated
  using (
    is_published
    or public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'teacher')
  );

create policy "Admins and teachers manage curriculum lessons"
  on public.curriculum_lessons for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Lesson parts follow lesson visibility"
  on public.lesson_parts for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'teacher')
    or exists (
      select 1 from public.curriculum_lessons l
      where l.id = lesson_parts.lesson_id and l.is_published
    )
  );

create policy "Admins and teachers manage lesson parts"
  on public.lesson_parts for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create policy "Curriculum sources readable by staff or uploader"
  on public.curriculum_source_files for select to authenticated
  using (
    uploaded_by = auth.uid()
    or public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'teacher')
  );

create policy "Admins and teachers create curriculum sources"
  on public.curriculum_source_files for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  );

create policy "Admins and teachers update curriculum sources"
  on public.curriculum_source_files for update to authenticated
  using (uploaded_by = auth.uid() or public.has_role(auth.uid(), 'admin'))
  with check (uploaded_by = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "Point rules readable"
  on public.point_rules for select to authenticated
  using (true);

create policy "Admins manage point rules"
  on public.point_rules for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create policy "Users view own point balance"
  on public.student_point_balances for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "Users view own point transactions"
  on public.points_transactions for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "AI costs readable"
  on public.ai_feature_costs for select to authenticated
  using (true);

create policy "Admins manage AI costs"
  on public.ai_feature_costs for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create policy "Users manage own AI outputs"
  on public.generated_ai_outputs for all to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (user_id = auth.uid() or public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

create or replace function public.award_student_points(
  _action_type text,
  _reason text default null,
  _points integer default null,
  _related_course_id uuid default null,
  _related_lesson_id uuid default null,
  _related_quiz_id uuid default null,
  _idempotency_key text default null,
  _metadata jsonb default '{}'::jsonb,
  _target_user_id uuid default null,
  _related_curriculum_lesson_id uuid default null,
  _related_lesson_part_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_user uuid := coalesce(_target_user_id, auth.uid());
  v_is_admin boolean := false;
  v_existing public.points_transactions%rowtype;
  v_rule record;
  v_points integer;
  v_today_total integer := 0;
  v_balance integer;
  v_streak integer;
begin
  if v_actor is null then
    raise exception 'Not authenticated';
  end if;

  v_is_admin := public.has_role(v_actor, 'admin');
  if v_user <> v_actor and not v_is_admin then
    raise exception 'Only admins can adjust another user points';
  end if;

  if _idempotency_key is not null then
    select * into v_existing
    from public.points_transactions
    where user_id = v_user and idempotency_key = _idempotency_key
    limit 1;

    if found then
      select balance into v_balance from public.student_point_balances where user_id = v_user;
      return jsonb_build_object(
        'awarded', false,
        'duplicate', true,
        'points_change', v_existing.points_change,
        'balance', coalesce(v_balance, 0)
      );
    end if;
  end if;

  if _points is not null and (_points < 0 or v_is_admin) then
    v_points := _points;
  else
    select * into v_rule
    from public.point_rules
    where code = _action_type and is_active
    limit 1;

    if not found then
      raise exception 'Point rule is not configured: %', _action_type;
    end if;

    v_points := v_rule.points;

    if v_points > 0 and v_rule.daily_limit is not null then
      select coalesce(sum(points_change), 0) into v_today_total
      from public.points_transactions
      where user_id = v_user
        and action_type = _action_type
        and points_change > 0
        and created_at >= date_trunc('day', now());

      if v_today_total >= v_rule.daily_limit then
        select balance into v_balance from public.student_point_balances where user_id = v_user;
        return jsonb_build_object(
          'awarded', false,
          'daily_limit_reached', true,
          'points_change', 0,
          'balance', coalesce(v_balance, 0)
        );
      end if;

      v_points := least(v_points, v_rule.daily_limit - v_today_total);
    end if;
  end if;

  insert into public.student_point_balances(user_id)
  values (v_user)
  on conflict (user_id) do nothing;

  if v_points < 0 then
    update public.student_point_balances
    set balance = balance + v_points,
        lifetime_spent = lifetime_spent + abs(v_points),
        updated_at = now()
    where user_id = v_user
      and balance + v_points >= 0
    returning balance into v_balance;

    if not found then
      raise exception 'Insufficient points';
    end if;
  else
    update public.student_point_balances
    set balance = balance + v_points,
        lifetime_earned = lifetime_earned + v_points,
        current_streak = case
          when v_points <= 0 then current_streak
          when last_activity_date = current_date then current_streak
          when last_activity_date = current_date - 1 then greatest(current_streak + 1, 1)
          else 1
        end,
        last_activity_date = case when v_points > 0 then current_date else last_activity_date end,
        updated_at = now()
    where user_id = v_user
    returning balance, current_streak into v_balance, v_streak;
  end if;

  insert into public.points_transactions (
    user_id,
    action_type,
    points_change,
    reason,
    related_course_id,
    related_lesson_id,
    related_quiz_id,
    related_curriculum_lesson_id,
    related_lesson_part_id,
    idempotency_key,
    metadata
  ) values (
    v_user,
    _action_type,
    v_points,
    coalesce(_reason, ''),
    _related_course_id,
    _related_lesson_id,
    _related_quiz_id,
    _related_curriculum_lesson_id,
    _related_lesson_part_id,
    _idempotency_key,
    coalesce(_metadata, '{}'::jsonb)
  );

  return jsonb_build_object(
    'awarded', v_points <> 0,
    'duplicate', false,
    'points_change', v_points,
    'balance', coalesce(v_balance, 0),
    'streak', coalesce(v_streak, (select current_streak from public.student_point_balances where user_id = v_user))
  );
end;
$$;

create or replace function public.spend_ai_points(
  _feature_code text,
  _related_lesson_id uuid default null,
  _output_id uuid default null,
  _metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_cost integer;
  v_title text;
  v_result jsonb;
begin
  if v_actor is null then
    raise exception 'Not authenticated';
  end if;

  select cost_points, title_ar into v_cost, v_title
  from public.ai_feature_costs
  where feature_code = _feature_code and is_active
  limit 1;

  if not found then
    raise exception 'AI feature cost is not configured: %', _feature_code;
  end if;

  if public.has_role(v_actor, 'admin') or public.has_role(v_actor, 'teacher') then
    return jsonb_build_object(
      'free', true,
      'cost', 0,
      'balance', null,
      'message', 'teacher_or_admin_access'
    );
  end if;

  v_result := public.award_student_points(
    _action_type := 'ai_' || _feature_code,
    _reason := 'استخدام أداة AI: ' || coalesce(v_title, _feature_code),
    _points := -v_cost,
    _related_lesson_id := _related_lesson_id,
    _idempotency_key := case
      when _output_id is not null then 'ai:' || _feature_code || ':' || _output_id::text
      else null
    end,
    _metadata := coalesce(_metadata, '{}'::jsonb)
  );

  return v_result || jsonb_build_object('free', false, 'cost', v_cost);
end;
$$;

revoke all on function public.award_student_points(text, text, integer, uuid, uuid, uuid, text, jsonb, uuid, uuid, uuid) from public, anon;
grant execute on function public.award_student_points(text, text, integer, uuid, uuid, uuid, text, jsonb, uuid, uuid, uuid) to authenticated;

revoke all on function public.spend_ai_points(text, uuid, uuid, jsonb) from public, anon;
grant execute on function public.spend_ai_points(text, uuid, uuid, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'curriculum-sources',
  'curriculum-sources',
  false,
  52428800,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'text/markdown',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Curriculum source files are readable by signed in users"
  on storage.objects for select to authenticated
  using (bucket_id = 'curriculum-sources');

create policy "Admins and teachers upload curriculum sources"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'curriculum-sources'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  );

create policy "Admins and teachers update own curriculum sources"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'curriculum-sources'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role(auth.uid(), 'admin'))
  )
  with check (
    bucket_id = 'curriculum-sources'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role(auth.uid(), 'admin'))
  );

create policy "Admins delete curriculum source files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'curriculum-sources' and public.has_role(auth.uid(), 'admin'));

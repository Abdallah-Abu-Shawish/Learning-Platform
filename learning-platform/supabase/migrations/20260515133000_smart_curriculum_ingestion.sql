-- Smart curriculum ingestion: page-image-first extraction, reviewed final content,
-- and curriculum-level assessments.

alter table public.curriculum_book_pages
  add column if not exists page_type text not null default 'unknown',
  add column if not exists quality_flags jsonb not null default '[]'::jsonb,
  add column if not exists needs_manual_review boolean not null default false,
  add column if not exists ai_interpreted_content jsonb not null default '{}'::jsonb,
  add column if not exists final_approved_content jsonb not null default '{}'::jsonb,
  add column if not exists student_facing_text text not null default '';

alter table public.curriculum_lessons
  add column if not exists student_intro text not null default '',
  add column if not exists student_explanation text not null default '',
  add column if not exists key_points jsonb not null default '[]'::jsonb,
  add column if not exists common_mistakes jsonb not null default '[]'::jsonb,
  add column if not exists revision_text text not null default '',
  add column if not exists classified_content jsonb not null default '{}'::jsonb,
  add column if not exists source_quality_status text not null default 'ready',
  add column if not exists quality_flags jsonb not null default '[]'::jsonb;

drop index if exists public.quizzes_lesson_id_unique;
drop index if exists quizzes_lesson_id_unique;

alter table public.quizzes
  alter column lesson_id drop not null,
  add column if not exists curriculum_lesson_id uuid references public.curriculum_lessons(id) on delete cascade,
  add column if not exists curriculum_book_id uuid references public.curriculum_books(id) on delete cascade,
  add column if not exists source_references jsonb not null default '[]'::jsonb;

alter table public.quizzes
  drop constraint if exists quizzes_quiz_scope_check;

alter table public.quizzes
  add constraint quizzes_quiz_scope_check
  check (quiz_scope in (
    'lesson',
    'lesson_part',
    'unit',
    'multi_unit',
    'semester_exam',
    'final_review',
    'practice'
  ));

alter table public.quiz_questions
  add column if not exists difficulty text not null default 'medium',
  add column if not exists related_curriculum_lesson_id uuid references public.curriculum_lessons(id) on delete set null,
  add column if not exists related_curriculum_unit_id uuid references public.curriculum_units(id) on delete set null,
  add column if not exists source_reference jsonb not null default '{}'::jsonb,
  add column if not exists image_data_url text;

create index if not exists idx_curriculum_book_pages_review_status
  on public.curriculum_book_pages(book_id, needs_manual_review, page_type);

create index if not exists idx_curriculum_lessons_quality_status
  on public.curriculum_lessons(source_quality_status, is_published);

create index if not exists idx_quizzes_curriculum_lesson
  on public.quizzes(curriculum_lesson_id, quiz_scope);

create index if not exists idx_quizzes_curriculum_unit
  on public.quizzes(curriculum_unit_id, quiz_scope);

create index if not exists idx_quizzes_curriculum_book
  on public.quizzes(curriculum_book_id, quiz_scope);

drop policy if exists "Curriculum quizzes follow curriculum visibility" on public.quizzes;
create policy "Curriculum quizzes follow curriculum visibility"
  on public.quizzes for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'teacher')
    or (
      curriculum_lesson_id is not null
      and exists (
        select 1
        from public.curriculum_lessons l
        join public.curriculum_units u on u.id = l.unit_id
        join public.curriculum_books b on b.id = u.book_id
        where l.id = quizzes.curriculum_lesson_id
          and l.is_published
          and b.is_published
      )
    )
    or (
      curriculum_unit_id is not null
      and exists (
        select 1
        from public.curriculum_units u
        join public.curriculum_books b on b.id = u.book_id
        where u.id = quizzes.curriculum_unit_id
          and b.is_published
      )
    )
    or (
      curriculum_book_id is not null
      and exists (
        select 1
        from public.curriculum_books b
        where b.id = quizzes.curriculum_book_id
          and b.is_published
      )
    )
  );

drop policy if exists "Staff manage curriculum quizzes" on public.quizzes;
create policy "Staff manage curriculum quizzes"
  on public.quizzes for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

drop policy if exists "Curriculum quiz questions follow quiz visibility" on public.quiz_questions;
create policy "Curriculum quiz questions follow quiz visibility"
  on public.quiz_questions for select to authenticated
  using (
    exists (
      select 1
      from public.quizzes q
      where q.id = quiz_questions.quiz_id
        and (
          public.has_role(auth.uid(), 'admin')
          or public.has_role(auth.uid(), 'teacher')
          or (
            q.curriculum_lesson_id is not null
            and exists (
              select 1
              from public.curriculum_lessons l
              join public.curriculum_units u on u.id = l.unit_id
              join public.curriculum_books b on b.id = u.book_id
              where l.id = q.curriculum_lesson_id
                and l.is_published
                and b.is_published
            )
          )
          or (
            q.curriculum_unit_id is not null
            and exists (
              select 1
              from public.curriculum_units u
              join public.curriculum_books b on b.id = u.book_id
              where u.id = q.curriculum_unit_id
                and b.is_published
            )
          )
          or (
            q.curriculum_book_id is not null
            and exists (
              select 1
              from public.curriculum_books b
              where b.id = q.curriculum_book_id
                and b.is_published
            )
          )
        )
    )
  );

drop policy if exists "Staff manage curriculum quiz questions" on public.quiz_questions;
create policy "Staff manage curriculum quiz questions"
  on public.quiz_questions for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

notify pgrst, 'reload schema';

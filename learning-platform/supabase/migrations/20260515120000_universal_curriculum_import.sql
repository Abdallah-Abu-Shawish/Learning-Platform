-- Universal curriculum import workflow.
-- Additive only: preserves the existing curriculum hierarchy while allowing
-- book-first upload, per-page extraction, manual review, approval, publishing,
-- and offline-ready page assets.

alter table public.curriculum_source_files
  add column if not exists import_status text not null default 'uploaded',
  add column if not exists raw_extracted_text text not null default '',
  add column if not exists cleaned_extracted_text text not null default '',
  add column if not exists page_count integer not null default 0,
  add column if not exists suggested_structure jsonb not null default '{}'::jsonb,
  add column if not exists extraction_confidence numeric not null default 0,
  add column if not exists source_label text not null default '',
  add column if not exists review_notes text not null default '';

alter table public.curriculum_books
  add column if not exists description text not null default '',
  add column if not exists source_name text not null default '',
  add column if not exists notes text not null default '',
  add column if not exists curriculum_year text not null default '',
  add column if not exists book_part text not null default '',
  add column if not exists import_status text not null default 'uploaded',
  add column if not exists review_structure jsonb not null default '{}'::jsonb,
  add column if not exists unit_type text not null default 'unit',
  add column if not exists lesson_type text not null default 'lesson',
  add column if not exists approved_by uuid,
  add column if not exists approved_at timestamptz,
  add column if not exists published_at timestamptz;

alter table public.curriculum_units
  add column if not exists unit_type text not null default 'unit',
  add column if not exists page_start integer,
  add column if not exists page_end integer,
  add column if not exists source_references jsonb not null default '[]'::jsonb,
  add column if not exists is_approved boolean not null default false,
  add column if not exists approved_at timestamptz;

alter table public.curriculum_lessons
  add column if not exists lesson_type text not null default 'lesson',
  add column if not exists page_start integer,
  add column if not exists page_end integer,
  add column if not exists cleaned_explanation_text text not null default '',
  add column if not exists examples jsonb not null default '[]'::jsonb,
  add column if not exists exercises jsonb not null default '[]'::jsonb,
  add column if not exists activities jsonb not null default '[]'::jsonb,
  add column if not exists assets jsonb not null default '[]'::jsonb,
  add column if not exists teacher_notes text not null default '',
  add column if not exists source_references jsonb not null default '[]'::jsonb,
  add column if not exists difficulty_level text not null default 'medium',
  add column if not exists estimated_duration_minutes integer not null default 30,
  add column if not exists is_approved boolean not null default false,
  add column if not exists approved_at timestamptz;

alter table public.lesson_parts
  add column if not exists page_start integer,
  add column if not exists page_end integer,
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists examples jsonb not null default '[]'::jsonb,
  add column if not exists exercises jsonb not null default '[]'::jsonb,
  add column if not exists activities jsonb not null default '[]'::jsonb,
  add column if not exists source_references jsonb not null default '[]'::jsonb;

create table if not exists public.curriculum_book_pages (
  id uuid primary key default gen_random_uuid(),
  source_file_id uuid not null references public.curriculum_source_files(id) on delete cascade,
  book_id uuid references public.curriculum_books(id) on delete cascade,
  page_number integer not null,
  raw_text text not null default '',
  cleaned_text text not null default '',
  image_data_url text,
  image_storage_path text,
  extraction_status text not null default 'pending',
  extraction_confidence numeric not null default 0,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_file_id, page_number)
);

create table if not exists public.curriculum_lesson_assets (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid references public.curriculum_lessons(id) on delete cascade,
  lesson_part_id uuid references public.lesson_parts(id) on delete cascade,
  page_id uuid references public.curriculum_book_pages(id) on delete set null,
  asset_type text not null default 'page_image',
  title_ar text not null default '',
  image_data_url text,
  storage_path text,
  page_number integer,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.generated_ai_outputs
  add column if not exists source_book_id uuid references public.curriculum_books(id) on delete set null,
  add column if not exists source_unit_id uuid references public.curriculum_units(id) on delete set null,
  add column if not exists source_pages jsonb not null default '[]'::jsonb;

create index if not exists idx_curriculum_book_pages_source_page
  on public.curriculum_book_pages(source_file_id, page_number);

create index if not exists idx_curriculum_book_pages_book_page
  on public.curriculum_book_pages(book_id, page_number);

create index if not exists idx_curriculum_lesson_assets_lesson
  on public.curriculum_lesson_assets(lesson_id, sort_order);

create index if not exists idx_curriculum_lesson_assets_part
  on public.curriculum_lesson_assets(lesson_part_id, sort_order);

create index if not exists idx_curriculum_books_import_status
  on public.curriculum_books(import_status, created_at desc);

drop trigger if exists trg_curriculum_book_pages_updated on public.curriculum_book_pages;
create trigger trg_curriculum_book_pages_updated
before update on public.curriculum_book_pages
for each row execute function public.update_updated_at_column();

drop trigger if exists trg_curriculum_lesson_assets_updated on public.curriculum_lesson_assets;
create trigger trg_curriculum_lesson_assets_updated
before update on public.curriculum_lesson_assets
for each row execute function public.update_updated_at_column();

alter table public.curriculum_book_pages enable row level security;
alter table public.curriculum_lesson_assets enable row level security;

drop policy if exists "Curriculum pages readable by staff or published books" on public.curriculum_book_pages;
create policy "Curriculum pages readable by staff or published books"
  on public.curriculum_book_pages for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'teacher')
    or exists (
      select 1 from public.curriculum_books b
      where b.id = curriculum_book_pages.book_id and b.is_published
    )
  );

drop policy if exists "Admins and teachers manage curriculum pages" on public.curriculum_book_pages;
create policy "Admins and teachers manage curriculum pages"
  on public.curriculum_book_pages for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

drop policy if exists "Curriculum lesson assets readable by visible lessons" on public.curriculum_lesson_assets;
create policy "Curriculum lesson assets readable by visible lessons"
  on public.curriculum_lesson_assets for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'teacher')
    or exists (
      select 1 from public.curriculum_lessons l
      where l.id = curriculum_lesson_assets.lesson_id and l.is_published
    )
  );

drop policy if exists "Admins and teachers manage curriculum lesson assets" on public.curriculum_lesson_assets;
create policy "Admins and teachers manage curriculum lesson assets"
  on public.curriculum_lesson_assets for all to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'))
  with check (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'teacher'));

insert into public.ai_feature_costs (feature_code, title_ar, cost_points) values
  ('detailed_explanation', 'شرح مفصل للدرس', 25),
  ('lesson_quiz', 'اختبار درس', 20),
  ('lesson_part_quiz', 'اختبار جزء من درس', 15),
  ('unit_test', 'اختبار وحدة', 30),
  ('semester_exam', 'اختبار فصل', 40),
  ('final_review_exam', 'اختبار مراجعة نهائية', 45),
  ('key_points', 'نقاط رئيسية', 10),
  ('teacher_notes', 'ملاحظات معلم', 20),
  ('student_qa', 'أسئلة وأجوبة للطالب', 20)
on conflict (feature_code) do update
set title_ar = excluded.title_ar,
    cost_points = excluded.cost_points,
    is_active = true;

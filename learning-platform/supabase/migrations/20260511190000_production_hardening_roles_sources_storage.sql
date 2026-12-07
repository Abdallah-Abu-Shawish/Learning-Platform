-- Production hardening: restore account bootstrap RPC, align source types,
-- and add a lesson asset bucket for teacher uploads.

create or replace function public.ensure_user_account()
returns table(display_name text, role public.app_role)
language plpgsql
security definer
set search_path = public, app_private
as $$
declare
  current_user_id uuid;
  requested_role text;
  requested_name text;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  requested_role := coalesce(auth.jwt() -> 'user_metadata' ->> 'role', 'student');
  requested_name := coalesce(
    auth.jwt() -> 'user_metadata' ->> 'display_name',
    split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1),
    'طالب جديد'
  );

  if requested_role not in ('student', 'teacher') then
    requested_role := 'student';
  end if;

  insert into public.profiles (user_id, display_name, preferred_language, theme_preference)
  values (current_user_id, coalesce(nullif(trim(requested_name), ''), 'طالب جديد'), 'ar', 'system')
  on conflict (user_id) do update
  set display_name = coalesce(nullif(public.profiles.display_name, ''), excluded.display_name),
      updated_at = now();

  insert into public.user_roles (user_id, role)
  select current_user_id, requested_role::public.app_role
  where not exists (
    select 1 from public.user_roles where user_id = current_user_id
  );

  return query
  select p.display_name, ur.role
  from public.profiles p
  join public.user_roles ur on ur.user_id = p.user_id
  where p.user_id = current_user_id
  order by case ur.role when 'admin' then 1 when 'teacher' then 2 else 3 end
  limit 1;
end;
$$;

revoke all on function public.ensure_user_account() from public, anon;
grant execute on function public.ensure_user_account() to authenticated;

alter table public.personal_sources
  drop constraint if exists personal_sources_source_type_check;

alter table public.personal_sources
  add constraint personal_sources_source_type_check
  check (source_type in ('text', 'url', 'youtube', 'pdf', 'docx'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lesson-assets',
  'lesson-assets',
  true,
  52428800,
  null
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Lesson assets are readable" on storage.objects;
create policy "Lesson assets are readable"
on storage.objects for select
to authenticated
using (bucket_id = 'lesson-assets');

drop policy if exists "Teachers upload own lesson assets" on storage.objects;
create policy "Teachers upload own lesson assets"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'lesson-assets'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (public.has_role(auth.uid(), 'teacher') or public.has_role(auth.uid(), 'admin'))
);

drop policy if exists "Teachers update own lesson assets" on storage.objects;
create policy "Teachers update own lesson assets"
on storage.objects for update
to authenticated
using (
  bucket_id = 'lesson-assets'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (public.has_role(auth.uid(), 'teacher') or public.has_role(auth.uid(), 'admin'))
)
with check (
  bucket_id = 'lesson-assets'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (public.has_role(auth.uid(), 'teacher') or public.has_role(auth.uid(), 'admin'))
);

drop policy if exists "Teachers delete own lesson assets" on storage.objects;
create policy "Teachers delete own lesson assets"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'lesson-assets'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (public.has_role(auth.uid(), 'teacher') or public.has_role(auth.uid(), 'admin'))
);

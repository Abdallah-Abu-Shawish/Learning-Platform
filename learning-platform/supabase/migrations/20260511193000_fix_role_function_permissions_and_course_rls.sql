-- Fix RLS runtime failures such as:
-- "permission denied for function has_role"
--
-- Root cause: policies were calling private helper functions directly, or a
-- public wrapper was SECURITY INVOKER and therefore still required permission
-- to execute app_private.has_role. Keep private helpers private, expose safe
-- SECURITY DEFINER wrappers, and point course policies at the public wrappers.

create schema if not exists app_private;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public, app_private
as $$
  select app_private.has_role(_user_id, _role)
$$;

revoke all on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;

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

revoke all on function public.teacher_can_create(uuid) from public, anon;
revoke all on function public.teacher_can_publish(uuid) from public, anon;
grant execute on function public.teacher_can_create(uuid) to authenticated;
grant execute on function public.teacher_can_publish(uuid) to authenticated;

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

  -- If metadata says teacher, grant teacher without removing any existing role.
  -- If metadata says student, only create student when the account has no role.
  if requested_role = 'teacher' then
    insert into public.user_roles (user_id, role)
    values (current_user_id, 'teacher')
    on conflict do nothing;
  else
    insert into public.user_roles (user_id, role)
    select current_user_id, 'student'::public.app_role
    where not exists (
      select 1 from public.user_roles where user_id = current_user_id
    );
  end if;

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

drop policy if exists "Teachers can delete their courses" on public.courses;
create policy "Teachers can delete their courses"
on public.courses
for delete
to authenticated
using (teacher_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

notify pgrst, 'reload schema';

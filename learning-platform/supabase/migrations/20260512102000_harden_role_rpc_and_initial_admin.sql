-- Harden role checks after older policies called private helpers directly.
-- This migration is intentionally idempotent and safe to run on a live project.

create schema if not exists app_private;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = _user_id
      and ur.role = _role
  )
$$;

revoke all on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;

-- Some previously-applied course policies may still reference app_private.has_role
-- directly. Grant execute so those policies do not fail while public policies are
-- gradually normalized. app_private is not an exposed PostgREST schema.
grant usage on schema app_private to authenticated;
grant execute on function app_private.has_role(uuid, public.app_role) to authenticated;

create or replace function public.teacher_can_create(_teacher_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(_teacher_id, 'admin')
    or coalesce((
      select ts.can_create_courses and ts.status in ('trial', 'active', 'paid')
      from public.teacher_subscriptions ts
      where ts.teacher_id = _teacher_id
    ), public.has_role(_teacher_id, 'teacher'))
$$;

create or replace function public.teacher_can_publish(_teacher_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(_teacher_id, 'admin')
    or coalesce((
      select ts.can_publish and ts.status in ('trial', 'active', 'paid')
      from public.teacher_subscriptions ts
      where ts.teacher_id = _teacher_id
    ), public.has_role(_teacher_id, 'teacher'))
$$;

revoke all on function public.teacher_can_create(uuid) from public, anon;
revoke all on function public.teacher_can_publish(uuid) from public, anon;
grant execute on function public.teacher_can_create(uuid) to authenticated;
grant execute on function public.teacher_can_publish(uuid) to authenticated;

create or replace function public.ensure_user_account()
returns table(display_name text, role public.app_role)
language plpgsql
security definer
set search_path = public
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

create or replace function public.claim_initial_admin()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if exists (select 1 from public.user_roles where role = 'admin') then
    return false;
  end if;

  insert into public.user_roles (user_id, role)
  values (current_user_id, 'admin')
  on conflict do nothing;

  insert into public.teacher_subscriptions (
    teacher_id,
    status,
    plan_name,
    monthly_fee,
    currency,
    can_create_courses,
    can_publish
  )
  values (
    current_user_id,
    'active',
    'platform_admin',
    0,
    'JOD',
    true,
    true
  )
  on conflict (teacher_id) do update
  set status = excluded.status,
      can_create_courses = true,
      can_publish = true,
      updated_at = now();

  return true;
end;
$$;

revoke all on function public.claim_initial_admin() from public, anon;
grant execute on function public.claim_initial_admin() to authenticated;

drop policy if exists "Teachers can create courses" on public.courses;
create policy "Teachers can create courses"
on public.courses
for insert
to authenticated
with check (
  teacher_id = auth.uid()
  and (public.has_role(auth.uid(), 'teacher') or public.has_role(auth.uid(), 'admin'))
  and public.teacher_can_create(auth.uid())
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

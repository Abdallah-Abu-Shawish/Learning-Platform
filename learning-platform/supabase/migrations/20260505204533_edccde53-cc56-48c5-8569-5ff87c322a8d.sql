create schema if not exists app_private;

create or replace function app_private.teacher_can_create(_teacher_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, app_private
as $$
  select coalesce((
    select ts.can_create_courses and ts.status in ('trial', 'active', 'paid')
    from public.teacher_subscriptions ts
    where ts.teacher_id = _teacher_id
  ), true)
$$;

create or replace function app_private.teacher_can_publish(_teacher_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, app_private
as $$
  select coalesce((
    select ts.can_publish and ts.status in ('trial', 'active', 'paid')
    from public.teacher_subscriptions ts
    where ts.teacher_id = _teacher_id
  ), true)
$$;

revoke all on function app_private.teacher_can_create(uuid) from public, anon, authenticated;
revoke all on function app_private.teacher_can_publish(uuid) from public, anon, authenticated;

drop policy if exists "Teachers can create courses" on public.courses;
create policy "Teachers can create courses"
on public.courses
for insert
to authenticated
with check (
  teacher_id = auth.uid()
  and (app_private.has_role(auth.uid(), 'teacher') or app_private.has_role(auth.uid(), 'admin'))
  and (app_private.teacher_can_create(auth.uid()) or app_private.has_role(auth.uid(), 'admin'))
);

drop policy if exists "Teachers can update their courses" on public.courses;
create policy "Teachers can update their courses"
on public.courses
for update
to authenticated
using ((teacher_id = auth.uid()) or app_private.has_role(auth.uid(), 'admin'))
with check (
  ((teacher_id = auth.uid()) or app_private.has_role(auth.uid(), 'admin'))
  and ((is_published = false) or app_private.teacher_can_publish(teacher_id) or app_private.has_role(auth.uid(), 'admin'))
);

drop function if exists public.teacher_can_create(uuid);
drop function if exists public.teacher_can_publish(uuid);
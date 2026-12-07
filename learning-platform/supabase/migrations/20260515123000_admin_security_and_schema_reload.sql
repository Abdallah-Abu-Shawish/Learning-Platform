-- Admin access hardening plus PostgREST schema cache reload.
-- The allowlist is optional for existing projects: if it has active rows, only
-- listed admin emails keep admin privileges. If it is empty, existing admin
-- roles continue to work so deployments do not get locked out accidentally.

create table if not exists public.platform_admin_allowlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  note text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_platform_admin_allowlist_updated on public.platform_admin_allowlist;
create trigger trg_platform_admin_allowlist_updated
before update on public.platform_admin_allowlist
for each row execute function public.update_updated_at_column();

insert into public.platform_admin_allowlist (email, note)
select distinct lower(au.email), 'Imported from existing admin role during security migration'
from auth.users au
join public.user_roles ur on ur.user_id = au.id
where ur.role = 'admin'
  and au.email is not null
  and trim(au.email) <> ''
on conflict (email) do nothing;

create or replace function public.is_platform_admin(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = _user_id
      and ur.role = 'admin'
  )
  and (
    not exists (
      select 1
      from public.platform_admin_allowlist allowlist
      where allowlist.is_active
    )
    or exists (
      select 1
      from auth.users au
      join public.platform_admin_allowlist allowlist
        on lower(allowlist.email) = lower(coalesce(au.email, ''))
      where au.id = _user_id
        and allowlist.is_active
    )
  )
$$;

revoke all on function public.is_platform_admin(uuid) from public, anon;
grant execute on function public.is_platform_admin(uuid) to authenticated;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when _role = 'admin' then public.is_platform_admin(_user_id)
    else exists (
      select 1
      from public.user_roles ur
      where ur.user_id = _user_id
        and ur.role = _role
    )
  end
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
  role_count integer;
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

  select count(*)
  into role_count
  from public.user_roles
  where user_id = current_user_id;

  if role_count = 0 then
    insert into public.user_roles (user_id, role)
    values (current_user_id, requested_role::public.app_role)
    on conflict do nothing;
  end if;

  return query
  select p.display_name, ur.role
  from public.profiles p
  join public.user_roles ur on ur.user_id = p.user_id
  where p.user_id = current_user_id
    and (ur.role <> 'admin' or public.is_platform_admin(current_user_id))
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
set search_path = public, auth
as $$
declare
  current_user_id uuid;
  current_email text;
  has_allowlist boolean;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select lower(email)
  into current_email
  from auth.users
  where id = current_user_id;

  select exists (
    select 1 from public.platform_admin_allowlist where is_active
  )
  into has_allowlist;

  if has_allowlist and not exists (
    select 1
    from public.platform_admin_allowlist
    where is_active
      and lower(email) = current_email
  ) then
    raise exception 'Admin email is not allowlisted';
  end if;

  if exists (select 1 from public.user_roles where role = 'admin') then
    return false;
  end if;

  insert into public.user_roles (user_id, role)
  values (current_user_id, 'admin')
  on conflict do nothing;

  if not has_allowlist and current_email is not null and trim(current_email) <> '' then
    insert into public.platform_admin_allowlist (email, note)
    values (current_email, 'Initial admin bootstrap')
    on conflict (email) do update
    set is_active = true,
        updated_at = now();
  end if;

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

create or replace function public.current_admin_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid;
  current_email text;
  allowlist_active boolean;
  is_allowed boolean;
begin
  current_user_id := auth.uid();

  if current_user_id is null then
    return jsonb_build_object(
      'allowed', false,
      'email', null,
      'allowlist_configured', false,
      'reason', 'not_authenticated'
    );
  end if;

  select lower(email)
  into current_email
  from auth.users
  where id = current_user_id;

  select exists (
    select 1 from public.platform_admin_allowlist where is_active
  )
  into allowlist_active;

  is_allowed := public.is_platform_admin(current_user_id);

  return jsonb_build_object(
    'allowed', is_allowed,
    'email', current_email,
    'allowlist_configured', allowlist_active,
    'reason',
      case
        when is_allowed then 'allowed'
        when allowlist_active then 'email_not_allowlisted'
        else 'missing_admin_role'
      end
  );
end;
$$;

revoke all on function public.current_admin_access() from public, anon;
grant execute on function public.current_admin_access() to authenticated;

alter table public.platform_admin_allowlist enable row level security;

drop policy if exists "Platform admins read admin allowlist" on public.platform_admin_allowlist;
create policy "Platform admins read admin allowlist"
  on public.platform_admin_allowlist for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Platform admins manage admin allowlist" on public.platform_admin_allowlist;
create policy "Platform admins manage admin allowlist"
  on public.platform_admin_allowlist for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Curriculum source files are readable by signed in users" on storage.objects;
drop policy if exists "Curriculum source files readable by owner or staff" on storage.objects;
create policy "Curriculum source files readable by owner or staff"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'curriculum-sources'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.has_role(auth.uid(), 'admin')
      or public.has_role(auth.uid(), 'teacher')
    )
  );

notify pgrst, 'reload schema';

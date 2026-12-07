-- Give new/returning students a configurable starter balance once they complete
-- the required grade/semester profile setup.

insert into public.point_rules (code, title_ar, points, daily_limit, is_active)
values ('student_profile_completed', 'إكمال إعداد حساب الطالب', 100, null, true)
on conflict (code) do update
set title_ar = excluded.title_ar,
    points = excluded.points,
    daily_limit = excluded.daily_limit,
    is_active = excluded.is_active,
    updated_at = now();

notify pgrst, 'reload schema';

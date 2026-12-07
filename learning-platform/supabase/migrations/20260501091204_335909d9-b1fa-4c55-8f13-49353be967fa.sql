-- Robust account bootstrap without attaching triggers to reserved auth tables
CREATE OR REPLACE FUNCTION public.ensure_user_account()
RETURNS TABLE(display_name text, role public.app_role)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private
AS $$
DECLARE
  current_user_id uuid;
  requested_role text;
  requested_name text;
  resolved_role public.app_role;
  resolved_name text;
BEGIN
  current_user_id := auth.uid();

  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  requested_role := COALESCE(auth.jwt() -> 'user_metadata' ->> 'role', 'student');
  requested_name := COALESCE(
    auth.jwt() -> 'user_metadata' ->> 'display_name',
    split_part(COALESCE(auth.jwt() ->> 'email', ''), '@', 1),
    'طالب جديد'
  );

  IF requested_role NOT IN ('student', 'teacher') THEN
    requested_role := 'student';
  END IF;

  resolved_role := requested_role::public.app_role;
  resolved_name := NULLIF(trim(requested_name), '');
  IF resolved_name IS NULL THEN
    resolved_name := 'طالب جديد';
  END IF;

  INSERT INTO public.profiles (user_id, display_name, preferred_language, theme_preference)
  VALUES (current_user_id, resolved_name, 'ar', 'system')
  ON CONFLICT (user_id) DO UPDATE
  SET display_name = COALESCE(NULLIF(public.profiles.display_name, ''), EXCLUDED.display_name),
      updated_at = now();

  INSERT INTO public.user_roles (user_id, role)
  SELECT current_user_id, resolved_role
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = current_user_id
  );

  SELECT p.display_name, ur.role
    INTO ensure_user_account.display_name, ensure_user_account.role
  FROM public.profiles p
  JOIN public.user_roles ur ON ur.user_id = p.user_id
  WHERE p.user_id = current_user_id
  ORDER BY CASE ur.role WHEN 'admin' THEN 1 WHEN 'teacher' THEN 2 ELSE 3 END
  LIMIT 1;

  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_user_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_user_account() TO authenticated;

CREATE INDEX IF NOT EXISTS idx_courses_teacher_updated ON public.courses (teacher_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_lessons_course_sort ON public.lessons (course_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_lesson_progress_user_lesson ON public.lesson_progress (user_id, lesson_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_quiz ON public.quiz_attempts (user_id, quiz_id);
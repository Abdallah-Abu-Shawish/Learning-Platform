DROP FUNCTION IF EXISTS public.ensure_user_account();

CREATE OR REPLACE FUNCTION public.assign_role_from_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private
AS $$
DECLARE
  requested_role text;
BEGIN
  requested_role := COALESCE(auth.jwt() -> 'user_metadata' ->> 'role', 'student');
  IF requested_role NOT IN ('student', 'teacher') THEN
    requested_role := 'student';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  SELECT NEW.user_id, requested_role::public.app_role
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = NEW.user_id
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_role_from_profile() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_profile_created_assign_role ON public.profiles;
CREATE TRIGGER on_profile_created_assign_role
  AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.assign_role_from_profile();
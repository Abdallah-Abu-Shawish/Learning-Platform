CREATE SCHEMA IF NOT EXISTS app_private;

ALTER FUNCTION public.has_role(UUID, public.app_role) SET SCHEMA app_private;

REVOKE ALL ON FUNCTION app_private.has_role(UUID, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION app_private.has_role(UUID, public.app_role) FROM anon;
REVOKE ALL ON FUNCTION app_private.has_role(UUID, public.app_role) FROM authenticated;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, app_private
AS $$
  SELECT app_private.has_role(_user_id, _role)
$$;

REVOKE ALL ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
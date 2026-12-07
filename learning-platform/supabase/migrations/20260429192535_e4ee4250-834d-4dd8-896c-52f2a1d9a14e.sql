CREATE TYPE public.app_role AS ENUM ('admin', 'teacher', 'student');
CREATE TYPE public.lesson_content_type AS ENUM ('text', 'pdf', 'video');
CREATE TYPE public.sync_event_status AS ENUM ('pending', 'synced', 'failed');
CREATE TYPE public.progress_status AS ENUM ('not_started', 'in_progress', 'completed');

CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT 'طالب جديد',
  preferred_language TEXT NOT NULL DEFAULT 'ar',
  theme_preference TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE public.courses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  teacher_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  level_label TEXT NOT NULL DEFAULT 'عام',
  cover_tone TEXT NOT NULL DEFAULT 'sage',
  is_published BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.lessons (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  content_type public.lesson_content_type NOT NULL DEFAULT 'text',
  content_text TEXT NOT NULL DEFAULT '',
  asset_url TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 10,
  sort_order INTEGER NOT NULL DEFAULT 0,
  downloadable BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.quizzes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  passing_score INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.quiz_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_option INTEGER NOT NULL DEFAULT 0,
  explanation TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.lesson_progress (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  status public.progress_status NOT NULL DEFAULT 'not_started',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  last_position TEXT,
  client_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, lesson_id)
);

CREATE TABLE public.quiz_attempts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  client_attempt_id TEXT NOT NULL,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  score INTEGER NOT NULL DEFAULT 0,
  completed BOOLEAN NOT NULL DEFAULT false,
  client_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_attempt_id)
);

CREATE TABLE public.sync_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  client_event_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.sync_event_status NOT NULL DEFAULT 'pending',
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  client_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, client_event_id)
);

CREATE INDEX idx_courses_teacher_id ON public.courses(teacher_id);
CREATE INDEX idx_lessons_course_id_sort ON public.lessons(course_id, sort_order);
CREATE INDEX idx_quizzes_lesson_id ON public.quizzes(lesson_id);
CREATE INDEX idx_quiz_questions_quiz_id_sort ON public.quiz_questions(quiz_id, sort_order);
CREATE INDEX idx_lesson_progress_user_id ON public.lesson_progress(user_id);
CREATE INDEX idx_quiz_attempts_user_id ON public.quiz_attempts(user_id);
CREATE INDEX idx_sync_events_user_status ON public.sync_events(user_id, status);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

CREATE TRIGGER update_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_courses_updated_at
BEFORE UPDATE ON public.courses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_lessons_updated_at
BEFORE UPDATE ON public.lessons
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_quizzes_updated_at
BEFORE UPDATE ON public.quizzes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_lesson_progress_updated_at
BEFORE UPDATE ON public.lesson_progress
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can create their own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own roles"
ON public.user_roles FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can manage roles"
ON public.user_roles FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Published courses are viewable by students"
ON public.courses FOR SELECT TO authenticated
USING (is_published = true OR teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Teachers can create courses"
ON public.courses FOR INSERT TO authenticated
WITH CHECK (teacher_id = auth.uid() AND (public.has_role(auth.uid(), 'teacher') OR public.has_role(auth.uid(), 'admin')));

CREATE POLICY "Teachers can update their courses"
ON public.courses FOR UPDATE TO authenticated
USING (teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Teachers can delete their courses"
ON public.courses FOR DELETE TO authenticated
USING (teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Lessons follow course visibility"
ON public.lessons FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.courses c
  WHERE c.id = lessons.course_id
    AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));

CREATE POLICY "Teachers manage lessons in their courses"
ON public.lessons FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.courses c
  WHERE c.id = lessons.course_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.courses c
  WHERE c.id = lessons.course_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));

CREATE POLICY "Quizzes follow lesson visibility"
ON public.quizzes FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.lessons l
  JOIN public.courses c ON c.id = l.course_id
  WHERE l.id = quizzes.lesson_id
    AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));

CREATE POLICY "Teachers manage quizzes in their lessons"
ON public.quizzes FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.lessons l
  JOIN public.courses c ON c.id = l.course_id
  WHERE l.id = quizzes.lesson_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.lessons l
  JOIN public.courses c ON c.id = l.course_id
  WHERE l.id = quizzes.lesson_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));

CREATE POLICY "Questions follow quiz visibility"
ON public.quiz_questions FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.quizzes q
  JOIN public.lessons l ON l.id = q.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE q.id = quiz_questions.quiz_id
    AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));

CREATE POLICY "Teachers manage quiz questions"
ON public.quiz_questions FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.quizzes q
  JOIN public.lessons l ON l.id = q.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE q.id = quiz_questions.quiz_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.quizzes q
  JOIN public.lessons l ON l.id = q.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE q.id = quiz_questions.quiz_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));

CREATE POLICY "Students manage their own lesson progress"
ON public.lesson_progress FOR ALL TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Students manage their own quiz attempts"
ON public.quiz_attempts FOR ALL TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Students manage their own sync events"
ON public.sync_events FOR ALL TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Teachers can view progress for their courses"
ON public.lesson_progress FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.lessons l
  JOIN public.courses c ON c.id = l.course_id
  WHERE l.id = lesson_progress.lesson_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));

CREATE POLICY "Teachers can view attempts for their quizzes"
ON public.quiz_attempts FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.quizzes q
  JOIN public.lessons l ON l.id = q.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE q.id = quiz_attempts.quiz_id
    AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
));
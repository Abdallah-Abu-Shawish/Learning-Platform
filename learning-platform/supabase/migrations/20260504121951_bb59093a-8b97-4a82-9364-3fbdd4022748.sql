
-- Flashcards (per lesson; created by teacher OR auto-generated and saved by anyone for sharing)
CREATE TABLE public.flashcards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL,
  created_by uuid NOT NULL,
  front text NOT NULL,
  back text NOT NULL,
  hint text NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0,
  is_ai_generated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_flashcards_lesson ON public.flashcards(lesson_id);
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Flashcards follow lesson visibility"
  ON public.flashcards FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = flashcards.lesson_id
      AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Teachers manage flashcards in their courses"
  ON public.flashcards FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = flashcards.lesson_id
      AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = flashcards.lesson_id
      AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE TRIGGER trg_flashcards_updated BEFORE UPDATE ON public.flashcards
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Per-student flashcard review state (SRS)
CREATE TABLE public.flashcard_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  flashcard_id uuid NOT NULL,
  ease integer NOT NULL DEFAULT 250,           -- ease factor x100
  interval_days integer NOT NULL DEFAULT 1,
  due_at timestamptz NOT NULL DEFAULT now(),
  review_count integer NOT NULL DEFAULT 0,
  last_quality integer NOT NULL DEFAULT 0,     -- 0-5
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, flashcard_id)
);
ALTER TABLE public.flashcard_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students manage their own flashcard reviews"
  ON public.flashcard_reviews FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Lesson summaries (AI generated, shareable)
CREATE TABLE public.lesson_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL,
  length text NOT NULL DEFAULT 'medium' CHECK (length IN ('short','medium','detailed')),
  content text NOT NULL,
  key_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lesson_id, length)
);
ALTER TABLE public.lesson_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Summaries follow lesson visibility"
  ON public.lesson_summaries FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_summaries.lesson_id
      AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Anyone with lesson access can create summaries"
  ON public.lesson_summaries FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_summaries.lesson_id
      AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Teachers/creators can update summaries"
  ON public.lesson_summaries FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_summaries.lesson_id
      AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Teachers/creators can delete summaries"
  ON public.lesson_summaries FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_summaries.lesson_id
      AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE TRIGGER trg_lesson_summaries_updated BEFORE UPDATE ON public.lesson_summaries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Mindmaps
CREATE TABLE public.lesson_mindmaps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL UNIQUE,
  title text NOT NULL DEFAULT '',
  graph jsonb NOT NULL DEFAULT '{"root":{"label":"","children":[]}}'::jsonb,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lesson_mindmaps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Mindmaps follow lesson visibility"
  ON public.lesson_mindmaps FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_mindmaps.lesson_id
      AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Anyone with lesson access can upsert mindmap"
  ON public.lesson_mindmaps FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_mindmaps.lesson_id
      AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Teachers/creators can update mindmap"
  ON public.lesson_mindmaps FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_mindmaps.lesson_id
      AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE TRIGGER trg_lesson_mindmaps_updated BEFORE UPDATE ON public.lesson_mindmaps
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Audio overview (transcript text + later TTS url)
CREATE TABLE public.lesson_audio (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL UNIQUE,
  script text NOT NULL DEFAULT '',
  audio_url text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lesson_audio ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Audio follows lesson visibility"
  ON public.lesson_audio FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_audio.lesson_id
      AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Anyone with lesson access can create audio"
  ON public.lesson_audio FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_audio.lesson_id
      AND (c.is_published = true OR c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE POLICY "Teachers/creators can update audio"
  ON public.lesson_audio FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = lesson_audio.lesson_id
      AND (c.teacher_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

CREATE TRIGGER trg_lesson_audio_updated BEFORE UPDATE ON public.lesson_audio
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Lesson chat (per student per lesson)
CREATE TABLE public.lesson_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'محادثة جديدة',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, lesson_id)
);
ALTER TABLE public.lesson_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students manage own lesson chats"
  ON public.lesson_chats FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.lesson_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant','system')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_lesson_chat_messages_chat ON public.lesson_chat_messages(chat_id, created_at);
ALTER TABLE public.lesson_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students manage own lesson chat messages"
  ON public.lesson_chat_messages FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.lesson_chats c WHERE c.id = lesson_chat_messages.chat_id AND (c.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.lesson_chats c WHERE c.id = lesson_chat_messages.chat_id AND (c.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));

-- Personal notes per lesson
CREATE TABLE public.personal_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  lesson_id uuid NOT NULL,
  content text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT 'sage',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_personal_notes_user_lesson ON public.personal_notes(user_id, lesson_id);
ALTER TABLE public.personal_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students manage own notes"
  ON public.personal_notes FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_personal_notes_updated BEFORE UPDATE ON public.personal_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Personal sources (Notebook-style)
CREATE TABLE public.personal_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  source_type text NOT NULL DEFAULT 'text' CHECK (source_type IN ('text','url','pdf')),
  content text NOT NULL DEFAULT '',
  url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.personal_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students manage own sources"
  ON public.personal_sources FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_personal_sources_updated BEFORE UPDATE ON public.personal_sources
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Source chats
CREATE TABLE public.source_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  source_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'محادثة',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.source_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students manage own source chats"
  ON public.source_chats FOR ALL TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.source_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant','system')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_source_chat_messages_chat ON public.source_chat_messages(chat_id, created_at);
ALTER TABLE public.source_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students manage own source chat messages"
  ON public.source_chat_messages FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.source_chats c WHERE c.id = source_chat_messages.chat_id AND (c.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.source_chats c WHERE c.id = source_chat_messages.chat_id AND (c.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));

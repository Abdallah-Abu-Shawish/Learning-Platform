DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'lesson_progress_user_lesson_unique'
  ) THEN
    ALTER TABLE public.lesson_progress
    ADD CONSTRAINT lesson_progress_user_lesson_unique UNIQUE (user_id, lesson_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quiz_attempts_user_quiz_client_unique'
  ) THEN
    ALTER TABLE public.quiz_attempts
    ADD CONSTRAINT quiz_attempts_user_quiz_client_unique UNIQUE (user_id, quiz_id, client_attempt_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sync_events_client_event_unique'
  ) THEN
    ALTER TABLE public.sync_events
    ADD CONSTRAINT sync_events_client_event_unique UNIQUE (client_event_id);
  END IF;
END $$;
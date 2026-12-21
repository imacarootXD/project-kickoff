ALTER TABLE public.sessions
  ADD COLUMN personality text NOT NULL DEFAULT 'curious' CHECK (personality IN ('curious','stubborn','forgetful','overconfident','distracted')),
  ADD COLUMN prior_knowledge text NOT NULL DEFAULT 'little' CHECK (prior_knowledge IN ('none','little','some','lot'));

ALTER TABLE public.messages ADD COLUMN whiteboard_note text;

CREATE TABLE public.session_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  content text NOT NULL,
  char_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_notes_session_idx ON public.session_notes (session_id, created_at);
CREATE INDEX session_notes_user_idx ON public.session_notes (user_id);
GRANT SELECT, INSERT, DELETE ON public.session_notes TO authenticated;
GRANT ALL ON public.session_notes TO service_role;
ALTER TABLE public.session_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own notes select" ON public.session_notes FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own notes insert" ON public.session_notes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND session_id IN (SELECT id FROM public.sessions WHERE user_id = (select auth.uid())));
CREATE POLICY "Own notes delete" ON public.session_notes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.live_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  description text NOT NULL,
  confidence real NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  quote text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX live_alerts_session_idx ON public.live_alerts (session_id, created_at);
CREATE INDEX live_alerts_user_idx ON public.live_alerts (user_id);
GRANT SELECT, INSERT, DELETE ON public.live_alerts TO authenticated;
GRANT ALL ON public.live_alerts TO service_role;
ALTER TABLE public.live_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own alerts select" ON public.live_alerts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own alerts insert" ON public.live_alerts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND session_id IN (SELECT id FROM public.sessions WHERE user_id = (select auth.uid())));
CREATE POLICY "Own alerts delete" ON public.live_alerts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  content jsonb NOT NULL,
  score real NOT NULL CHECK (score >= 0 AND score <= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exams_user_idx ON public.exams (user_id, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.exams TO authenticated;
GRANT ALL ON public.exams TO service_role;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own exams select" ON public.exams FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own exams insert" ON public.exams FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND session_id IN (SELECT id FROM public.sessions WHERE user_id = (select auth.uid())));
CREATE POLICY "Own exams delete" ON public.exams FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE VIEW public.topic_progress WITH (security_invoker = true) AS
SELECT user_id, subject_key, topic_key,
       max(subject) AS subject, max(topic) AS topic,
       count(*)::integer AS session_count,
       (count(*) FILTER (WHERE status = 'finished'))::integer AS finished_count,
       max(created_at) AS last_session_at
FROM public.sessions
GROUP BY user_id, subject_key, topic_key;
GRANT SELECT ON public.topic_progress TO authenticated;
GRANT ALL ON public.topic_progress TO service_role;
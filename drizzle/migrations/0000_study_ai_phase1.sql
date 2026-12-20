CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own profile select" ON public.profiles FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (select auth.uid()));
CREATE POLICY "Own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    left(coalesce(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''), 80)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE public.student_personas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL,
  prior_knowledge text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.student_personas TO authenticated;
GRANT ALL ON public.student_personas TO service_role;
ALTER TABLE public.student_personas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read personas" ON public.student_personas FOR SELECT TO authenticated USING (true);
INSERT INTO public.student_personas (id, key, name, description, prior_knowledge, is_default) VALUES
  ('00000000-0000-0000-0000-000000000001', 'curious-year-10', 'Curious Year 10 student',
   'A friendly, curious Year 10 student who wants to understand properly. Asks plenty of questions, says so when something does not make sense, and likes everyday examples.',
   'Little prior knowledge of the topic. Knows only everyday general knowledge and what the teacher has explained.', true);

CREATE TABLE public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  persona_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES public.student_personas(id),
  topic text NOT NULL,
  topic_key text NOT NULL,
  subject text NOT NULL,
  subject_key text NOT NULL,
  year_group text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','finished')),
  summary text NOT NULL DEFAULT '',
  summarised_count integer NOT NULL DEFAULT 0,
  turn_count integer NOT NULL DEFAULT 0,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX sessions_user_created_idx ON public.sessions (user_id, created_at DESC);
CREATE INDEX sessions_persona_idx ON public.sessions (persona_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sessions TO authenticated;
GRANT ALL ON public.sessions TO service_role;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own sessions select" ON public.sessions FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own sessions insert" ON public.sessions FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own sessions update" ON public.sessions FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own sessions delete" ON public.sessions FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  role text NOT NULL CHECK (role IN ('teacher','student')),
  content text NOT NULL,
  confusion real,
  concepts_mentioned text[] NOT NULL DEFAULT '{}',
  coach_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_session_created_idx ON public.messages (session_id, created_at);
CREATE INDEX messages_user_idx ON public.messages (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own messages select" ON public.messages FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own messages insert" ON public.messages FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND session_id IN (SELECT id FROM public.sessions WHERE user_id = (select auth.uid())));
CREATE POLICY "Own messages update" ON public.messages FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own messages delete" ON public.messages FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  content jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_user_created_idx ON public.reports (user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports TO authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own reports select" ON public.reports FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own reports insert" ON public.reports FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND session_id IN (SELECT id FROM public.sessions WHERE user_id = (select auth.uid())));
CREATE POLICY "Own reports update" ON public.reports FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own reports delete" ON public.reports FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.concepts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  label text NOT NULL,
  label_key text NOT NULL,
  subject text NOT NULL,
  subject_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, subject_key, label_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.concepts TO authenticated;
GRANT ALL ON public.concepts TO service_role;
ALTER TABLE public.concepts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own concepts select" ON public.concepts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own concepts insert" ON public.concepts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own concepts update" ON public.concepts FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own concepts delete" ON public.concepts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.beliefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  concept_id uuid NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  topic_key text NOT NULL,
  subject_key text NOT NULL,
  statement text NOT NULL,
  status text NOT NULL CHECK (status IN ('understood','partial','misconception','unknown')),
  strength real NOT NULL DEFAULT 0.5 CHECK (strength >= 0 AND strength <= 1),
  last_reinforced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX beliefs_user_topic_idx ON public.beliefs (user_id, subject_key, topic_key, last_reinforced_at DESC);
CREATE INDEX beliefs_concept_idx ON public.beliefs (concept_id);
CREATE INDEX beliefs_session_idx ON public.beliefs (session_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.beliefs TO authenticated;
GRANT ALL ON public.beliefs TO service_role;
ALTER TABLE public.beliefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own beliefs select" ON public.beliefs FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own beliefs insert" ON public.beliefs FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND session_id IN (SELECT id FROM public.sessions WHERE user_id = (select auth.uid())));
CREATE POLICY "Own beliefs update" ON public.beliefs FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own beliefs delete" ON public.beliefs FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.concept_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  from_id uuid NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  to_id uuid NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  strength real NOT NULL DEFAULT 0.5 CHECK (strength >= 0 AND strength <= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX concept_links_user_idx ON public.concept_links (user_id);
CREATE INDEX concept_links_from_idx ON public.concept_links (from_id);
CREATE INDEX concept_links_to_idx ON public.concept_links (to_id);
CREATE INDEX concept_links_session_idx ON public.concept_links (session_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.concept_links TO authenticated;
GRANT ALL ON public.concept_links TO service_role;
ALTER TABLE public.concept_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own links select" ON public.concept_links FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Own links insert" ON public.concept_links FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND session_id IN (SELECT id FROM public.sessions WHERE user_id = (select auth.uid())));
CREATE POLICY "Own links update" ON public.concept_links FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Own links delete" ON public.concept_links FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
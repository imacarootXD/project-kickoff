CREATE OR REPLACE FUNCTION public.complete_study_session(p_session_id uuid, p_report jsonb, p_input_tokens integer, p_output_tokens integer)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE s public.sessions; c jsonb; l jsonb; cid uuid; from_cid uuid; to_cid uuid;
BEGIN
  SELECT * INTO s FROM public.sessions WHERE id = p_session_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Session not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.reports WHERE session_id = s.id) THEN RETURN; END IF;
  FOR c IN SELECT value FROM jsonb_array_elements(p_report->'concepts') LOOP
    INSERT INTO public.concepts (user_id,label,label_key,subject,subject_key)
    VALUES (auth.uid(),c->>'label',regexp_replace(lower(trim(c->>'label')), '\s+', ' ', 'g'),s.subject,s.subject_key)
    ON CONFLICT (user_id,subject_key,label_key) DO UPDATE SET label = EXCLUDED.label
    RETURNING id INTO cid;
    INSERT INTO public.beliefs (user_id,concept_id,session_id,topic_key,subject_key,statement,status,strength)
    VALUES (auth.uid(),cid,s.id,s.topic_key,s.subject_key,c->>'studentBelief',c->>'status',(c->>'strength')::real);
  END LOOP;
  FOR l IN SELECT value FROM jsonb_array_elements(coalesce(p_report->'links','[]'::jsonb)) LOOP
    SELECT id INTO from_cid FROM public.concepts WHERE user_id = auth.uid() AND subject_key = s.subject_key AND label_key = regexp_replace(lower(trim(l->>'from')), '\s+', ' ', 'g');
    SELECT id INTO to_cid FROM public.concepts WHERE user_id = auth.uid() AND subject_key = s.subject_key AND label_key = regexp_replace(lower(trim(l->>'to')), '\s+', ' ', 'g');
    IF from_cid IS NOT NULL AND to_cid IS NOT NULL AND from_cid <> to_cid THEN
      INSERT INTO public.concept_links (user_id,from_id,to_id,session_id,strength)
      VALUES (auth.uid(),from_cid,to_cid,s.id,(l->>'strength')::real);
    END IF;
  END LOOP;
  INSERT INTO public.reports (user_id,session_id,content) VALUES (auth.uid(),s.id,p_report);
  UPDATE public.sessions SET status = 'finished',finished_at = now(),updated_at = now(),input_tokens = p_input_tokens,output_tokens = p_output_tokens WHERE id = s.id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.complete_study_session(uuid,jsonb,integer,integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_study_session(uuid,jsonb,integer,integer) TO authenticated;
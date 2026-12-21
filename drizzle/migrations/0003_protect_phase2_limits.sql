ALTER TABLE public.sessions ADD COLUMN whiteboards_used integer NOT NULL DEFAULT 0;
UPDATE public.sessions s SET whiteboards_used = (SELECT count(*) FROM public.messages m WHERE m.session_id=s.id AND m.whiteboard_note IS NOT NULL);
CREATE FUNCTION public.protect_whiteboard_usage() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.whiteboards_used < OLD.whiteboards_used THEN RAISE EXCEPTION 'Whiteboard usage cannot be reduced'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_whiteboard_usage BEFORE UPDATE ON public.sessions FOR EACH ROW EXECUTE FUNCTION public.protect_whiteboard_usage();
CREATE FUNCTION public.count_whiteboard_message() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.whiteboard_note IS NULL) IS DISTINCT FROM (OLD.whiteboard_note IS NULL) THEN
      RAISE EXCEPTION 'Whether a whiteboard was shown cannot be changed';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.whiteboard_note IS NOT NULL THEN
    UPDATE public.sessions SET whiteboards_used=whiteboards_used+1 WHERE id=NEW.session_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Session not found'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER count_whiteboard_message BEFORE INSERT OR UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.count_whiteboard_message();
REVOKE INSERT, DELETE ON public.exams FROM authenticated;
DROP POLICY "Own exams insert" ON public.exams;
DROP POLICY "Own exams delete" ON public.exams;
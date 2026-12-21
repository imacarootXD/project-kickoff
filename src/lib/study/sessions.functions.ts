import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  LIVE_CHECK_EVERY_TURNS,
  MAX_NOTE_CHARS,
  MAX_NOTES_PER_SESSION,
  MAX_TURNS_PER_SESSION,
  MAX_WHITEBOARDS_PER_SESSION,
  PERSONALITY_KEYS,
  PRIOR_KNOWLEDGE_KEYS,
  YEAR_GROUPS,
} from "./config";
import { runExam } from "./exam.server";
import { buildTopicProgress } from "./progress";
import { finishSession } from "./report.server";
import { CloudStudyStore } from "./store.server";

const idInput = z.object({ sessionId: z.string().uuid() });

export const listSessionsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        page: z.number().int().min(1).max(100000).default(1),
        finishedOnly: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) =>
    new CloudStudyStore(context.supabase, context.userId).listSessions(
      data.page,
      data.finishedOnly,
    ),
  );

export const createSessionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        topic: z.string().trim().min(2).max(120),
        subject: z.string().trim().min(2).max(60),
        yearGroup: z.enum(YEAR_GROUPS),
        personality: z.enum(PERSONALITY_KEYS).default("curious"),
        priorKnowledge: z.enum(PRIOR_KNOWLEDGE_KEYS).default("little"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) =>
    new CloudStudyStore(context.supabase, context.userId).createSession(data),
  );

export const getSessionFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const store = new CloudStudyStore(context.supabase, context.userId);
    const session = await store.getSession(data.sessionId);
    if (!session) return null;
    const [messages, beliefs, notes, alerts] = await Promise.all([
      store.listMessages(session.id),
      store.listBeliefs(session.subjectKey, session.topicKey),
      store.listNotes(session.id),
      store.listAlerts(session.id),
    ]);
    return {
      session,
      messages,
      alerts,
      // The text of the notes stays on the server; the screen only needs their names.
      notes: notes.map((n) => ({ id: n.id, name: n.name, charCount: n.charCount })),
      rememberedCount: beliefs.length,
      maxTurns: MAX_TURNS_PER_SESSION,
      maxNotes: MAX_NOTES_PER_SESSION,
      maxWhiteboards: MAX_WHITEBOARDS_PER_SESSION,
      liveCheckEvery: LIVE_CHECK_EVERY_TURNS,
    };
  });

export const deleteSessionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    await new CloudStudyStore(context.supabase, context.userId).deleteSession(data.sessionId);
    return { ok: true };
  });

export const finishSessionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const result = await finishSession(
      new CloudStudyStore(context.supabase, context.userId),
      data.sessionId,
    );
    return result.ok ? { ok: true as const } : { ok: false as const, error: result.error };
  });

export const getReportFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const store = new CloudStudyStore(context.supabase, context.userId);
    const session = await store.getSession(data.sessionId);
    if (!session) return null;
    const [report, exam, messages, notes] = await Promise.all([
      store.getReport(session.id),
      store.getExam(session.id),
      store.listMessages(session.id),
      store.listNotes(session.id),
    ]);
    return {
      session,
      report,
      exam,
      // The student's confusion after each of its replies, in order (0 to 1).
      confusion: messages.flatMap((m) =>
        m.role === "student" && m.confusion !== null ? [m.confusion] : [],
      ),
      noteNames: notes.map((n) => n.name),
    };
  });

export const addNoteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        sessionId: z.string().uuid(),
        name: z.string().trim().min(1).max(120),
        content: z.string().trim().min(1).max(2_000_000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const store = new CloudStudyStore(context.supabase, context.userId);
    const session = await store.getSession(data.sessionId);
    if (!session) return { ok: false as const, error: "This session could not be found." };
    if (session.status === "finished")
      return {
        ok: false as const,
        error: "This session is finished, so notes can no longer be added.",
      };
    if ((await store.listNotes(session.id)).length >= MAX_NOTES_PER_SESSION) {
      return {
        ok: false as const,
        error: `You can add up to ${MAX_NOTES_PER_SESSION} documents to a session.`,
      };
    }
    const note = await store.addNote(session.id, {
      name: data.name,
      content: data.content.slice(0, MAX_NOTE_CHARS),
    });
    return {
      ok: true as const,
      note: { id: note.id, name: note.name, charCount: note.charCount },
      shortened: data.content.length > MAX_NOTE_CHARS,
    };
  });

export const deleteNoteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ noteId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await new CloudStudyStore(context.supabase, context.userId).deleteNote(data.noteId);
    return { ok: true };
  });

export const runExamFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const result = await runExam(
      new CloudStudyStore(context.supabase, context.userId),
      data.sessionId,
    );
    return result.ok ? { ok: true as const } : { ok: false as const, error: result.error };
  });

export const listTopicsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) =>
    new CloudStudyStore(context.supabase, context.userId).listTopics(),
  );

export const getTopicProgressFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({ subjectKey: z.string().min(1).max(80), topicKey: z.string().min(1).max(140) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const history = await new CloudStudyStore(context.supabase, context.userId).topicHistory(
      data.subjectKey,
      data.topicKey,
    );
    return buildTopicProgress(history.sessions, history.beliefs, history.exams);
  });

export const getProfileFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("profiles")
      .select("display_name")
      .eq("id", context.userId)
      .maybeSingle();
    return { displayName: data?.display_name ?? "" };
  });

export const updateProfileFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ displayName: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .upsert({
        id: context.userId,
        display_name: data.displayName,
        updated_at: new Date().toISOString(),
      });
    if (error) throw new Error("Could not save your name");
    return { displayName: data.displayName };
  });

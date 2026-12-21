import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAX_TURNS_PER_SESSION, YEAR_GROUPS } from "./config";
import { finishSession } from "./report.server";
import { CloudStudyStore } from "./store.server";

const idInput = z.object({ sessionId: z.string().uuid() });

export const listSessionsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ page: z.number().int().min(1).max(100000).default(1), finishedOnly: z.boolean().default(false) }).parse(d))
  .handler(async ({ context, data }) => new CloudStudyStore(context.supabase, context.userId).listSessions(data.page, data.finishedOnly));

export const createSessionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        topic: z.string().trim().min(2).max(120),
        subject: z.string().trim().min(2).max(60),
        yearGroup: z.enum(YEAR_GROUPS),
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
    const [messages, beliefs] = await Promise.all([
      store.listMessages(session.id),
      store.listBeliefs(session.subjectKey, session.topicKey),
    ]);
    return { session, messages, rememberedCount: beliefs.length, maxTurns: MAX_TURNS_PER_SESSION };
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
    const result = await finishSession(new CloudStudyStore(context.supabase, context.userId), data.sessionId);
    return result.ok ? { ok: true as const } : { ok: false as const, error: result.error };
  });

export const getReportFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const store = new CloudStudyStore(context.supabase, context.userId);
    const session = await store.getSession(data.sessionId);
    if (!session) return null;
    return { session, report: await store.getReport(session.id) };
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
      .upsert({ id: context.userId, display_name: data.displayName, updated_at: new Date().toISOString() });
    if (error) throw new Error("Could not save your name");
    return { displayName: data.displayName };
  });

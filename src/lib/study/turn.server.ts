import { describeAiError, runAiText } from "@/lib/ai/client.server";
import { extractPartialReply, parseStudentResponse } from "@/lib/ai/parse";
import { buildStudentPrompt } from "@/lib/ai/prompts/student";
import { buildSummariserInput, SUMMARISER_SYSTEM } from "@/lib/ai/prompts/summariser";
import {
  MAX_TURNS_PER_SESSION,
  RECENT_MESSAGES_KEPT,
  STUDENT_MAX_TOKENS,
  STUDENT_MODEL,
  SUMMARISE_AFTER_MESSAGES,
  SUMMARY_MAX_TOKENS,
} from "./config";
import type { StudyMessage, StudySession, StudyStore } from "./types";

export type TurnEvent =
  | { type: "saved"; message: StudyMessage }
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "done"; message: StudyMessage; session: StudySession }
  | { type: "error"; message: string; canRetry: boolean };

export interface TurnInput {
  sessionId: string;
  /** The teacher's new message. Leave out to retry the reply to the last saved message. */
  content?: string;
}

/** Turns stored messages into the alternating user/assistant list the AI expects. */
export function toAiMessages(messages: StudyMessage[]): { role: "user" | "assistant"; content: string }[] {
  const out: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of messages) {
    const role = m.role === "teacher" ? "user" : "assistant";
    const last = out.at(-1);
    if (last && last.role === role) last.content += `\n\n${m.content}`;
    else if (out.length > 0 || role === "user") out.push({ role, content: m.content });
  }
  return out;
}

/**
 * One teaching turn: save the teacher's message straight away, stream the student's
 * reply, check it, save it, and record token usage.
 */
export async function runTurn(
  store: StudyStore,
  input: TurnInput,
  emit: (event: TurnEvent) => void,
): Promise<void> {
  const session = await store.getSession(input.sessionId);
  if (!session) return emit({ type: "error", message: "This session could not be found.", canRetry: false });
  if (session.status === "finished") {
    return emit({ type: "error", message: "This session is finished. Start a new one to keep teaching.", canRetry: false });
  }

  let messages = await store.listMessages(session.id);
  let turnCount = session.turnCount;

  if (input.content !== undefined) {
    if (turnCount >= MAX_TURNS_PER_SESSION) {
      return emit({
        type: "error",
        message: `This session has reached its limit of ${MAX_TURNS_PER_SESSION} turns. Finish the session to see your report.`,
        canRetry: false,
      });
    }
    // Save first, so a refresh or an AI failure never loses what was typed.
    const saved = await store.addMessage(session.id, { role: "teacher", content: input.content });
    turnCount += 1;
    await store.updateSession(session.id, { turnCount });
    messages = [...messages, saved];
    emit({ type: "saved", message: saved });
  } else if (messages.at(-1)?.role !== "teacher") {
    return emit({ type: "error", message: "There is nothing to retry.", canRetry: false });
  }

  const persona = await store.getPersona(session.personaId);
  if (!persona) return emit({ type: "error", message: "The student could not be loaded.", canRetry: true });
  const beliefs = await store.listBeliefs(session.subjectKey, session.topicKey);

  const system = buildStudentPrompt({ persona, session, beliefs });
  const aiMessages = toAiMessages(messages.slice(session.summarisedCount));

  let inputTokens = session.inputTokens;
  let outputTokens = session.outputTokens;
  let parsed: ReturnType<typeof parseStudentResponse> | undefined;

  try {
    // One automatic retry if the reply comes back in the wrong shape.
    for (let attempt = 0; attempt < 2 && !parsed?.ok; attempt += 1) {
      if (attempt > 0) emit({ type: "reset" });
      let buffer = "";
      let shown = 0;
      const result = await runAiText({
        model: STUDENT_MODEL,
        system,
        messages: aiMessages,
        maxTokens: STUDENT_MAX_TOKENS,
        onDelta: (text) => {
          buffer += text;
          const partial = extractPartialReply(buffer);
          if (partial.length > shown) {
            emit({ type: "delta", text: partial.slice(shown) });
            shown = partial.length;
          }
        },
      });
      inputTokens += result.inputTokens;
      outputTokens += result.outputTokens;
      parsed = parseStudentResponse(result.text);
    }
  } catch (error) {
    await store.updateSession(session.id, { inputTokens, outputTokens });
    return emit({ type: "error", message: describeAiError(error), canRetry: true });
  }

  await store.updateSession(session.id, { inputTokens, outputTokens });
  if (!parsed?.ok) {
    return emit({
      type: "error",
      message: "The student's reply did not come through properly. Your message is saved. Please try again.",
      canRetry: true,
    });
  }

  const reply = await store.addMessage(session.id, {
    role: "student",
    content: parsed.data.reply,
    confusion: parsed.data.confusion,
    conceptsMentioned: parsed.data.conceptsMentioned,
    coachNote: parsed.data.coachNote,
  });
  messages = [...messages, reply];

  let current: StudySession = { ...session, turnCount, inputTokens, outputTokens };
  emit({ type: "done", message: reply, session: current });

  // Keep the cost down: fold older turns into a short summary instead of resending them.
  try {
    current = await summariseOlderTurns(store, current, messages);
  } catch {
    // Not essential. The next turn will try again.
  }
}

export async function summariseOlderTurns(
  store: StudyStore,
  session: StudySession,
  messages: StudyMessage[],
): Promise<StudySession> {
  if (messages.length - session.summarisedCount < SUMMARISE_AFTER_MESSAGES) return session;
  let cut = messages.length - RECENT_MESSAGES_KEPT;
  // The kept part must start with a teacher message.
  while (cut < messages.length && messages[cut]?.role !== "teacher") cut += 1;
  if (cut <= session.summarisedCount || cut >= messages.length) return session;

  const result = await runAiText({
    model: STUDENT_MODEL,
    system: SUMMARISER_SYSTEM,
    messages: [
      {
        role: "user",
        content: buildSummariserInput(session.summary, messages.slice(session.summarisedCount, cut)),
      },
    ],
    maxTokens: SUMMARY_MAX_TOKENS,
  });
  const patch = {
    summary: result.text.trim(),
    summarisedCount: cut,
    inputTokens: session.inputTokens + result.inputTokens,
    outputTokens: session.outputTokens + result.outputTokens,
  };
  await store.updateSession(session.id, patch);
  return { ...session, ...patch };
}

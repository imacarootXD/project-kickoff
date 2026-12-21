import { describeAiError, runAiText, type AiMessage } from "@/lib/ai/client.server";
import { extractPartialReply, parseStudentResponse } from "@/lib/ai/parse";
import { buildStudentPrompt } from "@/lib/ai/prompts/student";
import { buildSummariserInput, SUMMARISER_SYSTEM } from "@/lib/ai/prompts/summariser";
import { messageText } from "@/lib/ai/prompts/transcript";
import { runLiveCheck } from "./check.server";
import {
  LIVE_CHECK_EVERY_TURNS,
  MAX_TURNS_PER_SESSION,
  MAX_WHITEBOARDS_PER_SESSION,
  RECENT_MESSAGES_KEPT,
  STUDENT_MAX_TOKENS,
  STUDENT_MODEL,
  SUMMARISE_AFTER_MESSAGES,
  SUMMARY_MAX_TOKENS,
} from "./config";
import type { LiveAlert, StudyMessage, StudySession, StudyStore } from "./types";

export type TurnEvent =
  | { type: "saved"; message: StudyMessage }
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "done"; message: StudyMessage; session: StudySession }
  /** What the student saw on the whiteboard shown with a teacher message. */
  | { type: "whiteboard"; messageId: string; note: string }
  /** Possible mistakes from the live checker (never from the student). */
  | { type: "alerts"; alerts: LiveAlert[] }
  /** Final figures once the background work for the turn is finished. */
  | { type: "session"; session: StudySession }
  | { type: "error"; message: string; canRetry: boolean };

export interface TurnInput {
  sessionId: string;
  /** The teacher's new message. Leave out to retry the reply to the last saved message. */
  content?: string;
  /** Whiteboard picture as base64 PNG data. Sent to the AI once and never stored. */
  whiteboard?: string;
}

/** Turns stored messages into the alternating user/assistant list the AI expects. */
export function toAiMessages(
  messages: StudyMessage[],
  imageAttached = false,
): { role: "user" | "assistant"; content: string }[] {
  const out: { role: "user" | "assistant"; content: string }[] = [];
  messages.forEach((m, i) => {
    const role = m.role === "teacher" ? "user" : "assistant";
    const text = messageText(m, "student", imageAttached && i === messages.length - 1);
    const last = out.at(-1);
    if (last && last.role === role) last.content += `\n\n${text}`;
    else if (out.length > 0 || role === "user") out.push({ role, content: text });
  });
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
  if (!session)
    return emit({ type: "error", message: "This session could not be found.", canRetry: false });
  if (session.status === "finished") {
    return emit({
      type: "error",
      message: "This session is finished. Start a new one to keep teaching.",
      canRetry: false,
    });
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
    if (input.whiteboard && session.whiteboardsUsed >= MAX_WHITEBOARDS_PER_SESSION) {
      return emit({
        type: "error",
        message: `The whiteboard can be shown ${MAX_WHITEBOARDS_PER_SESSION} times in one session, and you have used them all. You can still describe it in words.`,
        canRetry: false,
      });
    }
    // Save first, so a refresh or an AI failure never loses what was typed.
    const saved = await store.addMessage(session.id, {
      role: "teacher",
      content: input.content,
      whiteboardNote: input.whiteboard ? "" : null,
    });
    turnCount += 1;
    if (input.whiteboard) session.whiteboardsUsed += 1;
    await store.updateSession(session.id, { turnCount });
    messages = [...messages, saved];
    emit({ type: "saved", message: saved });
  } else if (messages.at(-1)?.role !== "teacher") {
    return emit({ type: "error", message: "There is nothing to retry.", canRetry: false });
  }

  const persona = await store.getPersona(session.personaId);
  if (!persona)
    return emit({ type: "error", message: "The student could not be loaded.", canRetry: true });
  const beliefs = await store.listBeliefs(session.subjectKey, session.topicKey);

  // The picture goes with the teacher's latest message only, and only if that message showed the board.
  const boardMessage = messages.at(-1);
  const image =
    input.whiteboard && boardMessage?.whiteboardNote === "" ? input.whiteboard : undefined;

  const system = buildStudentPrompt({ persona, session, beliefs });
  const aiMessages: AiMessage[] = toAiMessages(
    messages.slice(session.summarisedCount),
    image !== undefined,
  );
  const lastAi = aiMessages.at(-1);
  if (image !== undefined && lastAi && typeof lastAi.content === "string") {
    lastAi.content = [
      { type: "image", source: { type: "base64", media_type: "image/png", data: image } },
      { type: "text", text: lastAi.content },
    ];
  }

  let inputTokens = session.inputTokens;
  let outputTokens = session.outputTokens;

  // The live check covers new teacher messages only, so a retry never repeats it.
  const checkDue = input.content !== undefined && turnCount % LIVE_CHECK_EVERY_TURNS === 0;
  const liveCheck = async () => {
    if (!checkDue) return;
    const result = await runLiveCheck(store, session, messages);
    inputTokens += result.inputTokens;
    outputTokens += result.outputTokens;
    if (result.inputTokens || result.outputTokens)
      await store.updateSession(session.id, { inputTokens, outputTokens });
    if (result.alerts.length) emit({ type: "alerts", alerts: result.alerts });
  };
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
    await liveCheck();
    return emit({ type: "error", message: describeAiError(error), canRetry: true });
  }

  await store.updateSession(session.id, { inputTokens, outputTokens });
  if (!parsed?.ok) {
    await liveCheck();
    return emit({
      type: "error",
      message:
        "The student's reply did not come through properly. Your message is saved. Please try again.",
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
  if (image !== undefined && boardMessage) {
    const note = parsed.data.whiteboardSeen ?? "A drawing. The student gave no description of it.";
    await store.setWhiteboardNote(boardMessage.id, note);
    boardMessage.whiteboardNote = note;
    emit({ type: "whiteboard", messageId: boardMessage.id, note });
  }

  let current: StudySession = { ...session, turnCount, inputTokens, outputTokens };
  emit({ type: "done", message: reply, session: current });

  await liveCheck();
  current = { ...current, inputTokens, outputTokens };
  messages = [...messages, reply];

  // Keep the cost down: fold older turns into a short summary instead of resending them.
  try {
    current = await summariseOlderTurns(store, current, messages);
  } catch {
    // Not essential. The next turn will try again.
  }
  emit({ type: "session", session: current });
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
        content: buildSummariserInput(
          session.summary,
          messages.slice(session.summarisedCount, cut),
        ),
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

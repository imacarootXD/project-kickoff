import { runAiText } from "@/lib/ai/client.server";
import { parseLiveCheck } from "@/lib/ai/parse";
import { buildCheckerInput, CHECKER_SYSTEM } from "@/lib/ai/prompts/checker";
import {
  CHECKER_MAX_TOKENS,
  CHECKER_MODEL,
  CHECKER_NOTES_CHARS,
  LIVE_ALERT_MIN_CONFIDENCE,
  LIVE_CHECK_EVERY_TURNS,
} from "./config";
import type { LiveAlert, StudyMessage, StudySession, StudyStore } from "./types";

export interface LiveCheckResult {
  alerts: LiveAlert[];
  inputTokens: number;
  outputTokens: number;
}

export function joinNotes(notes: { name: string; content: string }[], maxChars: number): string {
  return notes
    .map((n) => `--- ${n.name} ---\n${n.content}`)
    .join("\n\n")
    .slice(0, maxChars);
}

/**
 * The live misconception check. A separate checker (never the AI student) reads the teacher's
 * latest messages and flags likely mistakes. It is not essential, so it never throws.
 */
export async function runLiveCheck(
  store: StudyStore,
  session: StudySession,
  messages: StudyMessage[],
): Promise<LiveCheckResult> {
  const result: LiveCheckResult = { alerts: [], inputTokens: 0, outputTokens: 0 };
  try {
    const teacherIndexes = messages.flatMap((m, i) => (m.role === "teacher" ? [i] : []));
    const first = teacherIndexes.at(-LIVE_CHECK_EVERY_TURNS) ?? teacherIndexes[0];
    if (first === undefined) return result;
    const toCheck = messages.slice(first).filter((m) => m.role === "teacher");
    const notes = joinNotes(await store.listNotes(session.id), CHECKER_NOTES_CHARS);

    const reply = await runAiText({
      model: CHECKER_MODEL,
      system: CHECKER_SYSTEM,
      messages: [
        {
          role: "user",
          content: buildCheckerInput({
            session,
            context: messages.slice(Math.max(0, first - 6), first),
            toCheck,
            notes,
          }),
        },
      ],
      maxTokens: CHECKER_MAX_TOKENS,
    });
    result.inputTokens = reply.inputTokens;
    result.outputTokens = reply.outputTokens;

    const parsed = parseLiveCheck(reply.text);
    if (!parsed.ok) return result;
    // Keep only flags that quote the teacher's real words and that the checker is fairly sure of.
    const kept = parsed.data.alerts.filter(
      (a) =>
        a.confidence >= LIVE_ALERT_MIN_CONFIDENCE &&
        a.quote.length > 0 &&
        toCheck.some((m) => m.content.includes(a.quote)),
    );
    result.alerts = await store.addAlerts(session.id, kept);
  } catch {
    // Teaching carries on without the check. No message text is logged.
  }
  return result;
}

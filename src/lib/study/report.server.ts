import { describeAiError, runAiText } from "@/lib/ai/client.server";
import { verifyReportEvidence } from "@/lib/ai/evidence";
import { parseReport } from "@/lib/ai/parse";
import { buildEvaluatorInput, EVALUATOR_SYSTEM } from "@/lib/ai/prompts/evaluator";
import { joinNotes } from "./check.server";
import {
  EVALUATOR_MAX_TOKENS,
  EVALUATOR_MODEL,
  MAX_NOTE_CHARS,
  MAX_NOTES_PER_SESSION,
} from "./config";
import type { StoredReport, StudyStore } from "./types";

export type FinishResult = { ok: true; report: StoredReport } | { ok: false; error: string };

/**
 * Ends a session: the evaluator reads the transcript once, the report is saved,
 * and the AI student's beliefs are updated from the evaluator's findings.
 */
export async function finishSession(store: StudyStore, sessionId: string): Promise<FinishResult> {
  const session = await store.getSession(sessionId);
  if (!session) return { ok: false, error: "This session could not be found." };

  const existing = await store.getReport(sessionId);
  if (existing) return { ok: true, report: existing };

  const messages = await store.listMessages(sessionId);
  if (!messages.some((m) => m.role === "teacher")) {
    return { ok: false, error: "Teach the student something first, then finish the session." };
  }

  const priorBeliefs = await store.listBeliefs(session.subjectKey, session.topicKey);
  // The user's uploaded notes are the evaluator's reference.
  const notes = joinNotes(
    await store.listNotes(sessionId),
    MAX_NOTE_CHARS * MAX_NOTES_PER_SESSION + 200,
  );
  const userInput = buildEvaluatorInput({ session, messages, priorBeliefs, notes });

  let inputTokens = session.inputTokens;
  let outputTokens = session.outputTokens;
  let parsed: ReturnType<typeof parseReport> | undefined;
  try {
    for (let attempt = 0; attempt < 2 && !parsed?.ok; attempt += 1) {
      const result = await runAiText({
        model: EVALUATOR_MODEL,
        system: EVALUATOR_SYSTEM,
        messages: [{ role: "user", content: userInput }],
        maxTokens: EVALUATOR_MAX_TOKENS,
      });
      inputTokens += result.inputTokens;
      outputTokens += result.outputTokens;
      parsed = parseReport(result.text);
    }
  } catch (error) {
    await store.updateSession(sessionId, { inputTokens, outputTokens });
    return { ok: false, error: describeAiError(error).replace("Your message is saved. ", "") };
  }

  if (!parsed?.ok) {
    await store.updateSession(sessionId, { inputTokens, outputTokens });
    return {
      ok: false,
      error: "The report did not come through properly. Your session is saved. Please try again.",
    };
  }

  const content = verifyReportEvidence(parsed.data, messages, notes);
  const report = await store.completeSession({ ...session, inputTokens, outputTokens }, content);
  return { ok: true, report };
}

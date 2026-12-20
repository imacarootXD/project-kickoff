import { describeAiError, runAiText } from "@/lib/ai/client.server";
import { parseReport } from "@/lib/ai/parse";
import { buildEvaluatorInput, EVALUATOR_SYSTEM } from "@/lib/ai/prompts/evaluator";
import { EVALUATOR_MAX_TOKENS, EVALUATOR_MODEL, toKey } from "./config";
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
  const userInput = buildEvaluatorInput({ session, messages, priorBeliefs });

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

  const content = parsed.data;
  const report = await store.saveReport(sessionId, content);

  // Update the knowledge model from the evaluator's output.
  const conceptIds = new Map<string, string>();
  for (const concept of content.concepts) {
    const conceptId = await store.upsertConcept(concept.label, session.subject);
    conceptIds.set(toKey(concept.label), conceptId);
    await store.addBelief({
      conceptId,
      sessionId,
      topicKey: session.topicKey,
      subjectKey: session.subjectKey,
      statement: concept.studentBelief,
      status: concept.status,
      strength: concept.strength,
    });
  }
  for (const link of content.links) {
    const fromId = conceptIds.get(toKey(link.from));
    const toId = conceptIds.get(toKey(link.to));
    if (fromId && toId && fromId !== toId) {
      await store.addConceptLink({ fromId, toId, sessionId, strength: link.strength });
    }
  }

  await store.updateSession(sessionId, {
    status: "finished",
    finishedAt: new Date().toISOString(),
    inputTokens,
    outputTokens,
  });
  return { ok: true, report };
}

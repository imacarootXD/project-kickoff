import { describeAiError, runAiText } from "@/lib/ai/client.server";
import {
  parseExamAnswers,
  parseExamMarks,
  parseExamQuestions,
  type ParseResult,
} from "@/lib/ai/parse";
import {
  buildExamMarkerInput,
  buildExamSetterInput,
  buildExamSetterSystem,
  EXAM_MARKER_SYSTEM,
} from "@/lib/ai/prompts/examiner";
import { buildExamStudentPrompt } from "@/lib/ai/prompts/student";
import type { ExamContent } from "@/lib/ai/schemas";
import { joinNotes } from "./check.server";
import {
  EVALUATOR_MODEL,
  EXAM_ANSWER_MAX_TOKENS,
  EXAM_MARKER_MAX_TOKENS,
  EXAM_QUESTION_COUNT,
  EXAM_SETTER_MAX_TOKENS,
  MAX_NOTE_CHARS,
  STUDENT_MODEL,
} from "./config";
import type { StoredExam, StudyStore } from "./types";

export type ExamResult = { ok: true; exam: StoredExam } | { ok: false; error: string };

const BROKEN = "The exam did not come through properly. Nothing was lost. Please try again.";

/**
 * The AI exam for a finished session. The examiner (evaluator role) writes the questions,
 * the AI student answers from its beliefs alone without seeing the mark scheme,
 * and the examiner marks the answers.
 */
export async function runExam(store: StudyStore, sessionId: string): Promise<ExamResult> {
  const session = await store.getSession(sessionId);
  if (!session) return { ok: false, error: "This session could not be found." };
  const existing = await store.getExam(sessionId);
  if (existing) return { ok: true, exam: existing };
  const report = await store.getReport(sessionId);
  if (!report)
    return { ok: false, error: "Finish the session first. The exam is set from its report." };
  const persona = await store.getPersona(session.personaId);
  if (!persona) return { ok: false, error: "The student could not be loaded. Please try again." };

  // Use this session's saved learning, never beliefs from lessons taught after it.
  const beliefs = report.content.concepts.map((c) => ({
    conceptLabel: c.label,
    statement: c.studentBelief,
    status: c.status,
    strength: c.strength,
    lastReinforcedAt: report.createdAt,
  }));
  const notes = joinNotes(await store.listNotes(sessionId), MAX_NOTE_CHARS);

  let inputTokens = session.inputTokens;
  let outputTokens = session.outputTokens;
  const saveUsage = () => store.updateSession(sessionId, { inputTokens, outputTokens });

  // One AI call with one automatic retry if the reply is the wrong shape.
  const ask = async <T>(
    request: Omit<Parameters<typeof runAiText>[0], "onDelta">,
    parse: (text: string) => ParseResult<T>,
    accept: (data: T) => boolean = () => true,
  ): Promise<T | null> => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const reply = await runAiText(request);
      inputTokens += reply.inputTokens;
      outputTokens += reply.outputTokens;
      const parsed = parse(reply.text);
      if (parsed.ok && accept(parsed.data)) return parsed.data;
    }
    return null;
  };

  try {
    const set = await ask(
      {
        model: EVALUATOR_MODEL,
        system: buildExamSetterSystem(EXAM_QUESTION_COUNT),
        messages: [
          {
            role: "user",
            content: buildExamSetterInput({ session, report: report.content, notes }),
          },
        ],
        maxTokens: EXAM_SETTER_MAX_TOKENS,
      },
      parseExamQuestions,
    );
    if (!set) {
      await saveUsage();
      return { ok: false, error: BROKEN };
    }
    const questions = set.questions.slice(0, EXAM_QUESTION_COUNT);

    // The student sees the questions only: never the mark scheme, the report or the notes.
    const sat = await ask(
      {
        model: STUDENT_MODEL,
        system: buildExamStudentPrompt({ persona, session, beliefs }),
        messages: [
          {
            role: "user",
            content: questions.map((q, i) => `Question ${i + 1}: ${q.question}`).join("\n"),
          },
        ],
        maxTokens: EXAM_ANSWER_MAX_TOKENS,
      },
      parseExamAnswers,
      (d) => d.answers.length === questions.length,
    );
    if (!sat) {
      await saveUsage();
      return { ok: false, error: BROKEN };
    }
    const items = questions.map((q, i) => ({ ...q, answer: sat.answers[i] || "(no answer)" }));

    const marked = await ask(
      {
        model: EVALUATOR_MODEL,
        system: EXAM_MARKER_SYSTEM,
        messages: [{ role: "user", content: buildExamMarkerInput({ session, items }) }],
        maxTokens: EXAM_MARKER_MAX_TOKENS,
      },
      parseExamMarks,
      (d) => d.marks.length === items.length,
    );
    await saveUsage();
    if (!marked) return { ok: false, error: BROKEN };

    const content: ExamContent = {
      questions: items.map((q, i) => ({
        ...q,
        mark: marked.marks[i]?.mark ?? 0,
        feedback: marked.marks[i]?.feedback ?? "",
      })),
    };
    const total = content.questions.reduce((sum, q) => sum + q.mark, 0);
    const exam = await store.saveExam(sessionId, content, total / content.questions.length);
    return { ok: true, exam };
  } catch (error) {
    await saveUsage().catch(() => undefined);
    return { ok: false, error: describeAiError(error).replace("Your message is saved. ", "") };
  }
}

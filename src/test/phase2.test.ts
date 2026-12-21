import { beforeEach, describe, expect, it, vi } from "vitest";
import { streamMessage } from "@lovable.dev/ai-gateway";
import { verifyReportEvidence } from "@/lib/ai/evidence";
import { parseReport } from "@/lib/ai/parse";
import { buildStudentPrompt } from "@/lib/ai/prompts/student";
import {
  CHECKER_MODEL,
  EVALUATOR_MODEL,
  LIVE_CHECK_EVERY_TURNS,
  MAX_WHITEBOARDS_PER_SESSION,
  STUDENT_MODEL,
} from "@/lib/study/config";
import { runExam } from "@/lib/study/exam.server";
import { docxXmlToText } from "@/lib/study/extract-text";
import { PERSONALITIES, PRIOR_KNOWLEDGE } from "@/lib/study/personas";
import { buildTopicProgress } from "@/lib/study/progress";
import { finishSession } from "@/lib/study/report.server";
import { runTurn, type TurnEvent } from "@/lib/study/turn.server";
import { fakeAiStream, MemoryStudyStore } from "./memory-store";

vi.mock("@lovable.dev/ai-gateway", () => ({
  streamMessage: vi.fn(),
  GatewayError: class GatewayError extends Error {},
}));

const ai = vi.mocked(streamMessage);
const reply = (text: string) => ai.mockResolvedValueOnce(fakeAiStream(text) as never);
type Call = { model: string; system: string; messages: { role: string; content: unknown }[] };
const call = (n: number) => ai.mock.calls[n]?.[0] as unknown as Call;

const student = (extra: object = {}) =>
  JSON.stringify({
    reply: "OK, I think I follow.",
    confusion: 0.2,
    conceptsMentioned: [],
    coachNote: null,
    ...extra,
  });

const report = (extra: object = {}) =>
  JSON.stringify({
    summary: "A short session.",
    overallConfidence: 0.6,
    concepts: [
      {
        label: "Osmosis",
        status: "misconception",
        studentBelief: "You told me osmosis is salt moving.",
        strength: 0.6,
        evidence: "Osmosis is salt moving",
        sourceQuote: "Osmosis is the net movement of water",
      },
    ],
    gaps: { unansweredQuestions: [], skippedPrerequisites: [] },
    misconceptions: [
      {
        description: "Osmosis is water moving, not salt.",
        confidence: 0.9,
        quote: "Osmosis is salt moving",
        sourceQuote: "a sentence that is not in the notes",
      },
    ],
    suggestions: ["Re-teach osmosis as water movement."],
    links: [],
    teachingStyle: {
      explanationShare: 0.7,
      exampleShare: 0.2,
      questionShare: 0.1,
      checksForUnderstanding: 1,
      comment: "Mostly telling.",
    },
    ...extra,
  });

async function teach(
  store: MemoryStudyStore,
  input: { sessionId: string; content?: string; whiteboard?: string },
) {
  const events: TurnEvent[] = [];
  await runTurn(store, input, (e) => events.push(e));
  return events;
}

let store: MemoryStudyStore;
let sessionId: string;
beforeEach(async () => {
  ai.mockReset();
  store = new MemoryStudyStore();
  sessionId = (
    await store.createSession({
      topic: "Osmosis",
      subject: "Biology",
      yearGroup: "Year 10",
      personality: "stubborn",
      priorKnowledge: "some",
    })
  ).id;
});

describe("Choosing the student", () => {
  it("puts the chosen personality and prior knowledge into the student's instructions", async () => {
    reply(student());
    await teach(store, { sessionId, content: "Osmosis is about water." });
    expect(call(0).system).toContain(PERSONALITIES.stubborn.behaviour);
    expect(call(0).system).toContain(PRIOR_KNOWLEDGE.some.prompt);
    expect(call(0).system).not.toContain(PERSONALITIES.curious.behaviour);
  });

  it("defaults to a curious student who knows a little", async () => {
    const session = await store.createSession({
      topic: "Forces",
      subject: "Physics",
      yearGroup: "Year 9",
    });
    const persona = await store.getPersona(session.personaId);
    if (!persona) throw new Error("Fixture missing");
    const prompt = buildStudentPrompt({ persona, session, beliefs: [] });
    expect(prompt).toContain(PERSONALITIES.curious.behaviour);
    expect(prompt).toContain(PRIOR_KNOWLEDGE.little.prompt);
  });
});

describe("Whiteboard", () => {
  it("sends the picture to the student once and keeps only the student's description", async () => {
    reply(student({ whiteboardSeen: "A cell with arrows pointing inwards." }));
    const events = await teach(store, { sessionId, content: "Look at this.", whiteboard: "QUJD" });

    const content = call(0).messages.at(-1)?.content as {
      type: string;
      source?: { data: string };
    }[];
    expect(content.map((b) => b.type)).toEqual(["image", "text"]);
    expect(content[0]?.source?.data).toBe("QUJD");
    expect(events).toContainEqual(
      expect.objectContaining({ type: "whiteboard", note: "A cell with arrows pointing inwards." }),
    );
    expect(JSON.stringify(store.messages)).not.toContain("QUJD");
    expect(store.messages[0]?.whiteboardNote).toBe("A cell with arrows pointing inwards.");

    // The next turn carries the description, not the picture.
    reply(student());
    await teach(store, { sessionId, content: "Does that make sense?" });
    const next = call(ai.mock.calls.length - 1);
    const studentCall = ai.mock.calls
      .map((_, i) => call(i))
      .filter((c) => c.model === STUDENT_MODEL)
      .at(-1);
    expect(JSON.stringify(studentCall?.messages)).toContain("A cell with arrows pointing inwards.");
    expect(JSON.stringify(studentCall?.messages)).not.toContain('"image"');
    expect(next).toBeDefined();
  });

  it("does not send a picture when the teacher has not pressed Show the student", async () => {
    reply(student());
    await teach(store, { sessionId, content: "No board this time." });
    expect(typeof call(0).messages.at(-1)?.content).toBe("string");
    expect(store.messages[0]?.whiteboardNote).toBeNull();
  });

  it(`stops after ${MAX_WHITEBOARDS_PER_SESSION} whiteboard pictures in a session`, async () => {
    for (let i = 0; i < MAX_WHITEBOARDS_PER_SESSION; i += 1) {
      await store.addMessage(sessionId, {
        role: "teacher",
        content: "Board",
        whiteboardNote: "seen",
      });
    }
    const events = await teach(store, { sessionId, content: "One more.", whiteboard: "QUJD" });
    expect(events).toEqual([expect.objectContaining({ type: "error", canRetry: false })]);
    expect(ai).not.toHaveBeenCalled();
  });
});

describe("Whiteboard allowance survives message removal", () => {
  it("counts pictures already sent even when messages are removed", async () => {
    for (let i = 0; i < MAX_WHITEBOARDS_PER_SESSION; i += 1) {
      await store.addMessage(sessionId, {
        role: "teacher",
        content: "Board",
        whiteboardNote: "seen",
      });
    }
    store.messages = [];
    expect((await store.getSession(sessionId))?.whiteboardsUsed).toBe(MAX_WHITEBOARDS_PER_SESSION);
    const events = await teach(store, { sessionId, content: "Another board", whiteboard: "QUJD" });
    expect(events[0]).toMatchObject({ type: "error", canRetry: false });
    expect(ai).not.toHaveBeenCalled();
  });
});

describe("Live misconception alerts", () => {
  const checker = (alerts: object[]) => JSON.stringify({ alerts });

  async function reachCheck(last: string) {
    for (let i = 1; i < LIVE_CHECK_EVERY_TURNS; i += 1) {
      reply(student());
      await teach(store, { sessionId, content: `Earlier point ${i}.` });
    }
    ai.mockClear();
    reply(student());
    return last;
  }

  it("uses a separate checker, keeps only flags that quote the teacher, and saves them", async () => {
    const content = await reachCheck("Osmosis is salt moving through a membrane.");
    reply(
      checker([
        {
          description: "Osmosis is the movement of water, not salt.",
          confidence: 0.85,
          quote: "Osmosis is salt moving",
        },
        { description: "Invented quote.", confidence: 0.9, quote: "words the teacher never said" },
        { description: "Too unsure to show.", confidence: 0.1, quote: "through a membrane" },
      ]),
    );
    const events = await teach(store, { sessionId, content });

    expect(call(1).model).toBe(CHECKER_MODEL);
    expect(call(1).system).not.toBe(call(0).system);
    const alerts = await store.listAlerts(sessionId);
    expect(alerts.map((a) => a.quote)).toEqual(["Osmosis is salt moving"]);
    expect(events).toContainEqual(expect.objectContaining({ type: "alerts" }));
    // Its tokens are counted with the session's.
    expect((await store.getSession(sessionId))?.inputTokens).toBe(
      100 * (LIVE_CHECK_EVERY_TURNS + 1),
    );
  });

  it("carries on teaching when the checker fails", async () => {
    const content = await reachCheck("Water moves by osmosis.");
    ai.mockRejectedValueOnce(new Error("checker down"));
    const events = await teach(store, { sessionId, content });
    expect(events.some((e) => e.type === "done")).toBe(true);
    expect(events.some((e) => e.type === "error")).toBe(false);
    expect(await store.listAlerts(sessionId)).toHaveLength(0);
  });
});

describe("Uploaded notes and richer reports", () => {
  beforeEach(async () => {
    await store.addNote(sessionId, {
      name: "lesson.txt",
      content: "Osmosis is the net   movement of water\nacross a partially permeable membrane.",
    });
    reply(student());
    await teach(store, { sessionId, content: "Osmosis is salt moving through a membrane." });
    ai.mockClear();
  });

  it("gives the notes to the evaluator and keeps only quotes that are really in them", async () => {
    reply(report());
    const result = await finishSession(store, sessionId);
    expect(result.ok).toBe(true);
    expect(call(0).model).toBe(EVALUATOR_MODEL);
    expect(JSON.stringify(call(0).messages)).toContain("partially permeable membrane");

    const saved = (await store.getReport(sessionId))?.content;
    expect(saved?.concepts[0]?.sourceQuote).toBe("Osmosis is the net movement of water");
    expect(saved?.misconceptions[0]?.sourceQuote).toBe("");
    expect(saved?.teachingStyle).toMatchObject({
      explanationShare: 0.7,
      checksForUnderstanding: 1,
    });
  });

  it("still reads reports written before teaching style and note quotes existed", () => {
    const old = JSON.parse(report()) as Record<string, unknown>;
    delete old["teachingStyle"];
    const parsed = parseReport(JSON.stringify(old));
    if (!parsed.ok) throw new Error("Old report rejected");
    expect(parsed.data.teachingStyle).toBeNull();
    expect(verifyReportEvidence(parsed.data, [], "").concepts[0]?.sourceQuote).toBe("");
  });

  it("deleting the session removes its notes, alerts and exam", async () => {
    await store.addAlerts(sessionId, [{ description: "x", confidence: 0.9, quote: "y" }]);
    await store.saveExam(
      sessionId,
      { questions: [{ question: "q", markScheme: "m", answer: "a", mark: 1, feedback: "" }] },
      1,
    );
    await store.deleteSession(sessionId);
    expect(await store.listNotes(sessionId)).toHaveLength(0);
    expect(await store.listAlerts(sessionId)).toHaveLength(0);
    expect(await store.getExam(sessionId)).toBeNull();
  });
});

describe("AI exam", () => {
  const questions = JSON.stringify({
    questions: [
      { question: "What is osmosis?", markScheme: "SECRET-SCHEME water moves" },
      { question: "What is a membrane?", markScheme: "SECRET-SCHEME a barrier" },
    ],
  });
  const answers = JSON.stringify({
    answers: ["You told me it is salt moving.", "I was not taught that."],
  });
  const marks = JSON.stringify({
    marks: [
      { mark: 0.5, feedback: "Worth re-teaching." },
      { mark: 0, feedback: "Not covered." },
    ],
  });

  beforeEach(async () => {
    reply(student());
    await teach(store, { sessionId, content: "Osmosis is salt moving through a membrane." });
    reply(report());
    await finishSession(store, sessionId);
    ai.mockClear();
  });

  it("is refused before the session has a report", async () => {
    const fresh = await store.createSession({
      topic: "Forces",
      subject: "Physics",
      yearGroup: "Year 9",
    });
    expect((await runExam(store, fresh.id)).ok).toBe(false);
    expect(ai).not.toHaveBeenCalled();
  });

  it("the student answers from its beliefs without seeing the mark scheme, and the examiner marks", async () => {
    reply(questions);
    reply(answers);
    reply(marks);
    const result = await runExam(store, sessionId);
    if (!result.ok) throw new Error(result.error);

    expect([call(0).model, call(1).model, call(2).model]).toEqual([
      EVALUATOR_MODEL,
      STUDENT_MODEL,
      EVALUATOR_MODEL,
    ]);
    const studentCall = JSON.stringify(call(1));
    expect(studentCall).toContain("You told me osmosis is salt moving.");
    expect(studentCall).not.toContain("SECRET-SCHEME");
    expect(studentCall).not.toContain("partially permeable");

    expect(result.exam.score).toBe(0.25);
    expect(result.exam.content.questions[0]).toMatchObject({
      answer: "You told me it is salt moving.",
      mark: 0.5,
    });

    // One exam per session: asking again costs nothing.
    await runExam(store, sessionId);
    expect(ai).toHaveBeenCalledTimes(3);
  });

  it("does not use beliefs taught after this session ended", async () => {
    await store.addBelief({
      conceptId: "later",
      sessionId: "later-session",
      topicKey: "osmosis",
      subjectKey: "biology",
      statement: "LATER-BELIEF-NOT-IN-THIS-LESSON",
      status: "understood",
      strength: 1,
    });
    reply(questions);
    reply(answers);
    reply(marks);
    expect((await runExam(store, sessionId)).ok).toBe(true);
    expect(JSON.stringify(call(1))).not.toContain("LATER-BELIEF-NOT-IN-THIS-LESSON");
    expect(JSON.stringify(call(1))).toContain("You told me osmosis is salt moving.");
  });

  it("saves nothing if the answers do not match the questions", async () => {
    reply(questions);
    reply(JSON.stringify({ answers: ["only one"] }));
    reply(JSON.stringify({ answers: ["still only one"] }));
    expect((await runExam(store, sessionId)).ok).toBe(false);
    expect(await store.getExam(sessionId)).toBeNull();
  });
});

describe("Progress", () => {
  it("shows how each concept moved between sessions, with exam scores", () => {
    const progress = buildTopicProgress(
      [
        { id: "b", createdAt: "2026-12-10T10:00:00Z" },
        { id: "a", createdAt: "2026-12-01T10:00:00Z" },
      ],
      [
        { sessionId: "a", conceptLabel: "Osmosis", status: "misconception" },
        { sessionId: "b", conceptLabel: "osmosis", status: "understood" },
        { sessionId: "b", conceptLabel: "Membrane", status: "partial" },
      ],
      [{ sessionId: "b", score: 0.8 }],
    );
    expect(progress.sessions.map((s) => [s.id, s.examScore])).toEqual([
      ["a", null],
      ["b", 0.8],
    ]);
    expect(progress.sessions[0]?.counts).toMatchObject({ misconception: 1, understood: 0 });
    expect(progress.concepts).toEqual([
      { label: "Osmosis", statuses: ["misconception", "understood"] },
      { label: "Membrane", statuses: [null, "partial"] },
    ]);
  });
});

describe("Reading uploaded Word documents", () => {
  it("keeps the words and paragraph breaks and drops the markup", () => {
    const xml =
      '<w:document><w:body><w:p><w:pPr><w:tabs/></w:pPr><w:r><w:t>Osmosis &amp; diffusion</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Water </w:t></w:r><w:r><w:tab/><w:t>moves</w:t></w:r></w:p><w:tbl></w:tbl></w:body></w:document>';
    expect(docxXmlToText(xml)).toBe("Osmosis & diffusion\nWater \tmoves\n");
  });
});

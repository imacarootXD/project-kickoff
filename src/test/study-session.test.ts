import { beforeEach, describe, expect, it, vi } from "vitest";
import { streamMessage } from "@lovable.dev/ai-gateway";
import { MAX_TURNS_PER_SESSION, EVALUATOR_MODEL, STUDENT_MODEL } from "@/lib/study/config";
import { finishSession } from "@/lib/study/report.server";
import { summariseOlderTurns, runTurn, type TurnEvent } from "@/lib/study/turn.server";
import { fakeAiStream, MemoryStudyStore } from "./memory-store";

vi.mock("@lovable.dev/ai-gateway", () => ({
  streamMessage: vi.fn(),
  GatewayError: class GatewayError extends Error {},
}));

const ai = vi.mocked(streamMessage);
const reply = (text: string) => ai.mockResolvedValueOnce(fakeAiStream(text) as never);

const studentJson = JSON.stringify({
  reply: "So particles move from crowded places to emptier ones?",
  confusion: 0.3,
  conceptsMentioned: ["diffusion"],
  coachNote: "You used 'net movement' without defining it",
});

const reportJson = JSON.stringify({
  summary: "Diffusion was explained clearly; osmosis was left unclear.",
  overallConfidence: 0.7,
  concepts: [
    {
      label: "Diffusion",
      status: "understood",
      studentBelief: "You told me particles spread from high to low concentration.",
      strength: 0.8,
      evidence: "particles spread out",
    },
    {
      label: "Osmosis",
      status: "misconception",
      studentBelief: "You told me osmosis is diffusion of salt.",
      strength: 0.5,
      evidence: "Osmosis is salt moving.",
    },
  ],
  gaps: {
    unansweredQuestions: [{ question: "What is a membrane?", quote: "What is a membrane?" }],
    skippedPrerequisites: [{ prerequisite: "Particle model", why: "Needed to picture movement." }],
  },
  misconceptions: [
    {
      description: "Osmosis is the movement of water, not salt.",
      confidence: 0.8,
      quote: "Osmosis is salt moving.",
    },
  ],
  suggestions: [
    "Explain what a partially permeable membrane is.",
    "Revisit osmosis as water movement.",
  ],
  links: [{ from: "Diffusion", to: "Osmosis", strength: 0.6 }],
});

async function teach(store: MemoryStudyStore, sessionId: string, content?: string) {
  const events: TurnEvent[] = [];
  await runTurn(store, content === undefined ? { sessionId } : { sessionId, content }, (e) =>
    events.push(e),
  );
  return events;
}

let store: MemoryStudyStore;
let sessionId: string;
beforeEach(async () => {
  ai.mockReset();
  store = new MemoryStudyStore();
  sessionId = (
    await store.createSession({ topic: "Diffusion", subject: "Biology", yearGroup: "Year 10" })
  ).id;
});

describe("Teaching turn: save and restore", () => {
  it("saves both messages, streams the reply and records token usage", async () => {
    reply(studentJson);
    const events = await teach(store, sessionId, "Diffusion is particles spreading out.");

    const streamed = events.flatMap((e) => (e.type === "delta" ? [e.text] : [])).join("");
    expect(streamed).toBe("So particles move from crowded places to emptier ones?");
    expect(events.map((e) => e.type).slice(-2)).toEqual(["done", "session"]);

    // Reopening the session restores everything.
    const restored = await store.listMessages(sessionId);
    expect(restored.map((m) => [m.role, m.content])).toEqual([
      ["teacher", "Diffusion is particles spreading out."],
      ["student", "So particles move from crowded places to emptier ones?"],
    ]);
    expect(restored[1]).toMatchObject({
      confusion: 0.3,
      coachNote: "You used 'net movement' without defining it",
    });
    expect(await store.getSession(sessionId)).toMatchObject({
      turnCount: 1,
      inputTokens: 100,
      outputTokens: 20,
    });
    expect(ai.mock.calls[0]?.[0]).toMatchObject({
      model: STUDENT_MODEL,
      max_tokens: expect.any(Number),
    });
  });

  it("keeps the teacher's message when the AI fails, and a retry does not duplicate it", async () => {
    ai.mockRejectedValueOnce(new Error("network down"));
    const events = await teach(store, sessionId, "Osmosis is salt moving.");
    expect(events.at(-1)).toMatchObject({ type: "error", canRetry: true });
    expect((await store.listMessages(sessionId)).map((m) => m.role)).toEqual(["teacher"]);

    reply(studentJson);
    const retry = await teach(store, sessionId);
    expect(retry.some((e) => e.type === "done")).toBe(true);
    expect((await store.listMessages(sessionId)).map((m) => m.role)).toEqual([
      "teacher",
      "student",
    ]);
    expect((await store.getSession(sessionId))?.turnCount).toBe(1);
  });

  it("retries once on a malformed reply, then reports a clear error", async () => {
    reply("I'm not sure what you mean");
    reply(studentJson);
    expect((await teach(store, sessionId, "First point.")).some((e) => e.type === "done")).toBe(
      true,
    );
    expect(ai).toHaveBeenCalledTimes(2);

    reply("nope");
    reply('{"reply": 42}');
    const failed = await teach(store, sessionId, "Second point.");
    expect(failed.at(-1)).toMatchObject({ type: "error", canRetry: true });
    expect((await store.listMessages(sessionId)).map((m) => m.role)).toEqual([
      "teacher",
      "student",
      "teacher",
    ]);
  });

  it(`stops at ${MAX_TURNS_PER_SESSION} turns without calling the AI`, async () => {
    await store.updateSession(sessionId, { turnCount: MAX_TURNS_PER_SESSION });
    const events = await teach(store, sessionId, "One more thing.");
    expect(events).toEqual([expect.objectContaining({ type: "error", canRetry: false })]);
    expect(ai).not.toHaveBeenCalled();
    expect(await store.listMessages(sessionId)).toHaveLength(0);
  });
});

describe("Report generation", () => {
  beforeEach(async () => {
    reply(studentJson);
    await teach(store, sessionId, "Diffusion is particles spreading out. Osmosis is salt moving.");
    ai.mockClear();
  });

  it("saves the report, finishes the session and updates the student's beliefs", async () => {
    reply(reportJson);
    const result = await finishSession(store, sessionId);

    expect(result.ok).toBe(true);
    expect(ai.mock.calls[0]?.[0]).toMatchObject({
      model: EVALUATOR_MODEL,
      max_tokens: expect.any(Number),
    });
    const saved = await store.getReport(sessionId);
    expect(saved?.content.misconceptions[0]).toMatchObject({
      confidence: 0.8,
      quote: "Osmosis is salt moving.",
    });
    expect(saved?.content.suggestions).toHaveLength(2);
    expect((await store.getSession(sessionId))?.status).toBe("finished");
    expect(
      (await store.listBeliefs("biology", "diffusion"))
        .map((b) => [b.conceptLabel, b.status])
        .sort(),
    ).toEqual([
      ["Diffusion", "understood"],
      ["Osmosis", "misconception"],
    ]);
    expect(store.links).toHaveLength(1);

    // Asking again returns the saved report without another AI call.
    await finishSession(store, sessionId);
    expect(ai).toHaveBeenCalledTimes(1);
  });

  it("does not save a malformed report or finish the session", async () => {
    reply("The lesson went well!");
    reply('{"summary": "x"}');
    const result = await finishSession(store, sessionId);
    expect(result.ok).toBe(false);
    expect(await store.getReport(sessionId)).toBeNull();
    expect((await store.getSession(sessionId))?.status).toBe("active");
  });

  it("the student remembers its beliefs in a later session on the same topic", async () => {
    reply(reportJson);
    await finishSession(store, sessionId);

    const next = await store.createSession({
      topic: "  diffusion ",
      subject: "biology",
      yearGroup: "Year 10",
    });
    reply(studentJson);
    await teach(store, next.id, "Let's recap.");
    const system = (ai.mock.calls.at(-1)?.[0] as { system: string }).system;
    expect(system).toContain("You told me osmosis is diffusion of salt.");

    const other = await store.createSession({
      topic: "Photosynthesis",
      subject: "Biology",
      yearGroup: "Year 10",
    });
    reply(studentJson);
    await teach(store, other.id, "Plants make food.");
    expect((ai.mock.calls.at(-1)?.[0] as { system: string }).system).not.toContain(
      "osmosis is diffusion of salt",
    );
  });

  it("deleting a session removes its messages, its report and the beliefs that came from it", async () => {
    reply(reportJson);
    await finishSession(store, sessionId);
    await store.deleteSession(sessionId);

    expect(await store.getSession(sessionId)).toBeNull();
    expect(await store.listMessages(sessionId)).toHaveLength(0);
    expect(await store.getReport(sessionId)).toBeNull();
    expect(await store.listBeliefs("biology", "diffusion")).toHaveLength(0);
    expect(store.links).toHaveLength(0);
  });
});

describe("Summarising older turns", () => {
  it("keeps recent turns verbatim and folds older turns into a saved summary", async () => {
    for (let i = 0; i < 8; i += 1) {
      await store.addMessage(sessionId, { role: "teacher", content: `Explanation ${i}` });
      await store.addMessage(sessionId, { role: "student", content: `Question ${i}` });
    }
    const session = await store.getSession(sessionId);
    if (!session) throw new Error("Fixture missing");
    reply("The teacher explained the first four ideas. The student asked for examples.");
    const current = await summariseOlderTurns(store, session, await store.listMessages(sessionId));
    expect(current.summarisedCount).toBe(8);
    expect(current.summary).toContain("first four ideas");
    expect((await store.listMessages(sessionId)).length).toBe(16);
    expect(await store.getSession(sessionId)).toMatchObject({ summarisedCount: 8 });
  });
});

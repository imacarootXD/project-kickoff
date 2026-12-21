import { describe, expect, it } from "vitest";
import { verifyReportEvidence } from "@/lib/ai/evidence";
import { extractPartialReply, parseReport, parseStudentResponse } from "@/lib/ai/parse";

const validStudent = {
  reply: "So is diffusion like when a smell spreads across a room?",
  confusion: 0.4,
  conceptsMentioned: ["diffusion"],
  coachNote: "You used 'concentration gradient' without defining it",
};

describe("AI student reply parsing", () => {
  it("accepts a valid reply", () => {
    const result = parseStudentResponse(JSON.stringify(validStudent));
    expect(result).toEqual({ ok: true, data: { ...validStudent, whiteboardSeen: null } });
  });

  it("accepts a reply wrapped in code fences, with no coach note", () => {
    const text = '```json\n{"reply":"Why?","confusion":1,"conceptsMentioned":[]}\n```';
    const result = parseStudentResponse(text);
    expect(result.ok && result.data).toEqual({
      reply: "Why?",
      confusion: 1,
      conceptsMentioned: [],
      coachNote: null,
      whiteboardSeen: null,
    });
  });

  it.each([
    ["plain text", "I am confused about osmosis."],
    ["cut-off JSON", '{"reply":"So is it'],
    ["missing reply", '{"confusion":0.2,"conceptsMentioned":[]}'],
    ["confusion out of range", '{"reply":"Hi","confusion":3,"conceptsMentioned":[]}'],
    ["wrong types", '{"reply":"Hi","confusion":"high","conceptsMentioned":"none"}'],
  ])("rejects malformed reply: %s", (_name, text) => {
    expect(parseStudentResponse(text).ok).toBe(false);
  });

  it("reads the reply text while the JSON is still arriving", () => {
    const full = JSON.stringify({ reply: 'You said "cells" need\nenergy — why?', confusion: 0.5 });
    expect(extractPartialReply('{"rep')).toBe("");
    expect(extractPartialReply(full.slice(0, 20))).toBe("You said ".slice(0, 20 - 10));
    expect(extractPartialReply(full)).toBe('You said "cells" need\nenergy — why?');
    // A half-arrived escape is held back rather than shown wrongly.
    expect(extractPartialReply('{"reply":"line one\\')).toBe("line one");
  });
});

describe("Evaluator report parsing", () => {
  const validReport = {
    summary: "A clear start.",
    overallConfidence: 0.7,
    concepts: [
      {
        label: "Diffusion",
        status: "understood",
        studentBelief: "You told me particles spread out.",
        strength: 0.8,
        evidence: "particles spread out",
      },
    ],
    gaps: { unansweredQuestions: [], skippedPrerequisites: [] },
    misconceptions: [{ description: "May be wrong.", confidence: 0.3, quote: "it needs energy" }],
    suggestions: ["Define concentration gradient.", "Give an everyday example."],
    links: [],
  };

  it("accepts a valid report", () => {
    expect(parseReport(JSON.stringify(validReport)).ok).toBe(true);
  });

  it("does not present an invented quotation as transcript evidence", () => {
    const result = parseReport(JSON.stringify(validReport));
    if (!result.ok) throw new Error("Fixture invalid");
    const checked = verifyReportEvidence(result.data, [
      {
        id: "1",
        sessionId: "1",
        role: "teacher",
        content: "The particles spread out across the room.",
        confusion: null,
        conceptsMentioned: [],
        coachNote: null,
        whiteboardNote: null,
        createdAt: "2026-12-20",
      },
    ]);
    expect(checked.concepts[0]?.evidence).toBe("particles spread out");
    expect(checked.misconceptions[0]?.quote).toBe("");
  });

  it("rejects an unknown status, a missing quote, and non-JSON", () => {
    const badStatus = {
      ...validReport,
      concepts: [{ ...validReport.concepts[0], status: "mastered" }],
    };
    const noQuote = { ...validReport, misconceptions: [{ description: "x", confidence: 0.5 }] };
    expect(parseReport(JSON.stringify(badStatus)).ok).toBe(false);
    expect(parseReport(JSON.stringify(noQuote)).ok).toBe(false);
    expect(parseReport("Here is my report: it went well.").ok).toBe(false);
  });
});

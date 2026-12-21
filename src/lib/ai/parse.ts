import type { z } from "zod";
import {
  examAnswersSchema,
  examMarksSchema,
  examQuestionsSchema,
  liveCheckSchema,
  reportSchema,
  studentResponseSchema,
  type ReportContent,
  type StudentResponse,
} from "./schemas";

export type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Pulls the first JSON object out of a model reply, tolerating code fences and stray text. */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object found");
  return JSON.parse(text.slice(start, end + 1));
}

function parseWith<S extends z.ZodType>(schema: S, text: string): ParseResult<z.output<S>> {
  let raw: unknown;
  try {
    raw = extractJsonObject(text);
  } catch {
    return { ok: false, error: "The reply was not valid JSON" };
  }
  const result = schema.safeParse(raw);
  if (!result.success) return { ok: false, error: "The reply did not have the expected fields" };
  return { ok: true, data: result.data };
}

export function parseStudentResponse(text: string): ParseResult<StudentResponse> {
  return parseWith(studentResponseSchema, text);
}

export function parseReport(text: string): ParseResult<ReportContent> {
  return parseWith(reportSchema, text);
}

export const parseLiveCheck = (text: string) => parseWith(liveCheckSchema, text);
export const parseExamQuestions = (text: string) => parseWith(examQuestionsSchema, text);
export const parseExamAnswers = (text: string) => parseWith(examAnswersSchema, text);
export const parseExamMarks = (text: string) => parseWith(examMarksSchema, text);

const ESCAPES: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  b: "\b",
  f: "\f",
  '"': '"',
  "\\": "\\",
  "/": "/",
};

/**
 * Reads as much of the "reply" string as has arrived so far from a JSON reply
 * that is still streaming in, so the student's words can appear as they are written.
 */
export function extractPartialReply(buffer: string): string {
  const match = /"reply"\s*:\s*"/.exec(buffer);
  if (!match) return "";
  let out = "";
  let i = match.index + match[0].length;
  while (i < buffer.length) {
    const ch = buffer.charAt(i);
    if (ch === '"') break;
    if (ch !== "\\") {
      out += ch;
      i += 1;
      continue;
    }
    const next = buffer.charAt(i + 1);
    if (next === "") break; // escape not complete yet
    if (next === "u") {
      const hex = buffer.slice(i + 2, i + 6);
      if (hex.length < 4) break;
      const code = Number.parseInt(hex, 16);
      if (!Number.isNaN(code)) out += String.fromCharCode(code);
      i += 6;
      continue;
    }
    out += ESCAPES[next] ?? next;
    i += 2;
  }
  return out;
}

import type { StudyMessage } from "@/lib/study/types";

/** System prompt for shortening older turns so the whole history is not resent every time. */
export const SUMMARISER_SYSTEM = `You shorten the earlier part of a practice lesson between a teacher and a student. Write a neutral summary in under 150 words covering: what the teacher explained (in the teacher's own terms, without judging whether it is correct), what the student asked, and any questions still unanswered. Plain text only. UK spelling.`;

export function buildSummariserInput(previousSummary: string, messages: StudyMessage[]): string {
  const lines = messages
    .map((m) => `${m.role === "teacher" ? "Teacher" : "Student"}: ${m.content}`)
    .join("\n");
  return `${previousSummary ? `Summary so far:\n${previousSummary}\n\n` : ""}New turns to fold in:\n${lines}`;
}

import type { ReportContent } from "./schemas";
import type { StudyMessage } from "@/lib/study/types";

const squash = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Never display invented or paraphrased text as a quotation.
 * Transcript quotes must appear in a message; note quotes must appear in the uploaded notes.
 */
export function verifyReportEvidence(
  report: ReportContent,
  messages: StudyMessage[],
  notes = "",
): ReportContent {
  const quote = (text: string): string => {
    const trimmed = text.trim();
    return trimmed && messages.some((m) => m.content.includes(trimmed)) ? trimmed : "";
  };
  const notesText = squash(notes);
  // Text taken from PDFs has uneven spacing, so spacing and capitals are ignored here.
  const source = (text: string): string => {
    const wanted = squash(text);
    return wanted.length >= 8 && notesText.includes(wanted) ? text.trim() : "";
  };
  return {
    ...report,
    concepts: report.concepts.map((c) => ({
      ...c,
      evidence: quote(c.evidence),
      sourceQuote: source(c.sourceQuote),
    })),
    misconceptions: report.misconceptions.map((m) => ({
      ...m,
      quote: quote(m.quote),
      sourceQuote: source(m.sourceQuote),
    })),
    gaps: {
      ...report.gaps,
      unansweredQuestions: report.gaps.unansweredQuestions.map((q) => ({
        ...q,
        quote: quote(q.quote),
      })),
    },
  };
}

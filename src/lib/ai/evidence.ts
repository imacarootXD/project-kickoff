import type { ReportContent } from "./schemas";
import type { StudyMessage } from "@/lib/study/types";

/** Never display invented or paraphrased text as a quotation from the session. */
export function verifyReportEvidence(report: ReportContent, messages: StudyMessage[]): ReportContent {
  const quote = (text: string): string => {
    const trimmed = text.trim();
    return trimmed && messages.some((m) => m.content.includes(trimmed)) ? trimmed : "";
  };
  return {
    ...report,
    concepts: report.concepts.map((c) => ({ ...c, evidence: quote(c.evidence) })),
    misconceptions: report.misconceptions.map((m) => ({ ...m, quote: quote(m.quote) })),
    gaps: {
      ...report.gaps,
      unansweredQuestions: report.gaps.unansweredQuestions.map((q) => ({ ...q, quote: quote(q.quote) })),
    },
  };
}

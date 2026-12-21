import { BELIEF_STATUSES, type BeliefStatus } from "@/lib/ai/schemas";
import { toKey } from "./config";
import type { StudySession } from "./types";

export interface TopicSummary {
  subjectKey: string;
  topicKey: string;
  subject: string;
  topic: string;
  sessionCount: number;
  finishedCount: number;
  lastSessionAt: string;
}

export interface ProgressBelief {
  sessionId: string;
  conceptLabel: string;
  status: BeliefStatus;
}

export interface TopicProgress {
  sessions: {
    id: string;
    createdAt: string;
    counts: Record<BeliefStatus, number>;
    /** 0 to 1, or null if the student has not sat an exam for this session. */
    examScore: number | null;
  }[];
  /** One row per concept: its status after each session, in session order (null = not covered). */
  concepts: { label: string; statuses: (BeliefStatus | null)[] }[];
}

/** Works out how a topic has gone over time from the evaluator's saved findings. No AI involved. */
export function buildTopicProgress(
  sessions: Pick<StudySession, "id" | "createdAt">[],
  beliefs: ProgressBelief[],
  exams: { sessionId: string; score: number }[],
): TopicProgress {
  const ordered = [...sessions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const index = new Map(ordered.map((s, i) => [s.id, i]));
  const concepts = new Map<string, { label: string; statuses: (BeliefStatus | null)[] }>();
  const rows = ordered.map((s) => ({
    id: s.id,
    createdAt: s.createdAt,
    counts: Object.fromEntries(BELIEF_STATUSES.map((k) => [k, 0])) as Record<BeliefStatus, number>,
    examScore: exams.find((e) => e.sessionId === s.id)?.score ?? null,
  }));
  for (const b of beliefs) {
    const i = index.get(b.sessionId);
    const row = i === undefined ? undefined : rows[i];
    if (i === undefined || !row) continue;
    row.counts[b.status] += 1;
    const key = toKey(b.conceptLabel);
    const concept = concepts.get(key) ?? {
      label: b.conceptLabel,
      statuses: ordered.map(() => null),
    };
    concept.statuses[i] = b.status;
    concepts.set(key, concept);
  }
  return { sessions: rows, concepts: [...concepts.values()] };
}

import type { BeliefStatus, ReportContent } from "@/lib/ai/schemas";

export type SessionStatus = "active" | "finished";
export type MessageRole = "teacher" | "student";

export interface Persona {
  id: string;
  name: string;
  description: string;
  priorKnowledge: string;
}

export interface StudySession {
  id: string;
  personaId: string;
  topic: string;
  topicKey: string;
  subject: string;
  subjectKey: string;
  yearGroup: string;
  status: SessionStatus;
  summary: string;
  summarisedCount: number;
  turnCount: number;
  inputTokens: number;
  outputTokens: number;
  createdAt: string;
  finishedAt: string | null;
}

export interface StudyMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  confusion: number | null;
  conceptsMentioned: string[];
  coachNote: string | null;
  createdAt: string;
}

export interface KnownBelief {
  conceptLabel: string;
  statement: string;
  status: BeliefStatus;
  strength: number;
  lastReinforcedAt: string;
}

export interface StoredReport {
  sessionId: string;
  content: ReportContent;
  createdAt: string;
}

export interface NewSessionInput {
  topic: string;
  subject: string;
  yearGroup: string;
}

export type SessionPatch = Partial<
  Pick<
    StudySession,
    "status" | "summary" | "summarisedCount" | "turnCount" | "inputTokens" | "outputTokens" | "finishedAt"
  >
>;

export interface NewMessageInput {
  role: MessageRole;
  content: string;
  confusion?: number | null;
  conceptsMentioned?: string[];
  coachNote?: string | null;
}

export interface NewBeliefInput {
  conceptId: string;
  sessionId: string;
  topicKey: string;
  subjectKey: string;
  statement: string;
  status: BeliefStatus;
  strength: number;
}

/**
 * Everything the teaching and report logic needs from storage.
 * The live app uses the Lovable Cloud database; tests use an in-memory version.
 */
export interface StudyStore {
  createSession(input: NewSessionInput): Promise<StudySession>;
  getSession(id: string): Promise<StudySession | null>;
  listSessions(): Promise<StudySession[]>;
  updateSession(id: string, patch: SessionPatch): Promise<void>;
  /** Removes the session with its messages, report, beliefs and links. */
  deleteSession(id: string): Promise<void>;

  getPersona(id: string): Promise<Persona | null>;

  listMessages(sessionId: string): Promise<StudyMessage[]>;
  addMessage(sessionId: string, input: NewMessageInput): Promise<StudyMessage>;

  /** Latest belief per concept for this topic and subject, across all of the user's sessions. */
  listBeliefs(subjectKey: string, topicKey: string): Promise<KnownBelief[]>;
  upsertConcept(label: string, subject: string): Promise<string>;
  addBelief(input: NewBeliefInput): Promise<void>;
  addConceptLink(input: { fromId: string; toId: string; sessionId: string; strength: number }): Promise<void>;

  saveReport(sessionId: string, content: ReportContent): Promise<StoredReport>;
  completeSession(session: StudySession, content: ReportContent): Promise<StoredReport>;
  getReport(sessionId: string): Promise<StoredReport | null>;
}

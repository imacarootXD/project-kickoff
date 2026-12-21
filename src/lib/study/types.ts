import type { BeliefStatus, ExamContent, ReportContent } from "@/lib/ai/schemas";
import type { PersonalityKey, PriorKnowledgeKey } from "./config";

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
  personality: PersonalityKey;
  priorKnowledge: PriorKnowledgeKey;
  status: SessionStatus;
  summary: string;
  summarisedCount: number;
  turnCount: number;
  whiteboardsUsed: number;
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
  /** null: no whiteboard shown. Otherwise the student's description of the board ("" until it replies). */
  whiteboardNote: string | null;
  createdAt: string;
}

/** Text taken from a document the user uploaded. The file itself is not kept. */
export interface SessionNote {
  id: string;
  sessionId: string;
  name: string;
  content: string;
  charCount: number;
  createdAt: string;
}

/** A possible mistake flagged by the live checker while teaching. */
export interface LiveAlert {
  id: string;
  sessionId: string;
  description: string;
  confidence: number;
  quote: string;
  createdAt: string;
}

export interface StoredExam {
  sessionId: string;
  content: ExamContent;
  /** 0 to 1. */
  score: number;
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
  personality?: PersonalityKey;
  priorKnowledge?: PriorKnowledgeKey;
}

export type SessionPatch = Partial<
  Pick<
    StudySession,
    | "status"
    | "summary"
    | "summarisedCount"
    | "turnCount"
    | "inputTokens"
    | "outputTokens"
    | "finishedAt"
  >
>;

export interface NewMessageInput {
  role: MessageRole;
  content: string;
  confusion?: number | null;
  conceptsMentioned?: string[];
  coachNote?: string | null;
  whiteboardNote?: string | null;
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
  addConceptLink(input: {
    fromId: string;
    toId: string;
    sessionId: string;
    strength: number;
  }): Promise<void>;

  saveReport(sessionId: string, content: ReportContent): Promise<StoredReport>;
  completeSession(session: StudySession, content: ReportContent): Promise<StoredReport>;
  getReport(sessionId: string): Promise<StoredReport | null>;

  setWhiteboardNote(messageId: string, note: string): Promise<void>;

  listNotes(sessionId: string): Promise<SessionNote[]>;
  addNote(sessionId: string, input: { name: string; content: string }): Promise<SessionNote>;
  deleteNote(noteId: string): Promise<void>;

  addAlerts(
    sessionId: string,
    alerts: { description: string; confidence: number; quote: string }[],
  ): Promise<LiveAlert[]>;
  listAlerts(sessionId: string): Promise<LiveAlert[]>;

  getExam(sessionId: string): Promise<StoredExam | null>;
  saveExam(sessionId: string, content: ExamContent, score: number): Promise<StoredExam>;
}

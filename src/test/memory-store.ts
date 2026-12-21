import type { ExamContent, ReportContent } from "@/lib/ai/schemas";
import { toKey } from "@/lib/study/config";
import type {
  KnownBelief,
  LiveAlert,
  NewBeliefInput,
  NewMessageInput,
  NewSessionInput,
  Persona,
  SessionNote,
  SessionPatch,
  StoredExam,
  StoredReport,
  StudyMessage,
  StudySession,
  StudyStore,
} from "@/lib/study/types";

/** In-memory stand-in for the database, with the same delete rules, used by the tests. */
export class MemoryStudyStore implements StudyStore {
  sessions: StudySession[] = [];
  messages: StudyMessage[] = [];
  reports: StoredReport[] = [];
  concepts: { id: string; label: string; subjectKey: string; labelKey: string }[] = [];
  beliefs: (NewBeliefInput & { at: number })[] = [];
  links: { fromId: string; toId: string; sessionId: string; strength: number }[] = [];
  notes: SessionNote[] = [];
  alerts: LiveAlert[] = [];
  exams: StoredExam[] = [];
  private n = 0;
  private id = () => `id-${(this.n += 1)}`;

  async createSession(input: NewSessionInput): Promise<StudySession> {
    const session: StudySession = {
      id: this.id(),
      personaId: "persona-1",
      topic: input.topic,
      topicKey: toKey(input.topic),
      subject: input.subject,
      subjectKey: toKey(input.subject),
      yearGroup: input.yearGroup,
      personality: input.personality ?? "curious",
      priorKnowledge: input.priorKnowledge ?? "little",
      status: "active",
      summary: "",
      summarisedCount: 0,
      turnCount: 0,
      whiteboardsUsed: 0,
      inputTokens: 0,
      outputTokens: 0,
      createdAt: new Date().toISOString(),
      finishedAt: null,
    };
    this.sessions.push(session);
    return { ...session };
  }
  async getSession(id: string) {
    const s = this.sessions.find((x) => x.id === id);
    return s ? { ...s } : null;
  }
  async listSessions() {
    return this.sessions.map((s) => ({ ...s }));
  }
  async updateSession(id: string, patch: SessionPatch) {
    const s = this.sessions.find((x) => x.id === id);
    if (s) Object.assign(s, patch);
  }
  async deleteSession(id: string) {
    this.sessions = this.sessions.filter((s) => s.id !== id);
    this.messages = this.messages.filter((m) => m.sessionId !== id);
    this.reports = this.reports.filter((r) => r.sessionId !== id);
    this.beliefs = this.beliefs.filter((b) => b.sessionId !== id);
    this.links = this.links.filter((l) => l.sessionId !== id);
    this.notes = this.notes.filter((n) => n.sessionId !== id);
    this.alerts = this.alerts.filter((a) => a.sessionId !== id);
    this.exams = this.exams.filter((e) => e.sessionId !== id);
  }
  async getPersona(id: string): Promise<Persona | null> {
    return {
      id,
      name: "Curious Year 10 student",
      description: "Curious.",
      priorKnowledge: "Little.",
    };
  }
  async listMessages(sessionId: string) {
    return this.messages.filter((m) => m.sessionId === sessionId).map((m) => ({ ...m }));
  }
  async addMessage(sessionId: string, input: NewMessageInput): Promise<StudyMessage> {
    const message: StudyMessage = {
      id: this.id(),
      sessionId,
      role: input.role,
      content: input.content,
      confusion: input.confusion ?? null,
      conceptsMentioned: input.conceptsMentioned ?? [],
      coachNote: input.coachNote ?? null,
      whiteboardNote: input.whiteboardNote ?? null,
      createdAt: new Date().toISOString(),
    };
    if (message.whiteboardNote !== null) {
      const session = this.sessions.find((s) => s.id === sessionId);
      if (session) session.whiteboardsUsed += 1;
    }
    this.messages.push(message);
    return { ...message };
  }
  async listBeliefs(subjectKey: string, topicKey: string): Promise<KnownBelief[]> {
    const seen = new Set<string>();
    const out: KnownBelief[] = [];
    const rows = this.beliefs
      .filter((b) => b.subjectKey === subjectKey && b.topicKey === topicKey)
      .sort((a, b) => b.at - a.at);
    for (const b of rows) {
      if (seen.has(b.conceptId)) continue;
      seen.add(b.conceptId);
      out.push({
        conceptLabel: this.concepts.find((c) => c.id === b.conceptId)?.label ?? "Concept",
        statement: b.statement,
        status: b.status,
        strength: b.strength,
        lastReinforcedAt: new Date(b.at).toISOString(),
      });
    }
    return out;
  }
  async upsertConcept(label: string, subject: string) {
    const subjectKey = toKey(subject);
    const labelKey = toKey(label);
    const found = this.concepts.find((c) => c.subjectKey === subjectKey && c.labelKey === labelKey);
    if (found) return found.id;
    const id = this.id();
    this.concepts.push({ id, label, subjectKey, labelKey });
    return id;
  }
  async addBelief(input: NewBeliefInput) {
    this.beliefs.push({ ...input, at: (this.n += 1) });
  }
  async addConceptLink(input: {
    fromId: string;
    toId: string;
    sessionId: string;
    strength: number;
  }) {
    this.links.push(input);
  }
  async saveReport(sessionId: string, content: ReportContent): Promise<StoredReport> {
    const report = { sessionId, content, createdAt: new Date().toISOString() };
    this.reports.push(report);
    return report;
  }
  async completeSession(session: StudySession, content: ReportContent): Promise<StoredReport> {
    const existing = await this.getReport(session.id);
    if (existing) return existing;
    const ids = new Map<string, string>();
    for (const c of content.concepts) {
      const id = await this.upsertConcept(c.label, session.subject);
      ids.set(toKey(c.label), id);
      await this.addBelief({
        conceptId: id,
        sessionId: session.id,
        topicKey: session.topicKey,
        subjectKey: session.subjectKey,
        statement: c.studentBelief,
        status: c.status,
        strength: c.strength,
      });
    }
    for (const l of content.links) {
      const fromId = ids.get(toKey(l.from));
      const toId = ids.get(toKey(l.to));
      if (fromId && toId && fromId !== toId)
        await this.addConceptLink({ fromId, toId, sessionId: session.id, strength: l.strength });
    }
    const report = await this.saveReport(session.id, content);
    await this.updateSession(session.id, {
      status: "finished",
      finishedAt: new Date().toISOString(),
      inputTokens: session.inputTokens,
      outputTokens: session.outputTokens,
    });
    return report;
  }
  async getReport(sessionId: string) {
    return this.reports.find((r) => r.sessionId === sessionId) ?? null;
  }
  async setWhiteboardNote(messageId: string, note: string) {
    const m = this.messages.find((x) => x.id === messageId);
    if (m) m.whiteboardNote = note;
  }
  async listNotes(sessionId: string) {
    return this.notes.filter((n) => n.sessionId === sessionId);
  }
  async addNote(sessionId: string, input: { name: string; content: string }): Promise<SessionNote> {
    const note = {
      id: this.id(),
      sessionId,
      ...input,
      charCount: input.content.length,
      createdAt: new Date().toISOString(),
    };
    this.notes.push(note);
    return note;
  }
  async deleteNote(noteId: string) {
    this.notes = this.notes.filter((n) => n.id !== noteId);
  }
  async addAlerts(
    sessionId: string,
    alerts: { description: string; confidence: number; quote: string }[],
  ) {
    const saved = alerts.map((a) => ({
      id: this.id(),
      sessionId,
      ...a,
      createdAt: new Date().toISOString(),
    }));
    this.alerts.push(...saved);
    return saved;
  }
  async listAlerts(sessionId: string) {
    return this.alerts.filter((a) => a.sessionId === sessionId);
  }
  async getExam(sessionId: string) {
    return this.exams.find((e) => e.sessionId === sessionId) ?? null;
  }
  async saveExam(sessionId: string, content: ExamContent, score: number): Promise<StoredExam> {
    const exam = { sessionId, content, score, createdAt: new Date().toISOString() };
    this.exams.push(exam);
    return exam;
  }
}

/** Builds the stream of events the mocked AI SDK returns for one reply. */
export function fakeAiStream(text: string, chunkSize = 7) {
  const events: unknown[] = [{ type: "message_start", message: { usage: { input_tokens: 100 } } }];
  for (let i = 0; i < text.length; i += chunkSize) {
    events.push({
      type: "content_block_delta",
      delta: { type: "text_delta", text: text.slice(i, i + chunkSize) },
    });
  }
  events.push({ type: "message_delta", usage: { output_tokens: 20 } });
  return {
    async *[Symbol.asyncIterator]() {
      yield* events;
    },
  };
}

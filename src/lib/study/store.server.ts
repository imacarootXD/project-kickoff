import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  examContentSchema,
  reportSchema,
  type BeliefStatus,
  type ExamContent,
  type ReportContent,
} from "@/lib/ai/schemas";
import type { Database, Tables } from "@/integrations/supabase/types";
import {
  PERSONALITY_KEYS,
  PRIOR_KNOWLEDGE_KEYS,
  toKey,
  type PersonalityKey,
  type PriorKnowledgeKey,
} from "./config";
import type { ProgressBelief, TopicSummary } from "./progress";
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
} from "./types";

type Db = SupabaseClient<Database>;

function toSession(row: Tables<"sessions">): StudySession {
  return {
    id: row.id,
    personaId: row.persona_id,
    topic: row.topic,
    topicKey: row.topic_key,
    subject: row.subject,
    subjectKey: row.subject_key,
    yearGroup: row.year_group,
    personality:
      PERSONALITY_KEYS.find((k) => k === row.personality) ?? ("curious" satisfies PersonalityKey),
    priorKnowledge:
      PRIOR_KNOWLEDGE_KEYS.find((k) => k === row.prior_knowledge) ??
      ("little" satisfies PriorKnowledgeKey),
    status: row.status === "finished" ? "finished" : "active",
    summary: row.summary,
    summarisedCount: row.summarised_count,
    turnCount: row.turn_count,
    whiteboardsUsed: row.whiteboards_used,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

function toMessage(row: Tables<"messages">): StudyMessage {
  return {
    id: row.id,
    sessionId: row.session_id,
    role: row.role === "student" ? "student" : "teacher",
    content: row.content,
    confusion: row.confusion,
    conceptsMentioned: row.concepts_mentioned,
    coachNote: row.coach_note,
    whiteboardNote: row.whiteboard_note,
    createdAt: row.created_at,
  };
}

function toNote(row: Tables<"session_notes">): SessionNote {
  return {
    id: row.id,
    sessionId: row.session_id,
    name: row.name,
    content: row.content,
    charCount: row.char_count,
    createdAt: row.created_at,
  };
}

function toAlert(row: Tables<"live_alerts">): LiveAlert {
  return {
    id: row.id,
    sessionId: row.session_id,
    description: row.description,
    confidence: row.confidence,
    quote: row.quote,
    createdAt: row.created_at,
  };
}

function toExam(row: Tables<"exams">): StoredExam | null {
  const parsed = examContentSchema.safeParse(row.content);
  if (!parsed.success) return null;
  return {
    sessionId: row.session_id,
    content: parsed.data,
    score: row.score,
    createdAt: row.created_at,
  };
}

function toReport(row: Tables<"reports">): StoredReport | null {
  const parsed = reportSchema.safeParse(row.content);
  if (!parsed.success) return null;
  return { sessionId: row.session_id, content: parsed.data, createdAt: row.created_at };
}

function fail(error: { message: string } | null): void {
  // The message is a database error, never transcript text.
  if (error) throw new Error(`Database error: ${error.message}`);
}

/** Storage in the Lovable Cloud database, acting as the signed-in user (their access rules apply). */
export class CloudStudyStore implements StudyStore {
  constructor(
    private readonly db: Db,
    private readonly userId: string,
  ) {}

  async createSession(input: NewSessionInput): Promise<StudySession> {
    const { data, error } = await this.db
      .from("sessions")
      .insert({
        user_id: this.userId,
        topic: input.topic,
        topic_key: toKey(input.topic),
        subject: input.subject,
        subject_key: toKey(input.subject),
        year_group: input.yearGroup,
        ...(input.personality && { personality: input.personality }),
        ...(input.priorKnowledge && { prior_knowledge: input.priorKnowledge }),
      })
      .select()
      .single();
    fail(error);
    return toSession(data!);
  }

  async getSession(id: string): Promise<StudySession | null> {
    const { data, error } = await this.db.from("sessions").select().eq("id", id).maybeSingle();
    fail(error);
    return data ? toSession(data) : null;
  }

  async listSessions(page = 1, finishedOnly = false): Promise<StudySession[]> {
    const start = (Math.max(1, Math.floor(page)) - 1) * 20;
    const rows: Tables<"sessions">[] = [];
    // Fill a screenful even if the service's row cap is lower than 20.
    while (rows.length < 20) {
      let query = this.db
        .from("sessions")
        .select()
        .order("created_at", { ascending: false })
        .order("id");
      if (finishedOnly) query = query.eq("status", "finished");
      const { data, error } = await query.range(start + rows.length, start + 19);
      fail(error);
      if (!data?.length) break;
      rows.push(...data);
    }
    return rows.map(toSession);
  }

  async updateSession(id: string, patch: SessionPatch): Promise<void> {
    const { error } = await this.db
      .from("sessions")
      .update({
        ...(patch.status !== undefined && { status: patch.status }),
        ...(patch.summary !== undefined && { summary: patch.summary }),
        ...(patch.summarisedCount !== undefined && { summarised_count: patch.summarisedCount }),
        ...(patch.turnCount !== undefined && { turn_count: patch.turnCount }),
        ...(patch.inputTokens !== undefined && { input_tokens: patch.inputTokens }),
        ...(patch.outputTokens !== undefined && { output_tokens: patch.outputTokens }),
        ...(patch.finishedAt !== undefined && { finished_at: patch.finishedAt }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    fail(error);
  }

  async deleteSession(id: string): Promise<void> {
    // Messages, the report, beliefs and links go with it (database cascade).
    const { error } = await this.db.from("sessions").delete().eq("id", id);
    fail(error);
  }

  async getPersona(id: string): Promise<Persona | null> {
    const { data, error } = await this.db
      .from("student_personas")
      .select()
      .eq("id", id)
      .maybeSingle();
    fail(error);
    if (!data) return null;
    return {
      id: data.id,
      name: data.name,
      description: data.description,
      priorKnowledge: data.prior_knowledge,
    };
  }

  async listMessages(sessionId: string): Promise<StudyMessage[]> {
    const { data, error } = await this.db
      .from("messages")
      .select()
      .eq("session_id", sessionId)
      .order("created_at")
      .order("id")
      .limit(500);
    fail(error);
    return (data ?? []).map(toMessage);
  }

  async addMessage(sessionId: string, input: NewMessageInput): Promise<StudyMessage> {
    const { data, error } = await this.db
      .from("messages")
      .insert({
        session_id: sessionId,
        user_id: this.userId,
        role: input.role,
        content: input.content,
        confusion: input.confusion ?? null,
        concepts_mentioned: input.conceptsMentioned ?? [],
        coach_note: input.coachNote ?? null,
        whiteboard_note: input.whiteboardNote ?? null,
      })
      .select()
      .single();
    fail(error);
    return toMessage(data!);
  }

  async listBeliefs(subjectKey: string, topicKey: string): Promise<KnownBelief[]> {
    const { data, error } = await this.db
      .from("beliefs")
      .select("concept_id, statement, status, strength, last_reinforced_at, concepts(label)")
      .eq("subject_key", subjectKey)
      .eq("topic_key", topicKey)
      .order("last_reinforced_at", { ascending: false })
      .order("id")
      .limit(300);
    fail(error);
    const seen = new Set<string>();
    const out: KnownBelief[] = [];
    for (const row of data ?? []) {
      if (seen.has(row.concept_id)) continue; // newest belief per concept wins
      seen.add(row.concept_id);
      out.push({
        conceptLabel: row.concepts?.label ?? "Concept",
        statement: row.statement,
        status: row.status as BeliefStatus,
        strength: row.strength,
        lastReinforcedAt: row.last_reinforced_at,
      });
    }
    return out;
  }

  async upsertConcept(label: string, subject: string): Promise<string> {
    const keys = { subject_key: toKey(subject), label_key: toKey(label) };
    const found = await this.db.from("concepts").select("id").match(keys).maybeSingle();
    fail(found.error);
    if (found.data) return found.data.id;
    const { data, error } = await this.db
      .from("concepts")
      .insert({ user_id: this.userId, label, subject, ...keys })
      .select("id")
      .single();
    fail(error);
    return data!.id;
  }

  async addBelief(input: NewBeliefInput): Promise<void> {
    const { error } = await this.db.from("beliefs").insert({
      user_id: this.userId,
      concept_id: input.conceptId,
      session_id: input.sessionId,
      topic_key: input.topicKey,
      subject_key: input.subjectKey,
      statement: input.statement,
      status: input.status,
      strength: input.strength,
    });
    fail(error);
  }

  async addConceptLink(input: {
    fromId: string;
    toId: string;
    sessionId: string;
    strength: number;
  }): Promise<void> {
    const { error } = await this.db.from("concept_links").insert({
      user_id: this.userId,
      from_id: input.fromId,
      to_id: input.toId,
      session_id: input.sessionId,
      strength: input.strength,
    });
    fail(error);
  }

  async saveReport(sessionId: string, content: ReportContent): Promise<StoredReport> {
    const { data, error } = await this.db
      .from("reports")
      .insert({ session_id: sessionId, user_id: this.userId, content })
      .select()
      .single();
    fail(error);
    return { sessionId, content, createdAt: data!.created_at };
  }

  async completeSession(session: StudySession, content: ReportContent): Promise<StoredReport> {
    const { error } = await this.db.rpc("complete_study_session", {
      p_session_id: session.id,
      p_report: content,
      p_input_tokens: session.inputTokens,
      p_output_tokens: session.outputTokens,
    });
    fail(error);
    const report = await this.getReport(session.id);
    if (!report) throw new Error("Report could not be saved");
    return report;
  }

  async getReport(sessionId: string): Promise<StoredReport | null> {
    const { data, error } = await this.db
      .from("reports")
      .select()
      .eq("session_id", sessionId)
      .maybeSingle();
    fail(error);
    return data ? toReport(data) : null;
  }

  async setWhiteboardNote(messageId: string, note: string): Promise<void> {
    const { error } = await this.db
      .from("messages")
      .update({ whiteboard_note: note })
      .eq("id", messageId);
    fail(error);
  }

  async listNotes(sessionId: string): Promise<SessionNote[]> {
    const { data, error } = await this.db
      .from("session_notes")
      .select()
      .eq("session_id", sessionId)
      .order("created_at")
      .order("id")
      .limit(20);
    fail(error);
    return (data ?? []).map(toNote);
  }

  async addNote(sessionId: string, input: { name: string; content: string }): Promise<SessionNote> {
    const { data, error } = await this.db
      .from("session_notes")
      .insert({
        session_id: sessionId,
        user_id: this.userId,
        name: input.name,
        content: input.content,
        char_count: input.content.length,
      })
      .select()
      .single();
    fail(error);
    return toNote(data!);
  }

  async deleteNote(noteId: string): Promise<void> {
    const { error } = await this.db.from("session_notes").delete().eq("id", noteId);
    fail(error);
  }

  async addAlerts(
    sessionId: string,
    alerts: { description: string; confidence: number; quote: string }[],
  ): Promise<LiveAlert[]> {
    if (alerts.length === 0) return [];
    const { data, error } = await this.db
      .from("live_alerts")
      .insert(alerts.map((a) => ({ ...a, session_id: sessionId, user_id: this.userId })))
      .select();
    fail(error);
    return (data ?? []).map(toAlert);
  }

  async listAlerts(sessionId: string): Promise<LiveAlert[]> {
    const { data, error } = await this.db
      .from("live_alerts")
      .select()
      .eq("session_id", sessionId)
      .order("created_at")
      .order("id")
      .limit(200);
    fail(error);
    return (data ?? []).map(toAlert);
  }

  async getExam(sessionId: string): Promise<StoredExam | null> {
    const { data, error } = await this.db
      .from("exams")
      .select()
      .eq("session_id", sessionId)
      .maybeSingle();
    fail(error);
    return data ? toExam(data) : null;
  }

  async saveExam(sessionId: string, content: ExamContent, score: number): Promise<StoredExam> {
    // Privileged write only after an owner-scoped read verifies the session and its report.
    const session = await this.getSession(sessionId);
    if (!session || !(await this.getReport(sessionId)))
      throw new Error("Finish your own session first");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("exams")
      .insert({ session_id: sessionId, user_id: this.userId, content, score })
      .select()
      .single();
    fail(error);
    return { sessionId, content, score, createdAt: data!.created_at };
  }

  // ---- Progress page (read-only summaries) ----

  /** One row per topic the user has taught, newest first. Counted in the database. */
  async listTopics(): Promise<TopicSummary[]> {
    const { data, error } = await this.db
      .from("topic_progress")
      .select()
      .order("last_session_at", { ascending: false })
      .order("topic_key")
      .limit(200);
    fail(error);
    return (data ?? []).flatMap((r) =>
      r.subject_key !== null && r.topic_key !== null
        ? [
            {
              subjectKey: r.subject_key,
              topicKey: r.topic_key,
              subject: r.subject ?? r.subject_key,
              topic: r.topic ?? r.topic_key,
              sessionCount: r.session_count ?? 0,
              finishedCount: r.finished_count ?? 0,
              lastSessionAt: r.last_session_at ?? "",
            },
          ]
        : [],
    );
  }

  /** The latest finished sessions on one topic (up to 30), oldest first, with their beliefs and exam scores. */
  async topicHistory(
    subjectKey: string,
    topicKey: string,
  ): Promise<{
    sessions: StudySession[];
    beliefs: ProgressBelief[];
    exams: { sessionId: string; score: number }[];
  }> {
    const { data: rows, error } = await this.db
      .from("sessions")
      .select()
      .eq("subject_key", subjectKey)
      .eq("topic_key", topicKey)
      .eq("status", "finished")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(30);
    fail(error);
    const sessions = (rows ?? []).map(toSession).reverse();
    const ids = sessions.map((s) => s.id);
    if (ids.length === 0) return { sessions, beliefs: [], exams: [] };
    const beliefs: ProgressBelief[] = [];
    // Read in pages so a low row cap cannot cut the list short.
    for (;;) {
      const { data, error: beliefError } = await this.db
        .from("beliefs")
        .select("session_id, status, concepts(label)")
        .in("session_id", ids)
        .order("created_at")
        .order("id")
        .range(beliefs.length, beliefs.length + 499);
      fail(beliefError);
      if (!data?.length) break;
      beliefs.push(
        ...data.map((b) => ({
          sessionId: b.session_id,
          conceptLabel: b.concepts?.label ?? "Concept",
          status: b.status as BeliefStatus,
        })),
      );
      if (beliefs.length >= 3000) break;
    }
    const { data: examRows, error: examError } = await this.db
      .from("exams")
      .select("session_id, score")
      .in("session_id", ids);
    fail(examError);
    return {
      sessions,
      beliefs,
      exams: (examRows ?? []).map((e) => ({ sessionId: e.session_id, score: e.score })),
    };
  }
}

/** For server routes: checks the caller's sign-in token and returns storage that acts as them. */
export async function storeFromRequest(request: Request): Promise<CloudStudyStore | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || token.split(".").length !== 3 || !url || !key) return null;
  const db = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (error || !userId) return null;
  return new CloudStudyStore(db, userId);
}

import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { NotesPanel, type NoteSummary } from "@/components/study/notes-panel";
import { PageError, PageMissing } from "@/components/study/page-states";
import { Whiteboard } from "@/components/study/whiteboard";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSpeechInput } from "@/hooks/use-speech-input";
import { supabase } from "@/integrations/supabase/client";
import { MAX_MESSAGE_LENGTH } from "@/lib/study/config";
import { PERSONALITIES, PRIOR_KNOWLEDGE } from "@/lib/study/personas";
import { sessionQuery } from "@/lib/study/queries";
import { finishSessionFn } from "@/lib/study/sessions.functions";
import type { TurnEvent } from "@/lib/study/turn.server";
import type { LiveAlert, StudyMessage, StudySession } from "@/lib/study/types";

export const Route = createFileRoute("/_authenticated/sessions/$sessionId")({
  head: () => ({
    meta: [
      { title: "Teaching session — Study AI" },
      {
        name: "description",
        content: "Teach the AI student and see where your explanation gets stuck.",
      },
      { property: "og:title", content: "Teaching session — Study AI" },
      {
        property: "og:description",
        content: "Teach the AI student and see where your explanation gets stuck.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context, params }) => {
    const data = await context.queryClient.fetchQuery(sessionQuery(params.sessionId));
    if (!data) throw notFound();
    return null;
  },
  errorComponent: ({ reset }) => <PageError reset={reset} />,
  notFoundComponent: PageMissing,
  component: TeachingRoute,
});

function TeachingRoute() {
  const { sessionId } = Route.useParams();
  const { data } = useSuspenseQuery(sessionQuery(sessionId));
  if (!data) return <PageMissing />;
  return (
    <Teaching
      key={sessionId}
      initialSession={data.session}
      initialMessages={data.messages}
      initialAlerts={data.alerts}
      initialNotes={data.notes}
      rememberedCount={data.rememberedCount}
      maxTurns={data.maxTurns}
      maxNotes={data.maxNotes}
      maxWhiteboards={data.maxWhiteboards}
      liveCheckEvery={data.liveCheckEvery}
    />
  );
}

function confusionLabel(value: number): string {
  if (value < 0.25) return "Following well";
  if (value < 0.5) return "A little unsure";
  if (value < 0.75) return "Confused";
  return "Very confused";
}

function Teaching(props: {
  initialSession: StudySession;
  initialMessages: StudyMessage[];
  initialAlerts: LiveAlert[];
  initialNotes: NoteSummary[];
  rememberedCount: number;
  maxTurns: number;
  maxNotes: number;
  maxWhiteboards: number;
  liveCheckEvery: number;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [session, setSession] = useState(props.initialSession);
  const [messages, setMessages] = useState(props.initialMessages);
  const [draft, setDraft] = useState("");
  const [alerts, setAlerts] = useState(props.initialAlerts);
  const [streaming, setStreaming] = useState<string | null>(null);
  /** True from sending until the server has finished everything for the turn. */
  const [working, setWorking] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  /** Kept so "Try again" can show the same whiteboard picture. Never stored. */
  const lastBoard = useRef<string | null>(null);
  const [error, setError] = useState<{ text: string; canRetry: boolean } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const busy = working;
  const boardsUsed = session.whiteboardsUsed;
  const speech = useSpeechInput((text) =>
    setDraft((d) => `${d}${d && !/\s$/.test(d) ? " " : ""}${text}`.slice(0, MAX_MESSAGE_LENGTH)),
  );
  const finished = session.status === "finished";
  const lastIsTeacher = messages.at(-1)?.role === "teacher";
  const turnsLeft = Math.max(0, props.maxTurns - session.turnCount);
  const studentMessages = messages.filter((m) => m.role === "student");
  const confusion = studentMessages.at(-1)?.confusion ?? null;
  const coachNotes = studentMessages.filter((m) => m.coachNote).reverse();

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, streaming]);

  // Sends a new message, or (with no content) asks again for a reply to the last saved message.
  const runTurn = async (turn: { content?: string; whiteboard?: string; retry?: boolean }) => {
    speech.stop();
    setError(null);
    setStreaming("");
    setWorking(true);
    if (!turn.retry) lastBoard.current = turn.whiteboard ?? null;
    let failure: { text: string; canRetry: boolean } | null = null;
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/teach", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${data.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ sessionId: session.id, ...turn }),
      });
      if (!response.ok || !response.body) {
        throw new Error(response.status === 401 ? "Please sign in again." : "");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let ended = false;
      const handle = (event: TurnEvent) => {
        if (event.type === "saved") {
          setMessages((m) => [...m, event.message]);
          setDraft("");
        } else if (event.type === "delta") setStreaming((s) => (s ?? "") + event.text);
        else if (event.type === "reset") setStreaming("");
        else if (event.type === "done") {
          ended = true;
          setMessages((m) => [...m, event.message]);
          setSession(event.session);
          setStreaming(null);
        } else if (event.type === "whiteboard") {
          setMessages((m) =>
            m.map((x) => (x.id === event.messageId ? { ...x, whiteboardNote: event.note } : x)),
          );
        } else if (event.type === "alerts") setAlerts((a) => [...a, ...event.alerts]);
        else if (event.type === "session") setSession(event.session);
        else {
          ended = true;
          failure = { text: event.message, canRetry: event.canRetry };
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) if (line.trim()) handle(JSON.parse(line) as TurnEvent);
      }
      if (!ended) throw new Error("");
    } catch (e) {
      const text = e instanceof Error && e.message ? e.message : "";
      failure = {
        text: text || "The connection dropped. Anything already sent is saved. Please try again.",
        canRetry: true,
      };
    }
    setStreaming(null);
    setWorking(false);
    if (failure) {
      setError(failure);
      // Pick up anything that was saved before the failure.
      const fresh = await queryClient.fetchQuery(sessionQuery(session.id)).catch(() => null);
      if (fresh) {
        setMessages(fresh.messages);
        setSession(fresh.session);
      }
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    void runTurn({ content });
  };

  const showBoard = (whiteboard: string) => {
    if (busy) return;
    const content = draft.trim();
    void runTurn(content ? { content, whiteboard } : { whiteboard });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  const finish = useServerFn(finishSessionFn);
  const finishing = useMutation({
    mutationFn: () => finish({ data: { sessionId: session.id } }),
    onSuccess: async (result) => {
      if (!result.ok) return setError({ text: result.error, canRetry: false });
      await queryClient.invalidateQueries({ queryKey: ["sessions"] });
      void navigate({ to: "/reports/$sessionId", params: { sessionId: session.id } });
    },
    onError: () =>
      setError({
        text: "The report could not be written. Your session is saved. Please try again.",
        canRetry: false,
      }),
  });

  const canFinish = !finished && !busy && messages.some((m) => m.role === "teacher");

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {session.subject} · {session.yearGroup} · {PERSONALITIES[session.personality].label}{" "}
            student · Already knows: {PRIOR_KNOWLEDGE[session.priorKnowledge].label.toLowerCase()}
          </p>
          <h1 className="text-3xl font-semibold break-words">{session.topic}</h1>
        </div>
        {finished ? (
          <Button asChild>
            <Link to="/reports/$sessionId" params={{ sessionId: session.id }}>
              View report
            </Link>
          </Button>
        ) : (
          <Button
            onClick={() => finishing.mutate()}
            disabled={!canFinish || finishing.isPending}
            variant="secondary"
            className="border border-input"
          >
            {finishing.isPending ? "Writing your report…" : "Finish session"}
          </Button>
        )}
      </header>
      {finishing.isPending && (
        <p role="status" className="rounded-md border-l-4 border-success bg-success-soft px-3 py-2">
          The evaluator is reading your session. This usually takes under a minute.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <section
            aria-label="Conversation with the AI student"
            className="flex min-w-0 flex-col rounded-lg border border-border bg-card"
          >
            <div
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              className="max-h-[60vh] min-h-64 space-y-4 overflow-y-auto p-4"
              tabIndex={0}
              aria-label="Messages"
            >
              {messages.length === 0 && !busy && (
                <p className="text-muted-foreground">
                  {props.rememberedCount > 0
                    ? `The student remembers ${props.rememberedCount} ${props.rememberedCount === 1 ? "idea" : "ideas"} from your earlier sessions on this topic. Pick up where you left off.`
                    : "The student knows almost nothing about this topic yet. Start explaining, as you would to a class."}
                </p>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={m.role === "teacher" ? "flex justify-end" : "flex justify-start"}
                >
                  <div
                    className={`max-w-[85%] rounded-lg px-4 py-2 ${m.role === "teacher" ? "bg-primary text-primary-foreground" : "bg-student"}`}
                  >
                    <p className="text-sm font-bold">{m.role === "teacher" ? "You" : "Student"}</p>
                    <p className="break-words whitespace-pre-wrap">{m.content}</p>
                    {m.whiteboardNote !== null && (
                      <p className="mt-1 border-t border-current/30 pt-1 text-sm">
                        Whiteboard shown.
                        {m.whiteboardNote ? ` What the student saw: ${m.whiteboardNote}` : ""}
                      </p>
                    )}
                  </div>
                </div>
              ))}
              {streaming !== null && (
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-lg bg-student px-4 py-2" aria-busy="true">
                    <p className="text-sm font-bold">Student</p>
                    {streaming ? (
                      <p className="break-words whitespace-pre-wrap">{streaming}</p>
                    ) : (
                      <p className="text-muted-foreground motion-safe:animate-pulse">
                        The student is thinking…
                      </p>
                    )}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {error && (
              <div
                role="alert"
                className="mx-4 mb-3 flex flex-wrap items-center gap-3 rounded-md border-l-4 border-destructive bg-danger-soft px-3 py-2"
              >
                <p className="min-w-0 flex-1 basis-48">{error.text}</p>
                {error.canRetry && lastIsTeacher && !busy && (
                  <Button
                    variant="outline"
                    className="border-input"
                    onClick={() =>
                      void runTurn({
                        retry: true,
                        ...(lastBoard.current && { whiteboard: lastBoard.current }),
                      })
                    }
                  >
                    Try again
                  </Button>
                )}
              </div>
            )}

            {finished ? (
              <p className="border-t border-border p-4 text-muted-foreground">
                This session is finished. Start a new session on the same topic to keep teaching;
                the student will remember what it learnt.
              </p>
            ) : turnsLeft === 0 ? (
              <p className="border-t border-border p-4">
                You have used all {props.maxTurns} turns in this session. Finish the session to see
                your report.
              </p>
            ) : (
              <form onSubmit={submit} className="space-y-2 border-t border-border p-4">
                <Label htmlFor="teach-input">Your explanation</Label>
                <Textarea
                  id="teach-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onKeyDown}
                  maxLength={MAX_MESSAGE_LENGTH}
                  rows={3}
                  aria-describedby="teach-hint speech-note"
                  className="border-input text-base"
                />
                {speech.listening && (
                  <p
                    role="status"
                    className="rounded-md border-l-4 border-success bg-success-soft px-3 py-2 text-sm"
                  >
                    Listening. Speak your explanation, then press “Stop speaking”.
                    {speech.interim && (
                      <span className="text-muted-foreground"> {speech.interim}</span>
                    )}
                  </p>
                )}
                {speech.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {speech.error}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p id="teach-hint" className="text-sm text-muted-foreground">
                    Press Enter to send, Shift and Enter for a new line. {turnsLeft} of{" "}
                    {props.maxTurns} turns left.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {speech.supported && (
                      <Button
                        type="button"
                        variant="secondary"
                        aria-pressed={speech.listening}
                        onClick={speech.listening ? speech.stop : speech.start}
                        disabled={busy}
                        className="h-11 border border-input"
                      >
                        {speech.listening ? "Stop speaking" : "Speak"}
                      </Button>
                    )}
                    <Button
                      type="submit"
                      disabled={busy || !draft.trim() || (lastIsTeacher && !!error)}
                      className="h-11"
                    >
                      {streaming !== null
                        ? "Waiting for the student…"
                        : busy
                          ? "Finishing up…"
                          : "Send"}
                    </Button>
                  </div>
                </div>
                <p id="speech-note" className="text-sm text-muted-foreground">
                  {speech.supported
                    ? "Speaking aloud is the best way to rehearse: press “Speak” and talk as you would in class. Your browser turns your voice into text, and some browsers send the sound to their maker’s speech service to do it. Study AI never receives or keeps the sound, only the text you send."
                    : "This browser cannot turn speech into text, so please type. Saying your explanation aloud as you type still helps."}
                </p>
              </form>
            )}
          </section>

          {!finished && turnsLeft > 0 && (
            <section
              aria-labelledby="board-heading"
              className="space-y-3 rounded-lg border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="board-heading" className="text-xl font-semibold">
                  Whiteboard
                </h2>
                <Button
                  variant="outline"
                  className="border-input"
                  aria-expanded={boardOpen}
                  aria-controls="board-panel"
                  onClick={() => setBoardOpen((o) => !o)}
                >
                  {boardOpen ? "Hide whiteboard" : "Open whiteboard"}
                </Button>
              </div>
              <div id="board-panel" hidden={!boardOpen}>
                <Whiteboard
                  canShow={!busy && !(lastIsTeacher && !!error)}
                  showsLeft={Math.max(0, props.maxWhiteboards - boardsUsed)}
                  onShow={showBoard}
                />
              </div>
            </section>
          )}
        </div>

        <aside aria-labelledby="coach-heading" className="space-y-5">
          <div className="space-y-4 rounded-lg border border-border bg-card p-4">
            <h2 id="coach-heading" className="text-xl font-semibold">
              Coach
            </h2>
            <div>
              <h3 className="font-sans text-sm font-bold">How the student is following</h3>
              {confusion === null ? (
                <p className="text-sm text-muted-foreground">
                  You will see this after the student's first reply.
                </p>
              ) : (
                <>
                  <p>{confusionLabel(confusion)}</p>
                  <div
                    role="meter"
                    aria-label="Student confusion"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(confusion * 100)}
                    aria-valuetext={confusionLabel(confusion)}
                    className="mt-1 h-3 overflow-hidden rounded-full border border-input bg-muted"
                  >
                    <div
                      className="h-full bg-warning"
                      style={{ width: `${Math.round(confusion * 100)}%` }}
                    />
                  </div>
                </>
              )}
            </div>
            <div>
              <h3 className="font-sans text-sm font-bold">Tips</h3>
              {coachNotes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Occasional tips about how clear your explanation is will appear here.
                </p>
              ) : (
                <ul aria-live="polite" className="mt-1 space-y-2">
                  {coachNotes.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-md border-l-4 border-warning bg-warning-soft px-3 py-2 text-sm"
                    >
                      {m.coachNote}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="font-sans text-sm font-bold">Possible mistakes</h3>
              {alerts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing flagged so far.</p>
              ) : (
                <ul aria-live="polite" className="mt-1 space-y-2">
                  {[...alerts].reverse().map((a) => (
                    <li
                      key={a.id}
                      className="rounded-md border-l-4 border-destructive bg-danger-soft px-3 py-2 text-sm"
                    >
                      <p>{a.description}</p>
                      <p className="mt-1 font-bold">
                        Checker’s confidence: {Math.round(a.confidence * 100)}%
                      </p>
                      <p className="mt-1 break-words text-muted-foreground">
                        You said: “{a.quote}”
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1 text-sm text-muted-foreground">
                A separate checker, not the student, reads what you said after every{" "}
                {props.liveCheckEvery === 1 ? "message" : `${props.liveCheckEvery} messages`}. It
                can be wrong, so treat a flag as a prompt to double-check.
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Tips are about clarity only. The student cannot tell you whether something is correct;
              that is in the report.
            </p>
          </div>

          <NotesPanel
            sessionId={session.id}
            initialNotes={props.initialNotes}
            maxNotes={props.maxNotes}
            locked={finished}
          />

          <details className="rounded-lg border border-border bg-card p-4 text-sm">
            <summary className="cursor-pointer font-bold">Developer panel</summary>
            <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
              <dt>Turns used</dt>
              <dd>
                {session.turnCount} of {props.maxTurns}
              </dd>
              <dt>Tokens sent to the AI</dt>
              <dd>{session.inputTokens.toLocaleString("en-GB")}</dd>
              <dt>Tokens received</dt>
              <dd>{session.outputTokens.toLocaleString("en-GB")}</dd>
              <dt>Older messages summarised</dt>
              <dd>{session.summarisedCount}</dd>
              <dt>Whiteboard pictures sent</dt>
              <dd>
                {boardsUsed} of {props.maxWhiteboards}
              </dd>
              <dt>Live checks</dt>
              <dd>
                Every {props.liveCheckEvery === 1 ? "message" : `${props.liveCheckEvery} messages`}
              </dd>
            </dl>
          </details>
        </aside>
      </div>
    </div>
  );
}

import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ExamSection } from "@/components/study/exam-section";
import { PageError, PageMissing } from "@/components/study/page-states";
import { formatDate } from "@/components/study/session-list";
import { Button } from "@/components/ui/button";
import type { BeliefStatus } from "@/lib/ai/schemas";
import { reportQuery } from "@/lib/study/queries";

export const Route = createFileRoute("/_authenticated/reports/$sessionId")({
  head: () => ({
    meta: [
      { title: "Session report — Study AI" },
      {
        name: "description",
        content: "What was taught well, what was missed and what to clarify next.",
      },
      { property: "og:title", content: "Session report — Study AI" },
      {
        property: "og:description",
        content: "What was taught well, what was missed and what to clarify next.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(reportQuery(params.sessionId));
    if (!data) throw notFound();
    return null;
  },
  errorComponent: ({ reset }) => <PageError reset={reset} />,
  notFoundComponent: PageMissing,
  component: ReportPage,
});

const STATUS: Record<BeliefStatus, { label: string; className: string }> = {
  understood: { label: "Understood", className: "bg-success-soft text-success border-success" },
  partial: { label: "Partly understood", className: "bg-warning-soft text-warning border-warning" },
  misconception: {
    label: "Possible misconception",
    className: "bg-danger-soft text-destructive border-destructive",
  },
  unknown: { label: "Not explained", className: "bg-muted text-muted-foreground border-input" },
};

const percent = (n: number) => `${Math.round(n * 100)}%`;

function Quote({ text }: { text: string }) {
  if (!text)
    return (
      <p className="mt-2 text-sm text-warning">
        The evaluator did not provide an exact transcript quote for this point. Check it against the
        conversation before relying on it.
      </p>
    );
  return (
    <blockquote className="mt-2 border-l-4 border-border pl-3 text-sm text-muted-foreground">
      From the session: “{text}”
    </blockquote>
  );
}

function SourceQuote({ text }: { text: string }) {
  if (!text) return null;
  return (
    <blockquote className="mt-2 border-l-4 border-primary pl-3 text-sm text-muted-foreground">
      From your notes: “{text}”
    </blockquote>
  );
}

const confusionWord = (value: number) =>
  value < 0.25
    ? "following well"
    : value < 0.5
      ? "a little unsure"
      : value < 0.75
        ? "confused"
        : "very confused";

/** A small line chart of the student's confusion after each reply, with the same facts in words. */
function ConfusionTrend({ values }: { values: number[] }) {
  const first = values[0];
  const last = values.at(-1);
  if (first === undefined || last === undefined || values.length < 2) {
    return (
      <p className="text-muted-foreground">
        There were too few replies to show how the student’s confusion changed.
      </p>
    );
  }
  const peak = Math.max(...values);
  const width = 600;
  const height = 140;
  const points = values
    .map(
      (v, i) =>
        `${(10 + (i / (values.length - 1)) * (width - 20)).toFixed(1)},${(10 + (1 - v) * (height - 20)).toFixed(1)}`,
    )
    .join(" ");
  const summary = `The student started ${confusionWord(first)} (${percent(first)}) and ended ${confusionWord(last)} (${percent(last)}). The most confused point was ${percent(peak)}, after reply ${values.indexOf(peak) + 1} of ${values.length}.`;
  return (
    <div className="space-y-2">
      <p>{summary}</p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Line chart of the student's confusion after each reply. ${summary}`}
        className="w-full rounded-md border border-border bg-card"
      >
        <line
          x1="10"
          x2={width - 10}
          y1={height / 2}
          y2={height / 2}
          className="stroke-border"
          strokeDasharray="4 4"
        />
        <polyline
          points={points}
          fill="none"
          className="stroke-primary"
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <p className="text-sm text-muted-foreground">
        Higher means more confused. Left is the start of the session. The student reports its own
        confusion after each of your messages.
      </p>
    </div>
  );
}

function StyleBar({ label, share }: { label: string; share: number }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
      <dt>{label}</dt>
      <dd className="font-bold">{percent(share)}</dd>
      <div
        aria-hidden="true"
        className="col-span-2 mt-1 h-3 overflow-hidden rounded-full border border-input bg-muted"
      >
        <div className="h-full bg-primary" style={{ width: percent(share) }} />
      </div>
    </div>
  );
}

function ReportPage() {
  const { sessionId } = Route.useParams();
  const { data } = useSuspenseQuery(reportQuery(sessionId));
  if (!data) return <PageMissing />;
  const { session, report, exam, confusion, noteNames } = data;

  if (!report) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-semibold">{session.topic}</h1>
        <p>This session does not have a report yet. Finish the session to get one.</p>
        <Button asChild>
          <Link to="/sessions/$sessionId" params={{ sessionId }}>
            Back to the session
          </Link>
        </Button>
      </div>
    );
  }
  const r = report.content;
  const style = r.teachingStyle;
  const styleTotal = style
    ? style.explanationShare + style.exampleShare + style.questionShare || 1
    : 1;

  return (
    <article className="mx-auto max-w-3xl space-y-10">
      <header className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Report · {session.subject} · {session.yearGroup} · {formatDate(report.createdAt)}
        </p>
        <h1 className="text-3xl font-semibold break-words">{session.topic}</h1>
        <p className="text-lg">{r.summary}</p>
        {noteNames.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Checked against your notes: {noteNames.join(", ")}.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          The evaluator's confidence in this report: {percent(r.overallConfidence)}. This is an AI's
          reading of the session, so treat it as a second opinion and check anything that matters.
        </p>
      </header>

      <section aria-labelledby="r-concepts" className="space-y-4">
        <h2 id="r-concepts" className="text-2xl font-semibold">
          Concepts covered
        </h2>
        {r.concepts.length === 0 ? (
          <p className="text-muted-foreground">No concepts were picked out from this session.</p>
        ) : (
          <ul className="space-y-3">
            {r.concepts.map((c) => (
              <li key={c.label} className="rounded-lg border border-border bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold break-words">{c.label}</h3>
                  <span
                    className={`rounded-sm border px-2 py-0.5 text-sm font-bold ${STATUS[c.status].className}`}
                  >
                    {STATUS[c.status].label}
                  </span>
                </div>
                <p className="mt-2">
                  <span className="text-muted-foreground">What the student took from it: </span>
                  {c.studentBelief}
                </p>
                <Quote text={c.evidence} />
                <SourceQuote text={c.sourceQuote} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="r-gaps" className="space-y-4">
        <h2 id="r-gaps" className="text-2xl font-semibold">
          Gaps
        </h2>
        <div>
          <h3 className="text-lg font-semibold">
            Questions the student asked that were not answered
          </h3>
          {r.gaps.unansweredQuestions.length === 0 ? (
            <p className="mt-1 text-muted-foreground">None found.</p>
          ) : (
            <ul className="mt-2 list-disc space-y-2 pl-6">
              {r.gaps.unansweredQuestions.map((q) => (
                <li key={q.question}>
                  {q.question}
                  {q.quote !== q.question && <Quote text={q.quote} />}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="text-lg font-semibold">Important groundwork that was skipped</h3>
          {r.gaps.skippedPrerequisites.length === 0 ? (
            <p className="mt-1 text-muted-foreground">None found.</p>
          ) : (
            <ul className="mt-2 list-disc space-y-2 pl-6">
              {r.gaps.skippedPrerequisites.map((p) => (
                <li key={p.prerequisite}>
                  <strong>{p.prerequisite}</strong>
                  {p.why && <> — {p.why}</>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="r-misc" className="space-y-4">
        <h2 id="r-misc" className="text-2xl font-semibold">
          Possible misconceptions
        </h2>
        {r.misconceptions.length === 0 ? (
          <p className="text-muted-foreground">None found.</p>
        ) : (
          <ul className="space-y-3">
            {r.misconceptions.map((m) => (
              <li key={m.description} className="rounded-lg border border-border bg-card p-4">
                <p>{m.description}</p>
                <p className="mt-2 text-sm font-bold">
                  Evaluator's confidence: {percent(m.confidence)}
                </p>
                <Quote text={m.quote} />
                <SourceQuote text={m.sourceQuote} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="r-style" className="space-y-4">
        <h2 id="r-style" className="text-2xl font-semibold">
          Your teaching style
        </h2>
        {style ? (
          <>
            <dl className="space-y-3">
              <StyleBar
                label="Explaining and defining"
                share={style.explanationShare / styleTotal}
              />
              <StyleBar label="Examples and comparisons" share={style.exampleShare / styleTotal} />
              <StyleBar
                label="Asking the student questions"
                share={style.questionShare / styleTotal}
              />
            </dl>
            <p>
              You checked the student’s understanding{" "}
              <strong>
                {style.checksForUnderstanding}{" "}
                {style.checksForUnderstanding === 1 ? "time" : "times"}
              </strong>
              , for example by asking it to explain an idea back or try an example.
            </p>
            {style.comment && <p>{style.comment}</p>}
            <p className="text-sm text-muted-foreground">
              This describes how you used your turns. It is the evaluator’s estimate, not a mark,
              and there is no single right balance.
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">
            This report was written before teaching style was added.
          </p>
        )}
        <h3 className="text-lg font-semibold">How the student’s confusion changed</h3>
        <ConfusionTrend values={confusion} />
      </section>

      <section aria-labelledby="r-next" className="space-y-3">
        <h2 id="r-next" className="text-2xl font-semibold">
          What to teach or clarify next
        </h2>
        <ol className="list-decimal space-y-2 pl-6">
          {r.suggestions.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>

      <ExamSection sessionId={sessionId} exam={exam} />

      <section
        aria-labelledby="r-how"
        className="space-y-3 rounded-lg border border-border bg-muted p-5"
      >
        <h2 id="r-how" className="text-xl font-semibold">
          How this was worked out
        </h2>
        <p>
          When you finished the session, a separate AI evaluator read the whole conversation once.
          The AI student never marks your teaching; only the evaluator judges whether something is
          correct, against the usual UK curriculum for the subject and year group you chose.
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Understood:</strong> explained clearly, and the student could use it or say it
            back.
          </li>
          <li>
            <strong>Partly understood:</strong> explained in part, or the student stayed unsure.
          </li>
          <li>
            <strong>Possible misconception:</strong> the student was left believing something that
            is probably wrong.
          </li>
          <li>
            <strong>Not explained:</strong> mentioned but never actually explained.
          </li>
        </ul>
        <p>
          Gaps come from the student's questions that got no answer and from ideas the topic depends
          on that did not come up. Suggestions are built from those gaps and possible
          misconceptions. Each confidence figure is the evaluator's own estimate, and each quote is
          the part of the session it relied on. The evaluator can be wrong, especially on short
          sessions.
        </p>
        <p>
          If you uploaded notes, the evaluator used them as the reference for what you meant to
          teach, and shows the words from your notes that it relied on. Where the whiteboard was
          shown, the evaluator only has the student’s description of it. The teaching-style figures
          are the evaluator’s estimate of how your turns were spent, and the confusion chart comes
          from the student’s own rating after each message. In the AI exam, the student answers only
          from what it was taught, and an examiner (not the student) writes and marks the questions.
        </p>
      </section>

      <Button asChild variant="secondary">
        <Link to="/home">Back to your sessions</Link>
      </Button>
    </article>
  );
}

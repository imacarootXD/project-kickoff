import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageError, PageMissing } from "@/components/study/page-states";
import { formatDate } from "@/components/study/session-list";
import type { BeliefStatus } from "@/lib/ai/schemas";
import { topicProgressQuery, topicsQuery } from "@/lib/study/queries";

const clip = (value: unknown, max: number) =>
  typeof value === "string" && value ? value.slice(0, max) : undefined;

export const Route = createFileRoute("/_authenticated/progress")({
  validateSearch: (s: Record<string, unknown>): { subject?: string; topic?: string } => {
    const subject = clip(s["subject"], 80);
    const topic = clip(s["topic"], 140);
    return subject && topic ? { subject, topic } : {};
  },
  loaderDeps: ({ search }) => ({ subject: search.subject, topic: search.topic }),
  head: () => ({
    meta: [
      { title: "Your progress — Study AI" },
      { name: "description", content: "See how each topic you have taught has gone over time." },
      { property: "og:title", content: "Your progress — Study AI" },
      {
        property: "og:description",
        content: "See how each topic you have taught has gone over time.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(topicsQuery),
      deps.subject && deps.topic
        ? context.queryClient.ensureQueryData(topicProgressQuery(deps.subject, deps.topic))
        : null,
    ]).then(() => null),
  errorComponent: ({ reset }) => <PageError reset={reset} />,
  notFoundComponent: PageMissing,
  component: ProgressPage,
});

const STATUS: Record<
  BeliefStatus,
  { label: string; short: string; className: string; bar: string }
> = {
  understood: {
    label: "Understood",
    short: "Understood",
    className: "bg-success-soft text-success border-success",
    bar: "bg-success",
  },
  partial: {
    label: "Partly understood",
    short: "Partly",
    className: "bg-warning-soft text-warning border-warning",
    bar: "bg-warning",
  },
  misconception: {
    label: "Possible misconception",
    short: "Misconception",
    className: "bg-danger-soft text-destructive border-destructive",
    bar: "bg-destructive",
  },
  unknown: {
    label: "Not explained",
    short: "Not explained",
    className: "bg-muted text-muted-foreground border-input",
    bar: "bg-muted-foreground",
  },
};
const ORDER: BeliefStatus[] = ["understood", "partial", "misconception", "unknown"];

function ProgressPage() {
  const { subject, topic } = Route.useSearch();
  const { data: topics } = useSuspenseQuery(topicsQuery);
  const selected = topics.find((t) => t.subjectKey === subject && t.topicKey === topic);

  return (
    <div className="space-y-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">Your progress</h1>
        <p className="text-muted-foreground">
          Choose a topic to see how your sessions on it have gone. Everything here comes from your
          reports and exams, so it only counts finished sessions.
        </p>
      </header>

      <section aria-labelledby="topics-heading" className="space-y-4">
        <h2 id="topics-heading" className="text-xl font-semibold">
          Topics you have taught
        </h2>
        {topics.length === 0 ? (
          <p className="text-muted-foreground">
            Nothing yet.{" "}
            <Link to="/home" className="font-bold underline underline-offset-4">
              Start a session
            </Link>{" "}
            and finish it to see your progress here.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {topics.map((t) => {
              const current = t === selected;
              return (
                <li key={`${t.subjectKey}|${t.topicKey}`}>
                  <Link
                    to="/progress"
                    search={{ subject: t.subjectKey, topic: t.topicKey }}
                    aria-current={current ? "true" : undefined}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 hover:bg-accent aria-[current=true]:bg-accent"
                  >
                    <span className="min-w-0">
                      <span className="block font-bold break-words">{t.topic}</span>
                      <span className="block text-sm text-muted-foreground">
                        {t.subject} · {t.finishedCount} finished of {t.sessionCount}{" "}
                        {t.sessionCount === 1 ? "session" : "sessions"}
                        {t.lastSessionAt && ` · last on ${formatDate(t.lastSessionAt)}`}
                      </span>
                    </span>
                    <span className="text-sm font-bold underline underline-offset-4">
                      {current ? "Showing" : "View"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {selected && (
        <TopicDetail
          subjectKey={selected.subjectKey}
          topicKey={selected.topicKey}
          title={selected.topic}
        />
      )}
    </div>
  );
}

function TopicDetail(props: { subjectKey: string; topicKey: string; title: string }) {
  const { data } = useSuspenseQuery(topicProgressQuery(props.subjectKey, props.topicKey));

  if (data.sessions.length === 0) {
    return (
      <section aria-labelledby="detail-heading" className="space-y-3">
        <h2 id="detail-heading" className="text-2xl font-semibold break-words">
          {props.title}
        </h2>
        <p className="text-muted-foreground">
          No session on this topic has been finished yet, so there is no report to draw on.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="detail-heading" className="space-y-8">
      <h2 id="detail-heading" className="text-2xl font-semibold break-words">
        {props.title}
      </h2>

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">Sessions over time</h3>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Key">
          {ORDER.map((k) => (
            <li key={k} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-3 rounded-sm ${STATUS[k].bar}`} />
              {STATUS[k].label}
            </li>
          ))}
        </ul>
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[36rem] text-left">
            <thead className="border-b border-border text-sm">
              <tr>
                <th scope="col" className="p-3">
                  Session
                </th>
                <th scope="col" className="p-3">
                  Concepts after the session
                </th>
                <th scope="col" className="p-3">
                  Exam score
                </th>
                <th scope="col" className="p-3">
                  <span className="sr-only">Report</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.sessions.map((s, i) => {
                const total = ORDER.reduce((sum, k) => sum + s.counts[k], 0);
                return (
                  <tr key={s.id}>
                    <th scope="row" className="p-3 font-normal whitespace-nowrap">
                      {i + 1}. {formatDate(s.createdAt)}
                    </th>
                    <td className="p-3">
                      <div
                        aria-hidden="true"
                        className="flex h-3 w-full overflow-hidden rounded-full border border-input bg-muted"
                      >
                        {total > 0 &&
                          ORDER.map((k) => (
                            <div
                              key={k}
                              className={STATUS[k].bar}
                              style={{ width: `${(s.counts[k] / total) * 100}%` }}
                            />
                          ))}
                      </div>
                      <p className="mt-1 text-sm">
                        {total === 0
                          ? "No concepts picked out"
                          : ORDER.filter((k) => s.counts[k] > 0)
                              .map((k) => `${s.counts[k]} ${STATUS[k].label.toLowerCase()}`)
                              .join(", ")}
                      </p>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {s.examScore === null ? "No exam" : `${Math.round(s.examScore * 100)}%`}
                    </td>
                    <td className="p-3">
                      <Link
                        to="/reports/$sessionId"
                        params={{ sessionId: s.id }}
                        className="font-bold underline underline-offset-4"
                      >
                        Report<span className="sr-only"> for session {i + 1}</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">How each concept has moved</h3>
        {data.concepts.length === 0 ? (
          <p className="text-muted-foreground">No concepts have been picked out yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border">
                <tr>
                  <th scope="col" className="p-3">
                    Concept
                  </th>
                  {data.sessions.map((s, i) => (
                    <th key={s.id} scope="col" className="p-3 whitespace-nowrap">
                      Session {i + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.concepts.map((c) => (
                  <tr key={c.label}>
                    <th scope="row" className="min-w-40 p-3 font-bold break-words">
                      {c.label}
                    </th>
                    {c.statuses.map((status, i) => (
                      <td key={data.sessions[i]?.id ?? i} className="p-3">
                        {status ? (
                          <span
                            className={`inline-block rounded-sm border px-2 py-0.5 font-bold whitespace-nowrap ${STATUS[status].className}`}
                          >
                            {STATUS[status].short}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Not covered</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          Statuses are the evaluator’s reading of each session and can be wrong. Up to the 30 most
          recent finished sessions on a topic are shown.
        </p>
      </div>
    </section>
  );
}

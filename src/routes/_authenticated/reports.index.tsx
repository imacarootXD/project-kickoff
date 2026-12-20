import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageError, PageMissing } from "@/components/study/page-states";
import { SessionList } from "@/components/study/session-list";
import { sessionsQuery } from "@/lib/study/queries";

export const Route = createFileRoute("/_authenticated/reports/")({
  head: () => ({
    meta: [
      { title: "Your reports — Study AI" },
      { name: "description", content: "Reports from your finished teaching sessions." },
      { property: "og:title", content: "Your reports — Study AI" },
      { property: "og:description", content: "Reports from your finished teaching sessions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(sessionsQuery).then(() => null),
  errorComponent: ({ reset }) => <PageError reset={reset} />,
  notFoundComponent: PageMissing,
  component: Reports,
});

function Reports() {
  const { data: sessions } = useSuspenseQuery(sessionsQuery);
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold">Your reports</h1>
      <p className="text-muted-foreground">
        A report is written when you finish a session. Deleting one removes the session, its messages and what
        the AI student learnt from it.
      </p>
      <SessionList
        sessions={sessions.filter((s) => s.status === "finished")}
        emptyText="No reports yet. Finish a session to get your first one."
      />
    </div>
  );
}

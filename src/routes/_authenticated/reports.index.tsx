import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageError, PageMissing } from "@/components/study/page-states";
import { Button } from "@/components/ui/button";
import { SessionList } from "@/components/study/session-list";
import { sessionsQuery } from "@/lib/study/queries";

export const Route = createFileRoute("/_authenticated/reports/")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({ ...(typeof s["page"] === "number" ? { page: Math.max(1, Math.min(100000, Math.floor(s["page"]))) } : {}) }),
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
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
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(sessionsQuery(deps.page, true)).then(() => null),
  errorComponent: ({ reset }) => <PageError reset={reset} />,
  notFoundComponent: PageMissing,
  component: Reports,
});

function Reports() {
  const { page: requestedPage } = Route.useSearch();
  const page = requestedPage ?? 1;
  const { data: sessions } = useSuspenseQuery(sessionsQuery(page, true));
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
        <nav aria-label="Session pages" className="mt-4 flex gap-3">
          {page > 1 && <Button asChild variant="outline"><Link to="/reports" search={{ page: page - 1 }}>Previous page</Link></Button>}
          {sessions.length === 20 && <Button asChild variant="outline"><Link to="/reports" search={{ page: page + 1 }}>Next page</Link></Button>}
        </nav>
    </div>
  );
}

import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageError, PageMissing } from "@/components/study/page-states";
import { SessionList } from "@/components/study/session-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { YEAR_GROUPS, type PersonalityKey, type PriorKnowledgeKey } from "@/lib/study/config";
import { PERSONALITIES, PRIOR_KNOWLEDGE } from "@/lib/study/personas";
import { profileQuery, sessionsQuery } from "@/lib/study/queries";
import { createSessionFn, updateProfileFn } from "@/lib/study/sessions.functions";

export const Route = createFileRoute("/_authenticated/home")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({
    ...(typeof s["page"] === "number"
      ? { page: Math.max(1, Math.min(100000, Math.floor(s["page"]))) }
      : {}),
  }),
  loaderDeps: ({ search }) => ({ page: search.page ?? 1 }),
  head: () => ({
    meta: [
      { title: "Your sessions — Study AI" },
      {
        name: "description",
        content: "Start a new teaching session or carry on with an earlier one.",
      },
      { property: "og:title", content: "Your sessions — Study AI" },
      {
        property: "og:description",
        content: "Start a new teaching session or carry on with an earlier one.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(sessionsQuery(deps.page, false)),
      context.queryClient.ensureQueryData(profileQuery),
    ]).then(() => null),
  errorComponent: ({ reset }) => <PageError reset={reset} />,
  notFoundComponent: PageMissing,
  component: Home,
});

function NameForm() {
  const queryClient = useQueryClient();
  const save = useServerFn(updateProfileFn);
  const [name, setName] = useState("");
  const saving = useMutation({
    mutationFn: (displayName: string) => save({ data: { displayName } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["profile"] }),
    onError: () => toast.error("Your name could not be saved. Please try again."),
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) saving.mutate(name.trim());
      }}
      className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-accent p-4"
    >
      <div className="min-w-0 flex-1 basis-56 space-y-1.5">
        <Label htmlFor="display-name">What should we call you?</Label>
        <Input
          id="display-name"
          required
          maxLength={80}
          autoComplete="nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-11 border-input bg-card"
        />
      </div>
      <Button type="submit" disabled={saving.isPending} className="h-11">
        Save name
      </Button>
    </form>
  );
}

function Home() {
  const navigate = useNavigate();
  const { page: requestedPage } = Route.useSearch();
  const page = requestedPage ?? 1;
  const { data: sessions } = useSuspenseQuery(sessionsQuery(page, false));
  const { data: profile } = useSuspenseQuery(profileQuery);
  const create = useServerFn(createSessionFn);
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState("");
  const [yearGroup, setYearGroup] = useState<(typeof YEAR_GROUPS)[number]>("Year 10");
  const [personality, setPersonality] = useState<PersonalityKey>("curious");
  const [priorKnowledge, setPriorKnowledge] = useState<PriorKnowledgeKey>("little");

  const starting = useMutation({
    mutationFn: () => create({ data: { topic, subject, yearGroup, personality, priorKnowledge } }),
    onSuccess: (session) =>
      navigate({ to: "/sessions/$sessionId", params: { sessionId: session.id } }),
    onError: () => toast.error("The session could not be started. Please try again."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    starting.mutate();
  };

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <h1 className="text-3xl font-semibold">
          {profile.displayName ? `Hello, ${profile.displayName}` : "Hello"}
        </h1>
        {!profile.displayName && <NameForm />}
      </div>

      <section
        aria-labelledby="new-session"
        className="rounded-lg border border-border bg-card p-5"
      >
        <h2 id="new-session" className="text-xl font-semibold">
          Start a new session
        </h2>
        <p className="mt-1 text-muted-foreground">
          Choose what you will teach and what kind of student you want to practise with.
        </p>
        <form
          onSubmit={submit}
          className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-start"
        >
          <div className="space-y-1.5">
            <Label htmlFor="topic">Topic</Label>
            <Input
              id="topic"
              required
              minLength={2}
              maxLength={120}
              placeholder="e.g. Osmosis"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="h-11 border-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="subject">Subject</Label>
            <Input
              id="subject"
              required
              minLength={2}
              maxLength={60}
              placeholder="e.g. Biology"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="h-11 border-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="year-group">Year group</Label>
            <Select
              value={yearGroup}
              onValueChange={(v) => setYearGroup(v as (typeof YEAR_GROUPS)[number])}
            >
              <SelectTrigger id="year-group" className="h-11 w-full border-input">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {YEAR_GROUPS.map((y) => (
                  <SelectItem key={y} value={y}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="personality">Student’s personality</Label>
            <Select value={personality} onValueChange={(v) => setPersonality(v as PersonalityKey)}>
              <SelectTrigger
                id="personality"
                aria-describedby="personality-hint"
                className="h-11 w-full border-input"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PERSONALITIES).map(([key, p]) => (
                  <SelectItem key={key} value={key}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p id="personality-hint" className="text-sm text-muted-foreground">
              {PERSONALITIES[personality].hint}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="prior-knowledge">What the student already knows</Label>
            <Select
              value={priorKnowledge}
              onValueChange={(v) => setPriorKnowledge(v as PriorKnowledgeKey)}
            >
              <SelectTrigger
                id="prior-knowledge"
                aria-describedby="prior-hint"
                className="h-11 w-full border-input"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PRIOR_KNOWLEDGE).map(([key, p]) => (
                  <SelectItem key={key} value={key}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p id="prior-hint" className="text-sm text-muted-foreground">
              {PRIOR_KNOWLEDGE[priorKnowledge].hint}
            </p>
          </div>
          <Button
            type="submit"
            disabled={starting.isPending}
            className="h-11 self-end lg:mt-[1.625rem] lg:self-start"
          >
            {starting.isPending ? "Starting…" : "Start teaching"}
          </Button>
        </form>
      </section>

      <section aria-labelledby="past-sessions" className="space-y-4">
        <h2 id="past-sessions" className="text-xl font-semibold">
          Your sessions
        </h2>
        <SessionList
          sessions={sessions}
          emptyText={
            page === 1 ? "No sessions yet. Start your first one above." : "No more sessions."
          }
        />
        <nav aria-label="Session pages" className="mt-4 flex gap-3">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link to="/home" search={{ page: page - 1 }}>
                Previous page
              </Link>
            </Button>
          )}
          {sessions.length === 20 && (
            <Button asChild variant="outline">
              <Link to="/home" search={{ page: page + 1 }}>
                Next page
              </Link>
            </Button>
          )}
        </nav>
      </section>
    </div>
  );
}

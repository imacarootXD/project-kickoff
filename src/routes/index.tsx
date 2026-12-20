import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useSessionUser } from "@/hooks/use-session-user";

const description =
  "Study AI flips the usual AI tutor: you teach, and an AI student asks the questions. Rehearse a lesson or revise a topic, then see what came across.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Study AI — learn by teaching an AI student" },
      { name: "description", content: description },
      { property: "og:title", content: "Study AI — learn by teaching an AI student" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const steps = [
  { title: "Pick a topic", text: "Choose the subject, topic and year group you want to explain." },
  {
    title: "Teach the student",
    text: "The AI student knows only what you tell it. It asks questions and says when it is lost.",
  },
  {
    title: "Read your report",
    text: "A separate evaluator shows what landed, what was missed and what to clarify next.",
  },
];

function Index() {
  const { user, ready } = useSessionUser();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5">
        <span className="font-display text-xl font-semibold">Study AI</span>
        {ready &&
          (user ? (
            <Button asChild variant="secondary">
              <Link to="/home">Your sessions</Link>
            </Button>
          ) : (
            <Button asChild variant="secondary">
              <Link to="/auth">Sign in</Link>
            </Button>
          ))}
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20">
        <section className="grid gap-10 py-10 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:py-16">
          <div>
            <p className="mb-4 inline-block rounded-sm bg-accent px-2 py-1 text-sm font-bold text-accent-foreground">
              For secondary school teachers and students
            </p>
            <h1 className="text-4xl leading-tight font-semibold text-balance md:text-5xl">
              The best way to learn it is to teach it.
            </h1>
            <p className="mt-5 max-w-prose text-lg text-muted-foreground">
              Explain a topic to an AI student who starts out knowing almost nothing. It asks the questions a
              real class might ask, so you can see where an explanation gets stuck before the lesson or the
              exam.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/home">Start teaching</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              This adds to feedback from real pupils. It does not replace it.
            </p>
          </div>
          <div aria-hidden="true" className="space-y-3 rounded-lg border border-border bg-card p-5 shadow-sm">
            <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-primary px-4 py-2 text-primary-foreground">
              Osmosis is when water moves across a membrane.
            </p>
            <p className="w-fit max-w-[85%] rounded-lg bg-student px-4 py-2">
              What's a membrane? And why does the water want to move?
            </p>
            <p className="rounded-md border-l-4 border-warning bg-warning-soft px-3 py-2 text-sm">
              <strong>Coach tip:</strong> you used “membrane” without saying what it is.
            </p>
          </div>
        </section>
        <section aria-labelledby="how" className="border-t border-border pt-10">
          <h2 id="how" className="text-2xl font-semibold">
            How it works
          </h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-3">
            {steps.map((step, i) => (
              <li key={step.title} className="rounded-lg border border-border bg-card p-5">
                <p className="font-display text-3xl font-semibold text-primary">{i + 1}</p>
                <h3 className="mt-2 text-lg font-semibold">{step.title}</h3>
                <p className="mt-1 text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { runExamFn } from "@/lib/study/sessions.functions";
import type { StoredExam } from "@/lib/study/types";

const MARKS: Record<string, { label: string; className: string }> = {
  "1": { label: "Correct", className: "bg-success-soft text-success border-success" },
  "0.5": { label: "Partly correct", className: "bg-warning-soft text-warning border-warning" },
  "0": { label: "Not correct", className: "bg-danger-soft text-destructive border-destructive" },
};

/** The AI exam: the student answers from what it was taught; the examiner sets and marks it. */
export function ExamSection({ sessionId, exam }: { sessionId: string; exam: StoredExam | null }) {
  const queryClient = useQueryClient();
  const run = useServerFn(runExamFn);
  const [error, setError] = useState<string | null>(null);
  const sitting = useMutation({
    mutationFn: () => run({ data: { sessionId } }),
    onSuccess: async (result) => {
      if (!result.ok) return setError(result.error);
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: () => setError("The exam could not be run. Nothing was lost. Please try again."),
  });

  return (
    <section aria-labelledby="r-exam" className="space-y-4">
      <h2 id="r-exam" className="text-2xl font-semibold">
        AI exam
      </h2>
      {!exam ? (
        <>
          <p>
            See what really stuck. The student sits a short quiz and answers using only what it
            learnt by the end of this session. An examiner writes the questions and marks the
            answers; the student never sees the mark scheme. Each session can have one exam.
          </p>
          <Button onClick={() => sitting.mutate()} disabled={sitting.isPending} className="h-11">
            {sitting.isPending ? "The student is sitting the exam…" : "Set the student an exam"}
          </Button>
          {sitting.isPending && (
            <p
              role="status"
              className="rounded-md border-l-4 border-success bg-success-soft px-3 py-2"
            >
              Writing the questions, collecting the answers and marking them. This usually takes
              under a minute.
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-md border-l-4 border-destructive bg-danger-soft px-3 py-2"
            >
              {error}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="text-lg">
            The student scored{" "}
            <strong>
              {exam.content.questions.reduce((sum, q) => sum + q.mark, 0)} out of{" "}
              {exam.content.questions.length}
            </strong>
            .
          </p>
          <p className="text-sm text-muted-foreground">
            The marks show how well the teaching came across, not how able the student is. The
            examiner is an AI and can be wrong.
          </p>
          <ol className="space-y-3">
            {exam.content.questions.map((q, i) => {
              const mark = MARKS[String(q.mark)];
              return (
                <li key={q.question} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <h3 className="min-w-0 flex-1 basis-56 text-lg font-semibold break-words">
                      {i + 1}. {q.question}
                    </h3>
                    {mark && (
                      <span
                        className={`rounded-sm border px-2 py-0.5 text-sm font-bold ${mark.className}`}
                      >
                        {mark.label}
                      </span>
                    )}
                  </div>
                  <p className="mt-2">
                    <span className="text-muted-foreground">The student answered: </span>
                    {q.answer}
                  </p>
                  {q.feedback && (
                    <p className="mt-2">
                      <span className="text-muted-foreground">Examiner: </span>
                      {q.feedback}
                    </p>
                  )}
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer font-bold">
                      What the examiner was looking for
                    </summary>
                    <p className="mt-1">{q.markScheme}</p>
                  </details>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}

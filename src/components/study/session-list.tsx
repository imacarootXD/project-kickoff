import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteSessionFn } from "@/lib/study/sessions.functions";
import type { StudySession } from "@/lib/study/types";

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function SessionList({ sessions, emptyText }: { sessions: StudySession[]; emptyText: string }) {
  const queryClient = useQueryClient();
  const remove = useServerFn(deleteSessionFn);
  const deletion = useMutation({
    mutationFn: (sessionId: string) => remove({ data: { sessionId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sessions"] });
      toast.success("Session deleted");
    },
    onError: () => toast.error("The session could not be deleted. Please try again."),
  });

  if (sessions.length === 0) return <p className="text-muted-foreground">{emptyText}</p>;

  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-card">
      {sessions.map((s) => {
        const finished = s.status === "finished";
        return (
          <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-bold break-words">{s.topic}</p>
              <p className="text-sm text-muted-foreground">
                {s.subject} · {s.yearGroup} · {formatDate(s.createdAt)} ·{" "}
                {finished ? "Finished" : `In progress, ${s.turnCount} ${s.turnCount === 1 ? "turn" : "turns"}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {finished ? (
                <Button asChild variant="secondary">
                  <Link to="/reports/$sessionId" params={{ sessionId: s.id }}>
                    View report<span className="sr-only">: {s.topic}</span>
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="secondary">
                  <Link to="/sessions/$sessionId" params={{ sessionId: s.id }}>
                    Continue<span className="sr-only">: {s.topic}</span>
                  </Link>
                </Button>
              )}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" className="border-input text-destructive">
                    Delete<span className="sr-only">: {s.topic}</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete “{s.topic}”?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This removes the session, its messages, its report and everything the AI student learnt
                      from it. It cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={() => deletion.mutate(s.id)}
                    >
                      Delete session
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

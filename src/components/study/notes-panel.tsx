import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { extractText } from "@/lib/study/extract-text";
import { addNoteFn, deleteNoteFn } from "@/lib/study/sessions.functions";

export interface NoteSummary {
  id: string;
  name: string;
  charCount: number;
}

/** Upload PDF, DOCX or TXT notes. The evaluator and live checker use them as the reference. */
export function NotesPanel(props: {
  sessionId: string;
  initialNotes: NoteSummary[];
  maxNotes: number;
  locked: boolean;
}) {
  const [notes, setNotes] = useState(props.initialNotes);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const add = useServerFn(addNoteFn);
  const remove = useServerFn(deleteNoteFn);

  const adding = useMutation({
    mutationFn: async (file: File) => {
      const content = await extractText(file);
      return add({ data: { sessionId: props.sessionId, name: file.name.slice(0, 120), content } });
    },
    onSuccess: (result) => {
      if (!result.ok) return setMessage({ text: result.error, bad: true });
      setNotes((n) => [...n, result.note]);
      setMessage({
        text: result.shortened
          ? `Added ${result.note.name}. It was long, so only the first part was kept.`
          : `Added ${result.note.name}.`,
        bad: false,
      });
    },
    onError: (e) =>
      setMessage({
        text:
          e instanceof Error && e.message
            ? e.message
            : "That file could not be added. Please try again.",
        bad: true,
      }),
    onSettled: () => {
      if (input.current) input.current.value = "";
    },
  });

  const removing = useMutation({
    mutationFn: (noteId: string) => remove({ data: { noteId } }).then(() => noteId),
    onSuccess: (noteId) => {
      setNotes((n) => n.filter((x) => x.id !== noteId));
      setMessage({ text: "Document removed.", bad: false });
    },
    onError: () =>
      setMessage({ text: "The document could not be removed. Please try again.", bad: true }),
  });

  const full = notes.length >= props.maxNotes;

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <h2 id="notes-heading" className="text-xl font-semibold">
        Your notes
      </h2>
      <p className="text-sm text-muted-foreground">
        Add your lesson notes or a specification you are allowed to use. The report is checked
        against them. The student never sees them.
      </p>
      {notes.length > 0 && (
        <ul aria-labelledby="notes-heading" className="space-y-2">
          {notes.map((n) => (
            <li
              key={n.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm"
            >
              <span className="min-w-0 break-words">
                {n.name}{" "}
                <span className="text-muted-foreground">
                  ({n.charCount.toLocaleString("en-GB")} characters)
                </span>
              </span>
              {!props.locked && (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-input"
                  disabled={removing.isPending}
                  onClick={() => removing.mutate(n.id)}
                >
                  Remove<span className="sr-only">: {n.name}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!props.locked && (
        <div className="space-y-1.5">
          <label htmlFor="notes-file" className="text-sm font-bold">
            Add a document (PDF, Word .docx or .txt)
          </label>
          <input
            id="notes-file"
            ref={input}
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            disabled={full || adding.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) adding.mutate(file);
            }}
            className="block w-full rounded-md border border-input bg-background text-sm file:mr-3 file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-bold disabled:opacity-60"
          />
          {full && (
            <p className="text-sm text-muted-foreground">
              You have added the most documents a session can have ({props.maxNotes}).
            </p>
          )}
        </div>
      )}
      <p role="status" className={message?.bad ? "text-sm text-destructive" : "text-sm"}>
        {adding.isPending ? "Reading the document…" : (message?.text ?? "")}
      </p>
      <p className="text-sm text-muted-foreground">
        Only the words in the document are kept, not the file. They are sent to the AI service when
        the report is written and when your teaching is checked. Do not upload anything with
        personal details in it.
      </p>
    </div>
  );
}

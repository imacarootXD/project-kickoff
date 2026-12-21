import type { StudyMessage } from "@/lib/study/types";

/**
 * A message as text for an AI prompt, including a note when the whiteboard was shown.
 * The drawing itself is never stored: only the student's short description of it.
 */
export function messageText(
  m: StudyMessage,
  viewer: "student" | "reader",
  imageAttached = false,
): string {
  if (m.role !== "teacher" || m.whiteboardNote === null) return m.content;
  if (viewer === "reader") {
    return `${m.content}\n[The teacher showed the whiteboard. The student's description of what was on it: ${m.whiteboardNote || "none recorded"}]`;
  }
  if (imageAttached)
    return `${m.content}\n[The teacher is showing you the whiteboard. It is the attached picture.]`;
  return m.whiteboardNote
    ? `${m.content}\n[The teacher also showed you the whiteboard. What you saw on it: ${m.whiteboardNote}]`
    : `${m.content}\n[The teacher tried to show you the whiteboard, but you could not see it.]`;
}

export function transcriptLines(messages: StudyMessage[], numbered = false): string {
  return messages
    .map(
      (m, i) =>
        `${numbered ? `[${i + 1}] ` : ""}${m.role === "teacher" ? "Teacher" : "Student"}: ${messageText(m, "reader")}`,
    )
    .join("\n");
}

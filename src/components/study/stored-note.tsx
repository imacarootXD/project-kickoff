/** The plain note about what is stored, shown on every signed-in page and at sign-up. */
export function StoredNote() {
  return (
    <p className="text-sm text-muted-foreground">
      <strong className="text-foreground">What is stored:</strong> your sign-in email and name, the
      sessions you start, the messages in them, the words from any notes you upload (not the files),
      your reports, exams and what the AI student has been taught. Only you can see them. Your
      messages, your notes and any whiteboard picture you choose to show are sent to the AI service
      to get replies, and nowhere else. Whiteboard pictures and your voice are never kept. There is
      no tracking. You can delete any session at any time, which removes its messages, notes,
      report, exam and what the student learnt from it. Please do not type, say, draw or upload
      personal details about yourself or other people.
    </p>
  );
}

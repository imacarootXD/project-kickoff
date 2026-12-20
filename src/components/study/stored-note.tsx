/** The plain note about what is stored, shown on every signed-in page and at sign-up. */
export function StoredNote() {
  return (
    <p className="text-sm text-muted-foreground">
      <strong className="text-foreground">What is stored:</strong> your sign-in email and name, the sessions you
      start, the messages in them, your reports and what the AI student has been taught. Only you can see them.
      Your messages are sent to the AI service to get replies, and nowhere else. There is no tracking. You can
      delete any session at any time, which removes its messages, its report and what the student learnt from
      it. Please do not type personal details about yourself or other people.
    </p>
  );
}

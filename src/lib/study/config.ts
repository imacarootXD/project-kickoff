// Settings for Study AI. Change the values here; nothing here is secret.
// The models are literal names so TypeScript can check each request against the model's contract.
export const STUDENT_MODEL = "anthropic/claude-haiku-5-5" as const; // cheaper, runs every turn
export const EVALUATOR_MODEL = "anthropic/claude-sonnet-5-5" as const; // runs once per session

/** Most teacher messages allowed in one session. */
export const MAX_TURNS_PER_SESSION = 40;
/** Messages kept word-for-word when older turns are summarised. */
export const RECENT_MESSAGES_KEPT = 8;
/** Summarise once this many messages have not yet been summarised. */
export const SUMMARISE_AFTER_MESSAGES = 16;

export const STUDENT_MAX_TOKENS = 600;
export const SUMMARY_MAX_TOKENS = 400;
export const EVALUATOR_MAX_TOKENS = 4000;

export const MAX_MESSAGE_LENGTH = 4000;

export const YEAR_GROUPS = [
  "Year 7",
  "Year 8",
  "Year 9",
  "Year 10",
  "Year 11",
  "Year 12",
  "Year 13",
] as const;

/** Lower-cased, single-spaced key used to match topics and subjects across sessions. */
export function toKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

// ---- Phase 2 settings ----

/** The live checker judges correctness, so it uses the evaluator's model. */
export const CHECKER_MODEL = EVALUATOR_MODEL;
/** Run the live check after every this many teacher messages. 1 = every message (costs more). */
export const LIVE_CHECK_EVERY_TURNS = 3;
export const CHECKER_MAX_TOKENS = 500;
/** Possible mistakes below this confidence are not shown while teaching. */
export const LIVE_ALERT_MIN_CONFIDENCE = 0.4;
/** How much of the uploaded notes the live checker reads (characters). */
export const CHECKER_NOTES_CHARS = 6000;

/** Uploaded documents: only the text is kept, never the file. */
export const MAX_NOTES_PER_SESSION = 3;
export const MAX_NOTE_CHARS = 20000;
export const MAX_NOTE_FILE_BYTES = 10 * 1024 * 1024;

/** Most times the whiteboard can be shown to the student in one session. */
export const MAX_WHITEBOARDS_PER_SESSION = 8;
/** Largest whiteboard picture accepted, in base64 characters. */
export const MAX_WHITEBOARD_CHARS = 900_000;
export const DEFAULT_WHITEBOARD_MESSAGE = "Have a look at the whiteboard.";

export const EXAM_QUESTION_COUNT = 5;
export const EXAM_SETTER_MAX_TOKENS = 1200;
export const EXAM_ANSWER_MAX_TOKENS = 1200;
export const EXAM_MARKER_MAX_TOKENS = 1500;

export const PERSONALITY_KEYS = [
  "curious",
  "stubborn",
  "forgetful",
  "overconfident",
  "distracted",
] as const;
export type PersonalityKey = (typeof PERSONALITY_KEYS)[number];
export const PRIOR_KNOWLEDGE_KEYS = ["none", "little", "some", "lot"] as const;
export type PriorKnowledgeKey = (typeof PRIOR_KNOWLEDGE_KEYS)[number];

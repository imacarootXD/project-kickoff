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

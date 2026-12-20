import { z } from "zod";

export const BELIEF_STATUSES = ["understood", "partial", "misconception", "unknown"] as const;
export type BeliefStatus = (typeof BELIEF_STATUSES)[number];

const unit = z.number().min(0).max(1);

/** What the AI student must return every turn. */
export const studentResponseSchema = z.object({
  reply: z.string().trim().min(1).max(6000),
  confusion: unit,
  conceptsMentioned: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  coachNote: z
    .string()
    .trim()
    .max(400)
    .nullish()
    .transform((v) => (v ? v : null)),
});
export type StudentResponse = z.infer<typeof studentResponseSchema>;

/** What the evaluator must return when a session ends. */
export const reportSchema = z.object({
  summary: z.string().trim().min(1).max(1200),
  overallConfidence: unit,
  concepts: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120),
        status: z.enum(BELIEF_STATUSES),
        studentBelief: z.string().trim().min(1).max(600),
        strength: unit,
        evidence: z.string().trim().max(600).default(""),
      }),
    )
    .max(30),
  gaps: z.object({
    unansweredQuestions: z
      .array(
        z.object({
          question: z.string().trim().min(1).max(400),
          quote: z.string().trim().max(600).default(""),
        }),
      )
      .max(20)
      .default([]),
    skippedPrerequisites: z
      .array(
        z.object({
          prerequisite: z.string().trim().min(1).max(200),
          why: z.string().trim().max(400).default(""),
        }),
      )
      .max(20)
      .default([]),
  }),
  misconceptions: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(600),
        confidence: unit,
        quote: z.string().trim().min(1).max(600),
      }),
    )
    .max(20)
    .default([]),
  suggestions: z.array(z.string().trim().min(1).max(400)).min(1).max(3),
  links: z
    .array(
      z.object({
        from: z.string().trim().min(1).max(120),
        to: z.string().trim().min(1).max(120),
        strength: unit,
      }),
    )
    .max(40)
    .default([]),
});
export type ReportContent = z.infer<typeof reportSchema>;

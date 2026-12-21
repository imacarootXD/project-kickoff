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
  /** Set only when the whiteboard picture was shown this turn. */
  whiteboardSeen: z
    .string()
    .trim()
    .max(800)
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
        /** Exact words from the user's uploaded notes that the evaluator relied on, if any. */
        sourceQuote: z.string().trim().max(600).default(""),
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
        quote: z.string().trim().max(600),
        sourceQuote: z.string().trim().max(600).default(""),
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
  /** How the teacher used their turns. Missing on reports written before this was added. */
  teachingStyle: z
    .object({
      explanationShare: unit,
      exampleShare: unit,
      questionShare: unit,
      checksForUnderstanding: z.number().int().min(0).max(500),
      comment: z.string().trim().max(800).default(""),
    })
    .nullish()
    .transform((v) => v ?? null),
});
export type ReportContent = z.infer<typeof reportSchema>;

/** What the live checker returns while a session is in progress. */
export const liveCheckSchema = z.object({
  alerts: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(600),
        confidence: unit,
        quote: z.string().trim().max(600),
      }),
    )
    .max(5)
    .default([]),
});
export type LiveCheck = z.infer<typeof liveCheckSchema>;

export const examQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().trim().min(1).max(600),
        markScheme: z.string().trim().min(1).max(1000),
      }),
    )
    .min(1)
    .max(10),
});
export const examAnswersSchema = z.object({
  answers: z.array(z.string().trim().max(1500)).min(1).max(10),
});
export const examMarksSchema = z.object({
  marks: z
    .array(
      z.object({
        mark: z.union([z.literal(0), z.literal(0.5), z.literal(1)]),
        feedback: z.string().trim().max(800).default(""),
      }),
    )
    .min(1)
    .max(10),
});

/** A finished exam as stored and shown. */
export const examContentSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string(),
        markScheme: z.string(),
        answer: z.string(),
        mark: z.union([z.literal(0), z.literal(0.5), z.literal(1)]),
        feedback: z.string(),
      }),
    )
    .min(1),
});
export type ExamContent = z.infer<typeof examContentSchema>;

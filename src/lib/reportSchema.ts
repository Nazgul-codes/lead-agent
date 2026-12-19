import { z } from "zod";

export const TOOL_TYPES = [
  "ai_phone_receptionist",
  "booking_assistant",
  "dm_and_messaging_assistant",
  "website_chat_assistant",
  "reminders_and_follow_up",
  "review_management",
  "social_content",
  "email_marketing",
  "admin_automation",
  "other",
] as const;

const Range = z.object({ low: z.number(), high: z.number() });

export const ReportSchema = z.object({
  summary: z
    .string()
    .describe("2-3 plain-language sentences to the owner: where AI could save them time or win customers. No jargon."),
  recommendations: z
    .array(
      z.object({
        title: z.string().describe("Short, specific, e.g. 'Answer booking DMs on Instagram after hours'"),
        evidence: z
          .string()
          .describe("What on their site or listing shows this problem. Quote or closely paraphrase the page."),
        problem: z.string().describe("The cost of the problem today, in the owner's terms (time, missed bookings)"),
        solution: z.string().describe("What the AI tool would do day to day, in plain language"),
        toolType: z.enum(TOOL_TYPES),
        toolExamples: z
          .array(z.string())
          .describe("1-3 kinds of off-the-shelf tools that do this (categories, or only very well-known products)"),
        hoursSavedPerWeek: Range.describe("Conservative estimate for this business's size"),
        monthlyCostUsd: Range.describe("Typical monthly cost for an off-the-shelf tool of this kind"),
        difficulty: z.enum(["easy", "medium", "hard"]).describe("For a non-technical owner to set up"),
        firstStep: z.string().describe("One concrete thing the owner could do this week"),
      }),
    )
    .describe("3 to 5 recommendations, best first. Fewer only if the business genuinely lacks gaps."),
  quickWinIndex: z.number().int().describe("Index (0-based) of the easiest high-value recommendation"),
  alreadyDoingWell: z.array(z.string()).describe("1-3 things they already do well, so the report is fair"),
  questionsForOwner: z
    .array(z.string())
    .describe("3-5 questions to confirm assumptions the public site can't answer (call volume, no-shows, etc.)"),
});

export type OpportunityReport = z.infer<typeof ReportSchema>;

export type ReportResult = {
  report: OpportunityReport;
  usage: { model: string; inputTokens: number; outputTokens: number; costUsd: number; durationMs: number };
  /** Page text the report was written from. Only returned to evals (includePages), never shown in the app. */
  pagesText?: string;
};

import { z } from "zod";

export const BUSINESS_TYPES = [
  "groomer",
  "trainer",
  "boarding",
  "daycare",
  "walker_or_sitter",
  "veterinary",
  "pet_store",
  "other",
] as const;

export const LeadSchema = z.object({
  businessName: z.string().describe("Business name as shown on the site"),
  businessTypes: z.array(z.enum(BUSINESS_TYPES)).describe("All categories that apply"),
  streetAddress: z
    .string()
    .nullable()
    .describe("Full street address exactly as written (street, city, state, ZIP), or null if not stated"),
  location: z.string().nullable().describe("City and state/region if stated, else null"),
  services: z
    .array(
      z.object({
        name: z.string(),
        price: z.string().nullable().describe("Price exactly as written on the site, or null if not listed"),
      }),
    )
    .describe("Services offered. Only list what the pages actually mention."),
  priceTier: z
    .enum(["budget", "mid", "premium", "unknown"])
    .describe("Overall price level relative to typical local pet businesses; 'unknown' if no prices are listed"),
  onlineBooking: z.object({
    available: z.boolean().describe(
        "True if customers can book, or send a booking or enrollment request, online without phoning or messaging: a scheduler, a booking-app link (MoeGo, Gingr, Acuity...), a client portal used for reservations, or a request/enrollment form. False if it is call, text or DM only.",
      ),
    method: z.string().nullable().describe("How booking works, e.g. 'MoeGo booking link', 'call or text only'"),
  }),
  contact: z.object({
    phone: z.string().nullable(),
    email: z.string().nullable(),
    contactFormUrl: z.string().nullable(),
  }),
  socialProfiles: z
    .array(
      z.object({
        platform: z.enum(["instagram", "facebook", "tiktok", "youtube", "yelp", "google", "x", "other"]),
        url: z.string(),
      }),
    )
    .describe(
      "One entry per account/profile page. Do NOT include links to individual posts, reels, videos or review forms.",
    ),
  websiteQuality: z.object({
    score: z.number().int().describe("1 (very poor) to 10 (excellent)"),
    issues: z.array(z.string()).describe("Concrete problems a visitor would notice"),
  }),
  opportunities: z
    .array(z.string())
    .describe("Specific gaps the seller's offer could fix, each tied to evidence from the pages"),
  fitScore: z.number().int().describe("0-100: how good a lead this is for the seller's offer"),
  fitReason: z.string().describe("Two sentences max explaining the score, citing evidence"),
  confidence: z.enum(["low", "medium", "high"]).describe("How complete the source pages were"),
});

export type Lead = z.infer<typeof LeadSchema>;

export type ResearchResult = {
  lead: Lead;
  /** The website that was researched (after redirects). */
  website: string;
  /** Google listing this lead came from, if it came from a market search. */
  place: import("./places").PlaceResult | null;
  sources: { url: string; title: string; truncated: boolean }[];
  skipped: { url: string; reason: string }[];
  /** What the agent did, in order, with milliseconds since the run started. */
  steps: { atMs: number; message: string }[];
  usage: { model: string; inputTokens: number; outputTokens: number; costUsd: number; durationMs: number };
};

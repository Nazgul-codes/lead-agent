import { z } from "zod";

export const LeadSchema = z.object({
  businessName: z.string().describe("Business name as shown on the site"),
  industry: z
    .string()
    .describe("Broad industry in 1-3 words, e.g. 'Pet services', 'Dental', 'Home services', 'Restaurant', 'Legal'"),
  businessCategory: z
    .string()
    .describe(
      "What this business specifically is, in a short phrase, e.g. 'Dog groomer', 'Family dentist', 'HVAC contractor', 'Boarding and daycare'",
    ),
  streetAddress: z
    .string()
    .nullable()
    .describe("Full street address exactly as written (street, city, state, ZIP), or null if not stated. If there are several locations, give the first or main location's address; do not leave it null just because there is more than one"),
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
    .describe("Overall price level relative to similar businesses in its category; 'unknown' if no prices are listed"),
  onlineBooking: z.object({
    available: z.boolean().describe(
        "True if customers can book, or send a booking or enrollment request, online without phoning or messaging: a scheduler, a booking-app link (Calendly, Acuity, OpenTable, Mindbody, Zocdoc...), a client portal used for reservations, or a request/enrollment form. False if it is call, text or DM only.",
      ),
    method: z.string().nullable().describe("How booking works, e.g. 'Calendly booking link', 'call or text only'"),
  }),
  contact: z.object({
    phone: z.string().nullable().describe("One phone number. If there are several locations, the first or main location's number only"),
    email: z.string().nullable().describe("One email address. If several are listed, the main or first one only"),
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

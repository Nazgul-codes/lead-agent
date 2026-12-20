import { z } from "zod";
import { LeadSchema } from "@/lib/schema";
import { ReportSchema } from "@/lib/reportSchema";
import { DEFAULT_OFFER } from "@/lib/extract";
import { generateOutreach } from "@/lib/outreach";
import { errorMessage } from "@/lib/errors";
import { guard } from "@/lib/guard";

const PlaceShape = z.object({
  placeId: z.string(),
  name: z.string(),
  address: z.string().nullable(),
  website: z.string().nullable(),
  phone: z.string().nullable(),
  rating: z.number().nullable(),
  reviewCount: z.number().nullable(),
  primaryType: z.string().nullable(),
  mapsUrl: z.string().nullable(),
});

const Body = z.object({
  lead: LeadSchema,
  offer: z.string().max(500).optional(),
  senderName: z.string().max(80).optional(),
  place: PlaceShape.nullable().optional(),
  report: ReportSchema.nullable().optional(),
  /** Computed comparison with the rest of the market search (see lib/compare.ts). */
  comparison: z
    .object({ peerCount: z.number().int().min(1).max(50), behind: z.array(z.string().max(300)).max(10), ahead: z.array(z.string().max(300)).max(10) })
    .nullable()
    .optional(),
  /** Evals set this to get back the facts the email was written from. */
  includeFacts: z.boolean().optional(),
});

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body with a lead." }, { status: 400 });
  }
  const blocked = guard(request, 1);
  if (blocked) return blocked;
  try {
    const { lead, offer, senderName, place, report, comparison, includeFacts } = parsed.data;
    const { factsText, ...result } = await generateOutreach({
      lead,
      offer: offer?.trim() || DEFAULT_OFFER,
      senderName: senderName ?? "",
      place: place ?? null,
      report: report ?? null,
      comparison: comparison ?? null,
    });
    return Response.json(includeFacts ? { ...result, factsText } : result);
  } catch (err) {
    const { message, status } = errorMessage(err);
    return Response.json({ error: message }, { status });
  }
}

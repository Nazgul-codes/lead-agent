import { z } from "zod";
import { LeadSchema, type ResearchResult } from "@/lib/schema";
import { ReportSchema } from "@/lib/reportSchema";
import { OutreachSchema } from "@/lib/outreach";
import { guard } from "@/lib/guard";
import { HubSpotError, hubspotConfigured, syncLead } from "@/lib/hubspot";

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
  website: z.string().url().max(500),
  place: PlaceShape.nullable().optional(),
  report: ReportSchema.nullable().optional(),
  outreach: OutreachSchema.nullable().optional(),
  comparison: z
    .object({ peerCount: z.number().int().min(1).max(50), behind: z.array(z.string().max(300)).max(10), ahead: z.array(z.string().max(300)).max(10) })
    .nullable()
    .optional(),
  companyId: z.string().regex(/^\d+$/).max(30).nullable().optional(),
  noteId: z.string().regex(/^\d+$/).max(30).nullable().optional(),
});

/** Lets the page show or hide the button: is HubSpot connected on this server? */
export function GET() {
  return Response.json({ configured: hubspotConfigured() });
}

export async function POST(request: Request) {
  if (!hubspotConfigured()) {
    return Response.json({ error: "HubSpot isn't connected on this server (HUBSPOT_ACCESS_TOKEN is not set)." }, { status: 501 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body with a lead and its website." }, { status: 400 });
  }
  // Writes go to the owner's CRM, so the same access code and hourly limit apply as for research.
  const blocked = guard(request, 1);
  if (blocked) return blocked;

  const { lead, website, place, report, outreach, comparison, companyId, noteId } = parsed.data;
  try {
    const result = { lead, website, place: place ?? null } as ResearchResult;
    const synced = await syncLead({ result, report, outreach, comparison, companyId, noteId });
    return Response.json(synced);
  } catch (err) {
    if (err instanceof HubSpotError) {
      const hint =
        err.status === 401
          ? " Check that the service key is correct and hasn't been rotated."
          : err.status === 403
            ? " The service key is missing a scope; see the README for the list."
            : "";
      return Response.json({ error: err.message + hint }, { status: 502 });
    }
    return Response.json({ error: err instanceof Error ? err.message : "HubSpot sync failed." }, { status: 500 });
  }
}

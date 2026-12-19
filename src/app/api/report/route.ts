import { z } from "zod";
import { LeadSchema } from "@/lib/schema";
import { generateReport } from "@/lib/report";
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
  website: z.string().min(3).max(500),
  lead: LeadSchema,
  place: PlaceShape.nullable().optional(),
  /** Evals set this to get back the page text the report was written from. */
  includePages: z.boolean().optional(),
});

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body with website and lead." }, { status: 400 });
  }
  const blocked = guard(request, 1);
  if (blocked) return blocked;
  try {
    const { website, lead, place, includePages } = parsed.data;
    const { pagesText, ...result } = await generateReport(website, lead, place ?? null);
    return Response.json(includePages ? { ...result, pagesText } : result);
  } catch (err) {
    const { message, status } = errorMessage(err);
    return Response.json({ error: message }, { status });
  }
}

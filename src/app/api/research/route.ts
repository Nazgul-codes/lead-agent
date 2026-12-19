import { z } from "zod";
import { DEFAULT_OFFER } from "@/lib/extract";
import { researchUrl } from "@/lib/research";
import { errorMessage } from "@/lib/errors";
import { ndjsonStream } from "@/lib/searchEvents";
import { guard } from "@/lib/guard";

const Body = z.object({
  url: z.string().min(3).max(500),
  offer: z.string().max(500).optional(),
});

const SINGLE = "single";

/** Research one website, streaming each agent step as it happens. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body with a url." }, { status: 400 });
  }
  const blocked = guard(request, 1);
  if (blocked) return blocked;
  const offer = parsed.data.offer?.trim() || DEFAULT_OFFER;

  return ndjsonStream(async (send) => {
    try {
      const result = await researchUrl(parsed.data.url, offer, undefined, (message) =>
        send({ type: "step", placeId: SINGLE, message }),
      );
      send({ type: "done", placeId: SINGLE, result });
      send({ type: "complete", totalCostUsd: result.usage.costUsd });
    } catch (err) {
      send({ type: "error", placeId: SINGLE, error: errorMessage(err).message });
    }
  });
}

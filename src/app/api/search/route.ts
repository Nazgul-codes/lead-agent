import { z } from "zod";
import { DEFAULT_OFFER } from "@/lib/extract";
import { researchUrl } from "@/lib/research";
import { searchPlaces, isRealWebsite, type PlaceResult } from "@/lib/places";
import { errorMessage } from "@/lib/errors";
import { ndjsonStream } from "@/lib/searchEvents";
import { guard } from "@/lib/guard";

const MAX_LEADS = 10;
const CONCURRENCY = 3;

const Body = z.object({
  query: z.string().min(3).max(200),
  limit: z.number().int().min(1).max(MAX_LEADS).optional(),
  offer: z.string().max(500).optional(),
});

/** Several locations of one business share a website: keep the first (Google ranks best first). */
function mergeLocations(places: PlaceResult[]): { places: PlaceResult[]; merged: number } {
  const seen = new Set<string>();
  const kept: PlaceResult[] = [];
  for (const p of places) {
    let host: string | null = null;
    if (isRealWebsite(p.website)) host = new URL(p.website).hostname.replace(/^www\./, "");
    if (host && seen.has(host)) continue;
    if (host) seen.add(host);
    kept.push(p);
  }
  return { places: kept, merged: places.length - kept.length };
}

/**
 * Search a market on Google Places, then research each business.
 * Streams newline-delimited JSON events so the page can show each agent step live.
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body with a query (and optional limit 1-10)." }, { status: 400 });
  }
  const { query } = parsed.data;
  const limit = parsed.data.limit ?? 5;
  const blocked = guard(request, limit);
  if (blocked) return blocked;
  const offer = parsed.data.offer?.trim() || DEFAULT_OFFER;

  let places: PlaceResult[];
  let merged: number;
  try {
    // Ask Google for a few extra so merged duplicates don't shrink the list.
    ({ places, merged } = mergeLocations(await searchPlaces(query, Math.min(limit + 5, 20))));
    places = places.slice(0, limit);
  } catch (err) {
    const { message, status } = errorMessage(err);
    return Response.json({ error: message }, { status });
  }

  return ndjsonStream(async (send) => {
    send({ type: "found", places, merged });
    let totalCost = 0;
    const queue = [...places];
    const worker = async () => {
      for (let place = queue.shift(); place; place = queue.shift()) {
        if (request.signal.aborted) return; // user left the page: stop spending
        if (!isRealWebsite(place.website)) {
          send({ type: "no_website", placeId: place.placeId });
          continue;
        }
        const placeId = place.placeId;
        send({ type: "researching", placeId });
        try {
          const result = await researchUrl(place.website, offer, place, (message) =>
            send({ type: "step", placeId, message }),
          );
          totalCost += result.usage.costUsd;
          send({ type: "done", placeId, result });
        } catch (err) {
          send({ type: "error", placeId, error: errorMessage(err).message });
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    send({ type: "complete", totalCostUsd: totalCost });
  });
}

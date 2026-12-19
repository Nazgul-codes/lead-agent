import { z } from "zod";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";

// Only the fields we use. websiteUri / phone / rating put each request in the
// "Text Search Enterprise" pricing tier; adding more fields could raise the tier.
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.rating",
  "places.userRatingCount",
  "places.businessStatus",
  "places.primaryType",
  "places.googleMapsUri",
].join(",");

const PlaceSchema = z.object({
  id: z.string(),
  displayName: z.object({ text: z.string() }).optional(),
  formattedAddress: z.string().optional(),
  websiteUri: z.string().optional(),
  nationalPhoneNumber: z.string().optional(),
  rating: z.number().optional(),
  userRatingCount: z.number().optional(),
  businessStatus: z.string().optional(),
  primaryType: z.string().optional(),
  googleMapsUri: z.string().optional(),
});

const ResponseSchema = z.object({ places: z.array(PlaceSchema).optional() });

export type PlaceResult = {
  placeId: string;
  name: string;
  address: string | null;
  website: string | null;
  phone: string | null;
  rating: number | null;
  reviewCount: number | null;
  primaryType: string | null;
  mapsUrl: string | null;
};

export class PlacesError extends Error {}

export async function searchPlaces(query: string, limit: number): Promise<PlaceResult[]> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    throw new PlacesError("GOOGLE_PLACES_API_KEY is missing from .env.local.");
  }

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify({ textQuery: query, pageSize: Math.min(Math.max(limit, 1), 20) }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const body = await res.text();
    let message = body.slice(0, 300);
    try {
      message = JSON.parse(body).error?.message ?? message;
    } catch {
      /* keep raw text */
    }
    throw new PlacesError(`Google Places error (HTTP ${res.status}): ${message}`);
  }

  const data = ResponseSchema.parse(await res.json());
  return (data.places ?? [])
    .filter((p) => p.businessStatus !== "CLOSED_PERMANENTLY")
    .map((p) => ({
      placeId: p.id,
      name: p.displayName?.text ?? "Unnamed business",
      address: p.formattedAddress ?? null,
      website: p.websiteUri ?? null,
      phone: p.nationalPhoneNumber ?? null,
      rating: p.rating ?? null,
      reviewCount: p.userRatingCount ?? null,
      primaryType: p.primaryType ?? null,
      mapsUrl: p.googleMapsUri ?? null,
    }));
}

/** Social-only "websites" (e.g. a Facebook page) aren't worth fetching; treat them as no website. */
export function isRealWebsite(url: string | null): url is string {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return !["facebook.com", "instagram.com", "m.facebook.com", "linktr.ee", "yelp.com"].includes(host);
  } catch {
    return false;
  }
}

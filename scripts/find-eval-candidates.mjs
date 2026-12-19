// Pull candidate pet businesses from Google Places for the eval set.
// Run: node --env-file=.env.local scripts/find-eval-candidates.mjs
// Writes evals/candidates.json. Uses Google Places only (no Claude spend).
import { mkdir, writeFile } from "node:fs/promises";

const QUERIES = [
  "dog groomer in Austin, TX",
  "dog trainer in Denver, CO",
  "dog boarding kennel in Charlotte, NC",
  "doggy daycare in Portland, OR",
  "mobile dog grooming in Phoenix, AZ",
  "cat groomer in Minneapolis, MN",
  "pet sitter dog walker in Tampa, FL",
];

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
].join(",");

const key = process.env.GOOGLE_PLACES_API_KEY;
if (!key) throw new Error("GOOGLE_PLACES_API_KEY missing (run with --env-file=.env.local)");

const out = [];
for (const query of QUERIES) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK },
    body: JSON.stringify({ textQuery: query, pageSize: 8 }),
  });
  if (!res.ok) throw new Error(`${query}: HTTP ${res.status} ${await res.text()}`);
  const { places = [] } = await res.json();
  for (const p of places) {
    if (p.businessStatus === "CLOSED_PERMANENTLY" || !p.websiteUri) continue;
    const host = new URL(p.websiteUri).hostname.replace(/^www\./, "");
    if (/(facebook|instagram|yelp|linktr)\./.test(host)) continue;
    out.push({
      query,
      name: p.displayName?.text,
      website: p.websiteUri,
      address: p.formattedAddress ?? null,
      phone: p.nationalPhoneNumber ?? null,
      rating: p.rating ?? null,
      reviews: p.userRatingCount ?? 0,
      type: p.primaryType ?? null,
    });
  }
}

await mkdir("evals", { recursive: true });
await writeFile("evals/candidates.json", JSON.stringify(out, null, 2));
console.log(`${out.length} candidates from ${QUERIES.length} searches`);
for (const c of out) console.log(`${c.query.padEnd(38)} | ${c.name} | ${c.website} | ${c.reviews} reviews`);

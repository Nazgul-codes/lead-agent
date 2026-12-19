import { fetchSite, type StepReporter } from "./fetchSite";
import { extractLead } from "./extract";
import type { ResearchResult } from "./schema";
import type { PlaceResult } from "./places";

/** Facts from the Google listing, formatted for a prompt. */
export function placeToContext(place: PlaceResult): string {
  return [
    `Name: ${place.name}`,
    place.address && `Address: ${place.address}`,
    place.phone && `Phone: ${place.phone}`,
    place.rating != null && `Google rating: ${place.rating} from ${place.reviewCount ?? 0} reviews`,
    place.primaryType && `Google category: ${place.primaryType}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Fetch one business website and turn it into a scored lead, reporting each step as it happens. */
export async function researchUrl(
  url: string,
  offer: string,
  place?: PlaceResult,
  onStep: StepReporter = () => {},
): Promise<ResearchResult> {
  const started = Date.now();
  const steps: ResearchResult["steps"] = [];
  const step: StepReporter = (message) => {
    steps.push({ atMs: Date.now() - started, message });
    onStep(message);
  };

  const site = await fetchSite(url.trim(), step);
  step(`Analyzing ${site.pages.length} page(s) with Claude`);
  const { lead, ...usage } = await extractLead(site, offer, place ? placeToContext(place) : undefined);
  step(`Scored ${lead.fitScore}/100`);

  return {
    lead,
    website: site.startUrl,
    place: place ?? null,
    sources: site.pages.map(({ url, title, truncated }) => ({ url, title, truncated })),
    skipped: site.skipped,
    steps,
    usage: { ...usage, durationMs: Date.now() - started },
  };
}

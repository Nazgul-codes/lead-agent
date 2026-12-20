import type { Lead } from "./schema";
import type { PlaceResult } from "./places";

/**
 * Competitor comparison: how one lead stacks up against the other businesses from the same market search.
 * Computed in code from facts the agent already extracted, so it is free, instant and exact. The
 * plain-language statements it produces are the only comparisons the outreach writer may use.
 */

export type LeadLike = { lead: Lead; place: PlaceResult | null };

export type PeerRow = {
  name: string;
  isTarget: boolean;
  rating: number | null;
  reviewCount: number | null;
  onlineBooking: boolean;
  pricesListed: boolean;
  websiteScore: number;
  socialCount: number;
};

export type MarketComparison = {
  /** Number of other businesses compared against. */
  peerCount: number;
  /** The target plus its peers, highest Google rating first. */
  rows: PeerRow[];
  /** Where this business trails the others, as plain statements. */
  behind: string[];
  /** Where it leads. */
  ahead: string[];
};

export function toRow(r: LeadLike, isTarget = false): PeerRow {
  return {
    name: r.lead.businessName ?? r.place?.name ?? "Unknown",
    isTarget,
    rating: r.place?.rating ?? null,
    reviewCount: r.place?.reviewCount ?? null,
    onlineBooking: r.lead.onlineBooking.available,
    pricesListed: r.lead.services.some((s) => s.price),
    websiteScore: r.lead.websiteQuality.score,
    socialCount: r.lead.socialProfiles.length,
  };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const fmt = (x: number) => (Number.isInteger(x) ? x.toLocaleString("en-US") : x.toFixed(1));

/** Returns null when there is nobody to compare against. */
export function compareToMarket(target: LeadLike, peers: LeadLike[]): MarketComparison | null {
  if (!peers.length) return null;
  const me = toRow(target, true);
  const others = peers.map((p) => toRow(p));
  const n = others.length;
  // Subject for "behind" statements, with the verb form to match: "All 3 other businesses in this search take..."
  const who = (k: number): [string, boolean] =>
    k === n
      ? n === 1
        ? ["The other business in this search", true]
        : [n === 2 ? "Both other businesses in this search" : `All ${n} other businesses in this search`, false]
      : [`${k} of the ${n} other businesses in this search`, k === 1];
  const say = (k: number, singular: string, plural: string) => {
    const [subject, one] = who(k);
    return `${subject} ${one ? singular : plural}`;
  };
  const behind: string[] = [];
  const ahead: string[] = [];
  // "none of the 3 others do" / "only 1 of the 3 others does" / "the other business doesn't"
  const fewOthers = (k: number) =>
    k === 0 ? (n === 1 ? "the other business doesn't" : `none of the ${n} others do`) : `only ${k} of the ${n} others ${k === 1 ? "does" : "do"}`;

  // Yes/no features: behind if at least half the others have it; ahead if fewer than half do.
  const feature = (has: boolean, count: number, behindText: string, aheadText: string) => {
    if (!has && count > 0 && count >= n / 2) behind.push(behindText);
    if (has && count < n / 2) ahead.push(aheadText);
  };
  const booking = others.filter((o) => o.onlineBooking).length;
  feature(
    me.onlineBooking,
    booking,
    `${say(booking, "takes", "take")} bookings online; this business doesn't.`,
    `Takes bookings online; ${fewOthers(booking)}.`,
  );
  const prices = others.filter((o) => o.pricesListed).length;
  feature(
    me.pricesListed,
    prices,
    `${say(prices, "lists prices on its", "list prices on their")} website; this business doesn't.`,
    `Lists prices on its website; ${fewOthers(prices)}.`,
  );
  const social = others.filter((o) => o.socialCount > 0).length;
  if (me.socialCount === 0 && social > 0 && social >= n / 2) {
    behind.push(`${say(social, "links", "link")} to social media profiles; this business links none.`);
  }

  // Website quality (0-10): a gap of 2+ points from the others' median counts.
  const siteMedian = median(others.map((o) => o.websiteScore));
  if (me.websiteScore <= siteMedian - 2) {
    behind.push(`Website scored ${me.websiteScore}/10, against a median of ${fmt(siteMedian)}/10 for the others.`);
  } else if (me.websiteScore >= siteMedian + 2) {
    ahead.push(`Website scored ${me.websiteScore}/10, against a median of ${fmt(siteMedian)}/10 for the others.`);
  }

  // Google rating and review count, only among businesses that have them.
  const rated = others.filter((o) => o.rating !== null);
  if (me.rating !== null && rated.length) {
    const ratingMedian = median(rated.map((o) => o.rating!));
    if (rated.every((o) => o.rating! < me.rating!)) {
      ahead.push(`Highest Google rating in this search (${fmt(me.rating)}).`);
    } else if (me.rating <= ratingMedian - 0.3) {
      behind.push(`Google rating of ${fmt(me.rating)}, against a median of ${fmt(ratingMedian)} for the others.`);
    }
  }
  const reviewed = others.filter((o) => o.reviewCount !== null);
  if (me.reviewCount !== null && reviewed.length) {
    const reviewMedian = median(reviewed.map((o) => o.reviewCount!));
    if (reviewMedian >= 10 && me.reviewCount <= reviewMedian / 2) {
      behind.push(`${fmt(me.reviewCount)} Google reviews, against a median of ${fmt(Math.round(reviewMedian))} for the others.`);
    } else if (me.reviewCount >= 20 && me.reviewCount >= reviewMedian * 2) {
      ahead.push(`${fmt(me.reviewCount)} Google reviews, against a median of ${fmt(Math.round(reviewMedian))} for the others.`);
    }
  }

  const rows = [me, ...others].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  return { peerCount: n, rows, behind, ahead };
}

/** The comparison as prompt text for the outreach writer. */
export function comparisonToPrompt(c: Pick<MarketComparison, "peerCount" | "behind" | "ahead">): string {
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "- (none)");
  return `Compared with the ${c.peerCount} other businesses from the same search (computed exactly; the only comparisons you may make):
Behind the others:
${list(c.behind)}
Ahead of the others:
${list(c.ahead)}`;
}

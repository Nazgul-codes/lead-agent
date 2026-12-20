// Unit tests for the competitor comparison (src/lib/compare.ts). No API calls, no cost.
//   node scripts/test-compare.mjs
import assert from "node:assert/strict";
import { compareToMarket, comparisonToPrompt } from "../src/lib/compare.ts";

const biz = (name, { booking = false, prices = false, site = 5, social = 0, rating = null, reviews = null } = {}) => ({
  lead: {
    businessName: name,
    onlineBooking: { available: booking, method: null },
    services: prices ? [{ name: "Service", price: "$40" }] : [{ name: "Service", price: null }],
    websiteQuality: { score: site, issues: [] },
    socialProfiles: Array.from({ length: social }, () => ({ platform: "instagram", url: "x" })),
  },
  place: rating === null && reviews === null ? null : { rating, reviewCount: reviews },
});

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

test("no peers -> null", () => {
  assert.equal(compareToMarket(biz("A"), []), null);
});

test("behind on booking when most others have it", () => {
  const c = compareToMarket(biz("A"), [biz("B", { booking: true }), biz("C", { booking: true }), biz("D")]);
  assert.ok(c.behind.includes("2 of the 3 other businesses in this search take bookings online; this business doesn't."));
});

test("not behind on booking when only a minority have it", () => {
  const c = compareToMarket(biz("A"), [biz("B", { booking: true }), biz("C"), biz("D")]);
  assert.ok(!c.behind.some((s) => s.includes("bookings")));
});

test("ahead on booking, singular grammar with one peer", () => {
  const c = compareToMarket(biz("A", { booking: true }), [biz("B")]);
  assert.ok(c.ahead.includes("Takes bookings online; the other business doesn't."));
});

test("ahead on prices with 'only 1 of the 3 others does'", () => {
  const c = compareToMarket(biz("A", { prices: true }), [biz("B", { prices: true }), biz("C"), biz("D")]);
  assert.ok(c.ahead.includes("Lists prices on its website; only 1 of the 3 others does."));
});

test("website score gap of 2+ from median", () => {
  const behind = compareToMarket(biz("A", { site: 4 }), [biz("B", { site: 7 }), biz("C", { site: 6 })]);
  assert.ok(behind.behind.includes("Website scored 4/10, against a median of 6.5/10 for the others."));
  const even = compareToMarket(biz("A", { site: 5 }), [biz("B", { site: 6 }), biz("C", { site: 6 })]);
  assert.ok(!even.behind.concat(even.ahead).some((s) => s.startsWith("Website")));
});

test("ratings: highest wins outright, ties don't count", () => {
  const top = compareToMarket(biz("A", { rating: 4.9, reviews: 50 }), [biz("B", { rating: 4.7, reviews: 50 })]);
  assert.ok(top.ahead.includes("Highest Google rating in this search (4.9)."));
  const tie = compareToMarket(biz("A", { rating: 4.9, reviews: 50 }), [biz("B", { rating: 4.9, reviews: 50 })]);
  assert.ok(!tie.ahead.some((s) => s.includes("Highest")));
});

test("low rating vs median", () => {
  const c = compareToMarket(biz("A", { rating: 4.2, reviews: 30 }), [
    biz("B", { rating: 4.8, reviews: 30 }),
    biz("C", { rating: 4.6, reviews: 30 }),
  ]);
  assert.ok(c.behind.includes("Google rating of 4.2, against a median of 4.7 for the others."));
});

test("missing ratings are skipped, not treated as zero", () => {
  const c = compareToMarket(biz("A", { rating: 4.0, reviews: 10 }), [biz("B"), biz("C")]);
  assert.ok(!c.behind.concat(c.ahead).some((s) => s.includes("Google")));
});

test("review counts: half the median is behind, double is ahead", () => {
  const few = compareToMarket(biz("A", { rating: 4.5, reviews: 40 }), [biz("B", { rating: 4.5, reviews: 200 }), biz("C", { rating: 4.5, reviews: 100 })]);
  assert.ok(few.behind.includes("40 Google reviews, against a median of 150 for the others."));
  const many = compareToMarket(biz("A", { rating: 4.5, reviews: 400 }), [biz("B", { rating: 4.5, reviews: 100 })]);
  assert.ok(many.ahead.includes("400 Google reviews, against a median of 100 for the others."));
});

test("no social profiles when most others have one", () => {
  const c = compareToMarket(biz("A"), [biz("B", { social: 2 }), biz("C", { social: 1 })]);
  assert.ok(c.behind.includes("Both other businesses in this search link to social media profiles; this business links none."));
});

test("rows sorted by rating, target flagged, unrated last", () => {
  const c = compareToMarket(biz("A", { rating: 4.5, reviews: 9 }), [biz("B"), biz("C", { rating: 4.9, reviews: 9 })]);
  assert.deepEqual(c.rows.map((r) => r.name), ["C", "A", "B"]);
  assert.equal(c.rows.find((r) => r.isTarget).name, "A");
});

test("prompt text lists both sides and says (none) when empty", () => {
  const text = comparisonToPrompt({ peerCount: 2, behind: ["X"], ahead: [] });
  assert.match(text, /2 other businesses/);
  assert.match(text, /- X/);
  assert.match(text, /Ahead of the others:\n- \(none\)/);
});

test("behind wording: one peer, all peers, one of several", () => {
  const one = compareToMarket(biz("A"), [biz("B", { prices: true })]);
  assert.ok(one.behind.includes("The other business in this search lists prices on its website; this business doesn't."));
  const all = compareToMarket(biz("A"), [biz("B", { booking: true }), biz("C", { booking: true }), biz("D", { booking: true })]);
  assert.ok(all.behind.includes("All 3 other businesses in this search take bookings online; this business doesn't."));
  const half = compareToMarket(biz("A"), [biz("B", { booking: true }), biz("C")]);
  assert.ok(half.behind.includes("1 of the 2 other businesses in this search takes bookings online; this business doesn't."));
});

test("review counts: thousands separators, rounded medians", () => {
  const one = compareToMarket(biz("A", { rating: 4.9, reviews: 819 }), [biz("B", { rating: 4.9, reviews: 9955 })]);
  assert.ok(one.behind.includes("819 Google reviews, against a median of 9,955 for the others."));
  const two = compareToMarket(biz("A", { rating: 4.9, reviews: 819 }), [biz("B", { rating: 4.9, reviews: 9955 }), biz("C", { rating: 4.9, reviews: 12000 })]);
  assert.ok(two.behind.includes("819 Google reviews, against a median of 10,978 for the others."));
});

console.log(`\n${passed} tests passed`);

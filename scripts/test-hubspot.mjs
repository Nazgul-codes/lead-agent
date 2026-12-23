// Tests for the HubSpot mapping (no network): node --no-warnings scripts/test-hubspot.mjs
import assert from "node:assert/strict";
import { splitAddress, domainOf, companyProperties, noteBody } from "../src/lib/hubspot.ts";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok -", name); };

test("splits a US address with country", () => {
  assert.deepEqual(splitAddress("4590 Lowell Blvd, Denver, CO 80211, USA"), { address: "4590 Lowell Blvd", city: "Denver", state: "CO", zip: "80211" });
});
test("understands full state names", () => {
  assert.deepEqual(splitAddress("4334 North High St., Columbus, Ohio 43214"), { address: "4334 North High St.", city: "Columbus", state: "OH", zip: "43214" });
  assert.equal(splitAddress("1 Main St, Raleigh, North Carolina 27601").state, "NC");
});
test("keeps suite numbers in the street line", () => {
  assert.deepEqual(splitAddress("123 Main St, Suite 4, Austin, TX 78701"), { address: "123 Main St, Suite 4", city: "Austin", state: "TX", zip: "78701" });
});
test("falls back to the whole string when it can't parse", () => {
  assert.deepEqual(splitAddress("Downtown Portland"), { address: "Downtown Portland" });
  assert.deepEqual(splitAddress(null), {});
});
test("domain drops www and path", () => {
  assert.equal(domainOf("https://www.Example.com/contact"), "example.com");
});

const lead = {
  businessName: "Paws & Co <Grooming>", industry: "Pet services", businessCategory: "Dog groomer",
  streetAddress: "1 Elm St, Denver, CO 80202", location: "Denver, CO",
  services: [{ name: "Bath", price: "$40" }, { name: "Trim", price: null }], priceTier: "mid",
  onlineBooking: { available: false, method: "call or text only" },
  contact: { phone: "(303) 555-0100", email: "hi@paws.example", contactFormUrl: null },
  socialProfiles: [], websiteQuality: { score: 5, issues: [] },
  opportunities: ["Bookings are by phone only"], fitScore: 72, fitReason: "Phone-only booking & no prices.", confidence: "high",
};
const result = { lead, website: "https://www.paws.example/", place: { placeId: "x", name: "Paws", address: null, website: null, phone: null, rating: 4.8, reviewCount: 120, primaryType: null, mapsUrl: null } };

test("company properties map standard and custom fields", () => {
  const p = companyProperties(result);
  assert.equal(p.domain, "paws.example");
  assert.equal(p.city, "Denver");
  assert.equal(p.zip, "80202");
  assert.equal(p.lead_agent_fit_score, "72");
  assert.equal(p.phone, "(303) 555-0100");
  assert.ok(!("industry" in p), "industry is a fixed list in HubSpot, so it's left alone");
});
test("note escapes HTML and includes report, draft and comparison", () => {
  const html = noteBody({
    result,
    report: { summary: "Save time.", recommendations: [{ title: "Online booking", hoursSavedPerWeek: { low: 2, high: 4 }, monthlyCostUsd: { low: 20, high: 50 } }] },
    outreach: { subject: "Booking at Paws", body: "Hi Paws,\n\nLine two.", factsUsed: [] },
    comparison: { peerCount: 4, behind: ["3 of the 4 others take bookings online"], ahead: [] },
  });
  assert.ok(html.includes("fit score 72/100"));
  assert.ok(html.includes("&amp; no prices"), "fit reason is escaped");
  assert.ok(html.includes("Online booking: 2-4 hrs/week"));
  assert.ok(html.includes("Hi Paws,<br><br>Line two."));
  assert.ok(html.includes("Compared with 4 other businesses"));
  assert.ok(html.includes("Google: 4.8 stars from 120 reviews"));
});
test("note without report or draft still works", () => {
  const html = noteBody({ result });
  assert.ok(!html.includes("AI Opportunity Report"));
  assert.ok(!html.includes("Draft email"));
});
console.log(`\n${passed} passed`);

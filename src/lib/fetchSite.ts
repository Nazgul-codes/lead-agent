import * as cheerio from "cheerio";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Generic, honest user agent. Sites can block it in robots.txt.
const USER_AGENT = "LeadResearchBot/0.1 (portfolio project)";
const FETCH_TIMEOUT_MS = 10_000;
const MAX_HTML_BYTES = 2_000_000;
const MAX_REDIRECTS = 3;
const MAX_EXTRA_PAGES = 3;
const MAX_CHARS_PER_PAGE = 15_000;

// Pages most likely to hold contact details, prices, booking and services, best first.
// Contact comes first: phone, email and address usually live there (eval: South Tampa Dog Walking).
// Generic across industries: no hint is specific to one kind of business.
const USEFUL_LINK_HINTS = [
  "contact",
  "pricing",
  "price",
  "rates",
  "fees",
  "cost",
  "plans",
  "menu",
  "quote",
  "estimate",
  "book",
  "appointment",
  "reserv",
  "schedul",
  "service",
  "treatment",
  "program",
  "location",
  "hours",
  "about",
];

// Third-party booking and reservation apps small businesses commonly link to.
const BOOKING_PLATFORMS = new RegExp(
  [
    // general scheduling
    "calendly\\.com", "acuityscheduling\\.com", "\\.as\\.me", "squareup\\.com/appointments", "square\\.site",
    "setmore\\.com", "simplybook", "youcanbook\\.me", "schedulicity", "appointy", "tidycal\\.com",
    // salons, spas, fitness
    "vagaro\\.com", "booksy\\.com", "fresha\\.com", "glossgenius", "mindbodyonline\\.com", "mindbody\\.io", "boulevard",
    // restaurants
    "opentable\\.com", "resy\\.com", "exploretock\\.com", "toasttab\\.com", "sevenrooms\\.com", "yelp\\.com/reservations",
    // health and dental
    "zocdoc\\.com", "localmed", "nexhealth", "solutionreach",
    // home services
    "housecallpro\\.com", "getjobber\\.com", "clienthub\\.getjobber", "servicetitan", "workiz",
    // pet services
    "moego\\.pet", "gingrapp\\.com", "pawpartner\\.com", "petexec\\.net", "myservicecalendar\\.com", "timetopet\\.com",
    "revelationpets\\.com", "petsitterplus", "daysmart", "propetware",
  ].join("|"),
  "i",
);
const BOOKING_WORDS = /\b(book|reserv|schedul|appointment|enroll)/i;

export type FetchedPage = {
  url: string;
  title: string;
  text: string;
  truncated: boolean;
};

export type SiteSnapshot = {
  startUrl: string;
  pages: FetchedPage[];
  skipped: { url: string; reason: string }[];
};

export class SiteFetchError extends Error {}

/** Called with a short, human-readable description of each step the agent takes. */
export type StepReporter = (message: string) => void;

/** Refuse anything that isn't a public http(s) address (blocks localhost, LAN, cloud metadata). */
async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SiteFetchError("That doesn't look like a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SiteFetchError("Only http and https URLs are supported.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) {
    throw new SiteFetchError(`Couldn't find a website at ${url.hostname}.`);
  }
  if (addresses.some(isPrivateAddress)) {
    throw new SiteFetchError("That address points to a private network, so it's blocked.");
  }
  return url;
}

function isPrivateAddress(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/** Fetch with manual redirects so every hop is re-checked. */
async function safeFetch(raw: string): Promise<{ url: URL; body: string; contentType: string }> {
  let current = raw;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = await assertPublicUrl(current);
    const res = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain;q=0.9,*/*;q=0.5" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next) throw new SiteFetchError(`Redirect from ${url} had no destination.`);
      current = new URL(next, url).toString();
      continue;
    }
    if (!res.ok) throw new SiteFetchError(`${url} answered with HTTP ${res.status}.`);
    const contentType = res.headers.get("content-type") ?? "";
    const body = (await res.text()).slice(0, MAX_HTML_BYTES);
    return { url, body, contentType };
  }
  throw new SiteFetchError("Too many redirects.");
}

type RobotsRules = { disallow: string[]; allow: string[] };

/** Minimal robots.txt reader: rules for "*" or our bot name. Missing robots.txt = allowed. */
async function loadRobots(origin: string): Promise<RobotsRules> {
  const rules: RobotsRules = { disallow: [], allow: [] };
  let text: string;
  try {
    const res = await safeFetch(`${origin}/robots.txt`);
    if (!res.contentType.includes("text/plain")) return rules;
    text = res.body;
  } catch {
    return rules;
  }
  let applies = false;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      const agent = value.toLowerCase();
      const match = agent === "*" || agent.includes("leadresearchbot");
      applies = lastWasAgent ? applies || match : match;
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies || !value) continue;
    if (key === "disallow") rules.disallow.push(value);
    if (key === "allow") rules.allow.push(value);
  }
  return rules;
}

function robotsAllows(rules: RobotsRules, path: string): boolean {
  const longest = (list: string[]) =>
    list.filter((p) => path.startsWith(p.replace(/\*$/, ""))).reduce((m, p) => Math.max(m, p.length), -1);
  return longest(rules.allow) >= longest(rules.disallow);
}

function htmlToPage(url: URL, html: string): { page: FetchedPage; links: URL[] } {
  const $ = cheerio.load(html);
  const links: URL[] = [];
  $("a[href]").each((_, el) => {
    try {
      const href = new URL($(el).attr("href")!, url);
      href.hash = "";
      if (href.hostname === url.hostname) links.push(href);
    } catch {
      /* ignore bad links */
    }
  });
  const title = $("title").first().text().trim();
  // Keep footer and header: contact details and social links usually live there.
  $("script, style, noscript, svg, iframe").remove();
  const socials = $(
    "a[href*='facebook.com'], a[href*='instagram.com'], a[href*='tiktok.com'], a[href*='youtube.com'], a[href*='yelp.com'], a[href*='x.com/'], a[href*='twitter.com']",
  )
    .map((_, el) => $(el).attr("href"))
    .get();
  // Booking links: by URL, by button text ("Book Now" to an outside app), or by known booking platform.
  const bookingHints = $("a[href]")
    .filter((_, el) => {
      const href = $(el).attr("href") ?? "";
      const label = $(el).text().trim();
      return BOOKING_WORDS.test(href) || BOOKING_WORDS.test(label) || BOOKING_PLATFORMS.test(href);
    })
    .map((_, el) => {
      const label = $(el).text().replace(/\s+/g, " ").trim().slice(0, 40);
      return label ? `"${label}" -> ${$(el).attr("href")}` : $(el).attr("href")!;
    })
    .get();
  let text = $("body").text().replace(/\s+/g, " ").trim();
  if (socials.length) text += `\n[Social links: ${[...new Set(socials)].join(", ")}]`;
  if (bookingHints.length) text += `\n[Booking-related links: ${[...new Set(bookingHints)].slice(0, 10).join(", ")}]`;
  const truncated = text.length > MAX_CHARS_PER_PAGE;
  return {
    page: { url: url.toString(), title, text: text.slice(0, MAX_CHARS_PER_PAGE), truncated },
    links,
  };
}

// Top-level pages that rarely hold facts about the business.
const SKIP_PAGE = /^\/(blog|news|posts?|articles?|cart|checkout|shop|store|login|log-in|sign-?in|account|privacy|terms|legal|careers|jobs|faq|gallery|photos|reviews|testimonials|search|tag|category|feed)\b/i;

/**
 * Lower is better; -1 means skip. Known page types (contact, pricing, booking...) come first.
 * Then any other top-level menu page such as /daycare, /cleanings or /drain-repair: industries name
 * their service pages differently, so the hint list alone misses them.
 */
function linkRank(url: URL): number {
  const path = url.pathname.toLowerCase();
  const hint = USEFUL_LINK_HINTS.findIndex((h) => path.includes(h));
  if (hint !== -1) return hint;
  const segments = path.split("/").filter(Boolean);
  if (segments.length === 1 && !SKIP_PAGE.test(path)) return USEFUL_LINK_HINTS.length;
  return -1;
}

/** Fetch a business homepage plus up to 3 of its most useful internal pages. */
export async function fetchSite(startUrl: string, onStep: StepReporter = () => {}): Promise<SiteSnapshot> {
  const normalized = /^https?:\/\//i.test(startUrl) ? startUrl : `https://${startUrl}`;
  const first = await assertPublicUrl(normalized);
  onStep(`Checking robots.txt on ${first.hostname}`);
  const robots = await loadRobots(first.origin);
  const skipped: SiteSnapshot["skipped"] = [];

  if (!robotsAllows(robots, first.pathname)) {
    throw new SiteFetchError("This site's robots.txt asks bots not to read this page, so it was skipped.");
  }

  onStep("Reading homepage");
  const home = await safeFetch(first.toString());
  if (!home.contentType.includes("html")) {
    throw new SiteFetchError("That URL didn't return a web page.");
  }
  const { page: homePage, links } = htmlToPage(home.url, home.body);
  const pages = [homePage];

  const seen = new Set([home.url.toString(), first.toString()]);
  const candidates = links
    .filter((l) => !seen.has(l.toString()) && !/\.(pdf|jpe?g|png|gif|webp|zip)$/i.test(l.pathname))
    .map((l, order) => ({ url: l, order, rank: linkRank(l) }))
    .filter((c) => c.rank !== -1)
    .sort((a, b) => a.rank - b.rank || a.order - b.order);
  onStep(
    candidates.length
      ? `Found ${new Set(candidates.map((c) => c.url.pathname)).size} candidate pages; reading up to ${MAX_EXTRA_PAGES}`
      : "No services, pricing or contact pages linked; using the homepage only",
  );

  for (const { url } of candidates) {
    if (pages.length > MAX_EXTRA_PAGES) break;
    const key = url.toString();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!robotsAllows(robots, url.pathname)) {
      skipped.push({ url: key, reason: "blocked by robots.txt" });
      onStep(`Skipped ${url.pathname} (robots.txt)`);
      continue;
    }
    try {
      onStep(`Reading ${url.pathname}`);
      const res = await safeFetch(key);
      if (!res.contentType.includes("html")) continue;
      pages.push(htmlToPage(res.url, res.body).page);
    } catch (err) {
      skipped.push({ url: key, reason: err instanceof Error ? err.message : "failed to load" });
      onStep(`Couldn’t load ${url.pathname}, moving on`);
    }
  }

  return { startUrl: home.url.toString(), pages, skipped };
}

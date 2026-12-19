import { timingSafeEqual } from "node:crypto";

/**
 * Spend protection for a public deployment. Every API route that calls Claude or Google runs this first.
 *
 * - DEMO_ACCESS_CODE: when set, requests must send the same code in the x-access-code header.
 * - DEMO_MAX_UNITS_PER_HOUR (default 30): per-visitor hourly budget, where one lead or one report
 *   is 1 unit and a search costs 1 unit per business. Applies in production only, so local dev and
 *   the eval scripts are never throttled.
 *
 * The rate limit lives in memory, so it resets when the server restarts and isn't shared between
 * instances. It's a backstop: the access code and a monthly spend limit in the Claude Console are the
 * real protection.
 */
const WINDOW_MS = 60 * 60 * 1000;
const usage = new Map<string, { windowStart: number; units: number }>();

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-nf-client-connection-ip") ||
    "unknown"
  );
}

function codeMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Returns an error Response to send back, or null when the request may go ahead. */
export function guard(request: Request, units: number): Response | null {
  const expected = process.env.DEMO_ACCESS_CODE;
  if (expected) {
    const given = request.headers.get("x-access-code") ?? "";
    if (!codeMatches(given, expected)) {
      return Response.json(
        { error: "This demo needs an access code to run live research. Enter it at the top of the page." },
        { status: 401 },
      );
    }
  }

  if (process.env.NODE_ENV === "production") {
    const max = Number(process.env.DEMO_MAX_UNITS_PER_HOUR ?? 30);
    const ip = clientIp(request);
    const now = Date.now();
    const entry = usage.get(ip);
    const current = entry && now - entry.windowStart < WINDOW_MS ? entry : { windowStart: now, units: 0 };
    if (current.units + units > max) {
      const minutes = Math.ceil((current.windowStart + WINDOW_MS - now) / 60_000);
      return Response.json(
        { error: `Demo limit reached (${max} leads or reports an hour). Try again in about ${minutes} minutes.` },
        { status: 429 },
      );
    }
    current.units += units;
    usage.set(ip, current);
    if (usage.size > 5000) usage.clear(); // keep memory bounded
  }
  return null;
}

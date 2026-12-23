import type { ResearchResult } from "./schema";
import type { OpportunityReport } from "./reportSchema";
import type { OutreachDraft } from "./outreach";
import type { ComparisonInput } from "./outreach";

/**
 * Pushes a researched lead into HubSpot: one company (matched by domain, so sending again updates it),
 * a contact when the site lists an email, and one note with the fit score, report and email draft.
 *
 * Auth is a HubSpot Service Key in HUBSPOT_ACCESS_TOKEN (Development > Keys > Service keys), with scopes:
 * crm.objects.companies.read/write, crm.objects.contacts.read/write, crm.schemas.companies.write.
 * (Notes need no scope of their own.) Plain fetch, no SDK: it's a handful of endpoints.
 */

const BASE = "https://api.hubapi.com";
const VERSION = "2026-09";

/** Custom company properties the agent fills in. Created on first use. */
const CUSTOM_PROPERTIES = [
  { name: "lead_agent_fit_score", label: "Lead agent: fit score", type: "number", fieldType: "number" },
  { name: "lead_agent_website_score", label: "Lead agent: website score (1-10)", type: "number", fieldType: "number" },
  { name: "lead_agent_fit_reason", label: "Lead agent: why it fits", type: "string", fieldType: "textarea" },
  { name: "lead_agent_category", label: "Lead agent: business category", type: "string", fieldType: "text" },
] as const;

export class HubSpotError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function hubspotConfigured(): boolean {
  return Boolean(process.env.HUBSPOT_ACCESS_TOKEN);
}

async function hs<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.HUBSPOT_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const detail = typeof data?.message === "string" ? data.message : text.slice(0, 300);
    throw new HubSpotError(`HubSpot ${method} ${path.split("?")[0]} failed (${res.status}): ${detail}`, res.status);
  }
  return data as T;
}

type HsObject = { id: string; properties?: Record<string, string | null> };

// --- custom properties (once per server instance) ---------------------------------------------

let propertiesReady: Promise<void> | null = null;

function ensureProperties(): Promise<void> {
  propertiesReady ??= (async () => {
    for (const p of CUSTOM_PROPERTIES) {
      try {
        await hs("POST", `/crm/properties/${VERSION}/companies`, { ...p, groupName: "companyinformation" });
      } catch (err) {
        // Already exists is fine; anything else is a real problem (usually a missing scope).
        if (!(err instanceof HubSpotError && (err.status === 409 || /already exists/i.test(err.message)))) {
          propertiesReady = null;
          throw err;
        }
      }
    }
  })();
  return propertiesReady;
}

// --- mapping -------------------------------------------------------------------------------

export function domainOf(website: string): string {
  try {
    return new URL(website).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return website.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].toLowerCase();
  }
}

const STATES: Record<string, string> = Object.fromEntries(
  (
    "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|" +
    "FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|" +
    "MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|" +
    "NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|" +
    "PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|" +
    "WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming"
  )
    .split("|")
    .flatMap((s) => [[s.slice(0, 2).toLowerCase(), s.slice(0, 2)], [s.slice(3).toLowerCase(), s.slice(0, 2)]]),
);

/** Pulls "City, ST 12345" out of a US-style address like "123 Main St, Denver, CO 80202, USA". */
export function splitAddress(address: string | null): { address?: string; city?: string; state?: string; zip?: string } {
  if (!address) return {};
  const parts = address.split(",").map((s) => s.trim()).filter((s) => s && !/^(usa|us|united states)$/i.test(s));
  const out: { address?: string; city?: string; state?: string; zip?: string } = {};
  const last = parts.at(-1) ?? "";
  const m = last.match(/^([A-Za-z. ]+?)\s+(\d{5}(?:-\d{4})?)$/);
  const state = m && STATES[m[1].replaceAll(".", "").toLowerCase()];
  if (m && state && parts.length >= 3) {
    out.state = state;
    out.zip = m[2];
    out.city = parts.at(-2);
    out.address = parts.slice(0, -2).join(", ");
  } else {
    out.address = address;
  }
  return out;
}

export function companyProperties(result: ResearchResult): Record<string, string> {
  const { lead, place } = result;
  const props: Record<string, string> = {
    name: lead.businessName,
    domain: domainOf(result.website),
    website: result.website,
    description: `${lead.businessCategory} (${lead.industry}). Researched by the lead agent.`,
    lead_agent_fit_score: String(lead.fitScore),
    lead_agent_website_score: String(lead.websiteQuality.score),
    lead_agent_fit_reason: lead.fitReason,
    lead_agent_category: lead.businessCategory,
  };
  const phone = lead.contact.phone ?? place?.phone;
  if (phone) props.phone = phone;
  for (const [k, v] of Object.entries(splitAddress(lead.streetAddress ?? place?.address ?? null))) {
    if (v) props[k] = v;
  }
  return props;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const lines = (s: string) => esc(s).replace(/\n/g, "<br>");

/** The note on the company record. HubSpot shows notes as rich text, so this is simple HTML. */
export function noteBody(input: {
  result: ResearchResult;
  report?: OpportunityReport | null;
  outreach?: OutreachDraft | null;
  comparison?: ComparisonInput | null;
}): string {
  const { lead, place } = input.result;
  const out: string[] = [];
  out.push(`<p><strong>Lead agent: fit score ${lead.fitScore}/100</strong> (confidence: ${lead.confidence})<br>${esc(lead.fitReason)}</p>`);

  const facts = [
    `Website: ${lead.websiteQuality.score}/10`,
    `Online booking: ${lead.onlineBooking.available ? "yes" : "no"}${lead.onlineBooking.method ? ` (${lead.onlineBooking.method})` : ""}`,
    `Prices listed: ${lead.services.filter((s) => s.price).length} of ${lead.services.length} services`,
  ];
  if (place?.rating != null) facts.push(`Google: ${place.rating} stars from ${place.reviewCount ?? 0} reviews`);
  out.push(`<p>${facts.map(esc).join("<br>")}</p>`);

  if (lead.opportunities.length) {
    out.push(`<p><strong>Opportunities</strong><br>${lead.opportunities.map((o) => `• ${esc(o)}`).join("<br>")}</p>`);
  }
  if (input.comparison && (input.comparison.behind.length || input.comparison.ahead.length)) {
    const c = input.comparison;
    const rows = [...c.behind.map((b) => `▼ ${esc(b)}`), ...c.ahead.map((a) => `▲ ${esc(a)}`)];
    out.push(`<p><strong>Compared with ${c.peerCount} other businesses in the search</strong><br>${rows.join("<br>")}</p>`);
  }
  if (input.report) {
    const r = input.report;
    const recs = r.recommendations
      .map((x) => `• ${esc(x.title)}: ${x.hoursSavedPerWeek.low}-${x.hoursSavedPerWeek.high} hrs/week, ~$${x.monthlyCostUsd.low}-${x.monthlyCostUsd.high}/mo`)
      .join("<br>");
    out.push(`<p><strong>AI Opportunity Report</strong><br>${esc(r.summary)}<br>${recs}</p>`);
  }
  if (input.outreach) {
    out.push(
      `<p><strong>Draft email (not sent; review before sending)</strong><br>Subject: ${esc(input.outreach.subject)}<br><br>${lines(input.outreach.body)}</p>`,
    );
  }
  return out.join("");
}

// --- sync ----------------------------------------------------------------------------------

export type HubSpotSyncResult = {
  companyId: string;
  contactId: string | null;
  noteId: string;
  createdCompany: boolean;
  url: string | null;
};

let portalId: string | null | undefined;

async function getPortalId(): Promise<string | null> {
  if (portalId !== undefined) return portalId;
  try {
    const info = await hs<{ portalId?: number }>("GET", "/account-info/v3/details");
    portalId = info.portalId ? String(info.portalId) : null;
  } catch {
    portalId = null; // the record link is a nicety; the sync still worked
  }
  return portalId;
}

async function findOne(objectType: "companies" | "contacts", propertyName: string, value: string): Promise<HsObject | null> {
  const found = await hs<{ results: HsObject[] }>("POST", `/crm/objects/${VERSION}/${objectType}/search`, {
    filterGroups: [{ filters: [{ propertyName, operator: "EQ", value }] }],
    properties: [propertyName],
    limit: 1,
  });
  return found.results[0] ?? null;
}

/** Updates a record, or returns null if it has been deleted in HubSpot. */
async function patchIfExists(objectType: "companies" | "notes", id: string, properties: Record<string, string>): Promise<HsObject | null> {
  try {
    return await hs<HsObject>("PATCH", `/crm/objects/${VERSION}/${objectType}/${id}`, { properties });
  } catch (err) {
    if (err instanceof HubSpotError && err.status === 404) return null;
    throw err;
  }
}

export async function syncLead(input: {
  result: ResearchResult;
  report?: OpportunityReport | null;
  outreach?: OutreachDraft | null;
  comparison?: ComparisonInput | null;
  /** From an earlier sync, so sending again updates the same records. Search lags a few seconds behind writes. */
  companyId?: string | null;
  noteId?: string | null;
}): Promise<HubSpotSyncResult> {
  await ensureProperties();
  const props = companyProperties(input.result);

  // Company: update the one with this domain, or create it.
  let company = input.companyId ? await patchIfExists("companies", input.companyId, props) : null;
  if (!company) {
    const found = await findOne("companies", "domain", props.domain);
    if (found) company = await patchIfExists("companies", found.id, props);
  }
  const createdCompany = !company;
  company ??= await hs<HsObject>("POST", `/crm/objects/${VERSION}/companies`, {
    properties: { ...props, lifecyclestage: "lead" },
    associations: [],
  });

  // Contact: only when the site lists an email. Often a shared inbox like info@, which is still the way in.
  let contactId: string | null = null;
  const email = input.result.lead.contact.email?.trim().toLowerCase();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const contact =
      (await findOne("contacts", "email", email)) ??
      (await hs<HsObject>("POST", `/crm/objects/${VERSION}/contacts`, {
        properties: { email, company: input.result.lead.businessName, lifecyclestage: "lead" },
        associations: [],
      }));
    contactId = contact.id;
    await hs("PUT", `/crm/objects/${VERSION}/contact/${contactId}/associations/default/company/${company.id}`);
  }

  // Note: the research, report and draft email in one place on the record.
  const body = noteBody(input);
  const noteProps = { hs_note_body: body, hs_timestamp: new Date().toISOString() };
  // Only reuse the note if the company was still there; otherwise it belongs to a deleted record.
  const oldNote = input.noteId && !createdCompany ? await patchIfExists("notes", input.noteId, noteProps) : null;
  let noteId = oldNote?.id ?? null;
  if (!noteId) {
    const associations = [
      { to: { id: company.id }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 190 }] },
      ...(contactId ? [{ to: { id: contactId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 202 }] }] : []),
    ];
    const note = await hs<HsObject>("POST", `/crm/objects/${VERSION}/notes`, {
      properties: noteProps,
      associations,
    });
    noteId = note.id;
  }

  const portal = await getPortalId();
  return {
    companyId: company.id,
    contactId,
    noteId,
    createdCompany,
    url: portal ? `https://app.hubspot.com/contacts/${portal}/record/0-2/${company.id}` : null,
  };
}

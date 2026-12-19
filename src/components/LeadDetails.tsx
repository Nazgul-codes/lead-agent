"use client";

import type { ResearchResult } from "@/lib/schema";
import { addToPipeline, leadKey, usePipelineState, STAGE_LABELS } from "@/lib/pipelineStore";
import { OpportunityReportSection } from "./OpportunityReport";
import { AgentLog } from "./AgentLog";

export function scoreColor(score: number) {
  if (score >= 70) return "bg-emerald-100 text-emerald-800 ring-emerald-300";
  if (score >= 40) return "bg-amber-100 text-amber-800 ring-amber-300";
  return "bg-slate-100 text-slate-700 ring-slate-300";
}

export function LeadDetails({ result }: { result: ResearchResult }) {
  const lead = result.lead;
  const saved = usePipelineState().items[leadKey(result)];
  return (
    <section className="space-y-6">
      <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">{lead.businessName}</h2>
          <p className="mt-1 text-slate-600">
            {lead.businessTypes.map((t) => t.replaceAll("_", " ")).join(" · ")}
            {lead.location ? ` — ${lead.location}` : ""}
          </p>
          {lead.streetAddress && <p className="text-sm text-slate-500">{lead.streetAddress}</p>}
          <p className="mt-3 text-slate-800">{lead.fitReason}</p>
          <div className="mt-4">
            {saved ? (
              <span className="rounded-full bg-teal-50 px-3 py-1 text-sm font-medium text-teal-800 ring-1 ring-teal-200">
                ✓ In pipeline · {STAGE_LABELS[saved.stage]}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => addToPipeline(result)}
                className="rounded-lg border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800 hover:bg-teal-50"
              >
                + Add to pipeline
              </button>
            )}
          </div>
        </div>
        <div className={`shrink-0 rounded-xl px-4 py-3 text-center ring-1 ${scoreColor(lead.fitScore)}`}>
          <div className="text-3xl font-bold">{lead.fitScore}</div>
          <div className="text-xs font-medium uppercase">fit score</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="Opportunities">
          <List items={lead.opportunities} empty="None found" />
        </Card>
        <Card title={`Website quality: ${lead.websiteQuality.score}/10`}>
          <List items={lead.websiteQuality.issues} empty="No issues noted" />
        </Card>
        <Card title="Services">
          {lead.services.length === 0 ? (
            <p className="text-slate-500">None listed</p>
          ) : (
            <ul className="space-y-1">
              {lead.services.map((s, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>{s.name}</span>
                  <span className="text-slate-500">{s.price ?? "—"}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-sm text-slate-500">Price tier: {lead.priceTier}</p>
        </Card>
        <Card title="Contact & booking">
          <dl className="space-y-1 text-sm">
            <Row label="Online booking" value={lead.onlineBooking.available ? "Yes" : "No"} />
            <Row label="How" value={lead.onlineBooking.method} />
            <Row label="Phone" value={lead.contact.phone} />
            <Row label="Email" value={lead.contact.email} />
          </dl>
          {lead.socialProfiles.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {lead.socialProfiles.map((p) => (
                <a
                  key={p.url}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full bg-teal-50 px-3 py-1 capitalize text-teal-800 ring-1 ring-teal-200 hover:bg-teal-100"
                >
                  {p.platform}
                </a>
              ))}
            </div>
          )}
        </Card>
      </div>

      <OpportunityReportSection result={result} />

      <details className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
        <summary className="cursor-pointer font-medium text-slate-800">
          Run details — {result.sources.length} page(s), ${result.usage.costUsd.toFixed(4)},{" "}
          {(result.usage.durationMs / 1000).toFixed(1)}s, confidence {lead.confidence}
        </summary>
        <ul className="mt-3 space-y-1">
          {result.sources.map((s) => (
            <li key={s.url}>
              Read:{" "}
              <a className="text-teal-700 underline" href={s.url} target="_blank" rel="noreferrer">
                {s.url}
              </a>
              {s.truncated && " (truncated)"}
            </li>
          ))}
          {result.skipped.map((s) => (
            <li key={s.url}>
              Skipped: {s.url} ({s.reason})
            </li>
          ))}
        </ul>
        {result.steps?.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 font-medium text-slate-800">Agent timeline</p>
            <AgentLog steps={result.steps} running={false} />
          </div>
        )}
        <p className="mt-3">
          Model {result.usage.model} · {result.usage.inputTokens.toLocaleString()} input /{" "}
          {result.usage.outputTokens.toLocaleString()} output tokens
        </p>
      </details>
    </section>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="mb-2 font-semibold text-slate-900">{title}</h3>
      <div className="text-slate-700">{children}</div>
    </div>
  );
}

function List({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-slate-500">{empty}</p>;
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-800">{value ?? "—"}</dd>
    </div>
  );
}

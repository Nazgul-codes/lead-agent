"use client";

import type { ResearchResult } from "@/lib/schema";
import type { MarketComparison } from "@/lib/compare";
import { MarketComparisonCard } from "./MarketComparison";
import { addToPipeline, leadKey, usePipelineState, STAGE_LABELS } from "@/lib/pipelineStore";
import { OpportunityReportSection } from "./OpportunityReport";
import { OutreachSection } from "./OutreachDraft";
import { AgentLog } from "./AgentLog";
import { ScoreRing } from "./Ui";
import { HubSpotButton } from "./HubSpotButton";

export function LeadDetails({ result, comparison }: { result: ResearchResult; comparison?: MarketComparison | null }) {
  const lead = result.lead;
  const saved = usePipelineState().items[leadKey(result)];
  // Live comparison while the search results are open; the saved snapshot once it's in the pipeline.
  const compared = comparison ?? saved?.comparison ?? null;
  const priced = lead.services.filter((s) => s.price).length;

  return (
    <section className="space-y-4">
      {/* Identity + score */}
      <div className="panel-live flex flex-wrap items-start gap-6 p-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip !text-cyan-200">{lead.industry}</span>
            <span className="chip">{lead.businessCategory}</span>
            <span className="chip">confidence · {lead.confidence}</span>
          </div>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white">{lead.businessName}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {lead.streetAddress ?? lead.location ?? "Location not listed"}
          </p>
          <p className="mt-4 leading-relaxed text-slate-300">{lead.fitReason}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {saved ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 font-mono text-xs text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                In pipeline · {STAGE_LABELS[saved.stage]}
              </span>
            ) : (
              <button type="button" onClick={() => addToPipeline(result, null, compared)} className="btn-ghost">
                + Add to pipeline
              </button>
            )}
            <HubSpotButton result={result} comparison={compared} />
          </div>
        </div>
        <ScoreRing score={lead.fitScore} size={112} label="fit score" />
      </div>

      {/* Telemetry cells */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Website" value={`${lead.websiteQuality.score}/10`} />
        <Stat
          label="Online booking"
          value={lead.onlineBooking.available ? "Yes" : "No"}
          tone={lead.onlineBooking.available ? "good" : "gap"}
        />
        <Stat label="Prices listed" value={`${priced}/${lead.services.length}`} tone={priced ? "good" : "gap"} />
        <Stat label="Price tier" value={lead.priceTier} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="Opportunities" accent>
          <List items={lead.opportunities} empty="None found" marker="◆" />
        </Card>
        <Card title="Website issues">
          <List items={lead.websiteQuality.issues} empty="No issues noted" marker="—" />
        </Card>
        <Card title="Services">
          {lead.services.length === 0 ? (
            <p className="text-slate-500">None listed</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {lead.services.map((s, i) => (
                <li key={i} className="flex justify-between gap-3 border-b border-dashed border-white/[0.06] pb-1.5 last:border-0">
                  <span className="text-slate-300">{s.name}</span>
                  <span className="max-w-[55%] text-right font-mono text-slate-400 [overflow-wrap:anywhere]">{s.price ?? "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Contact & booking">
          <dl className="space-y-2 text-sm">
            <Row label="Phone" value={lead.contact.phone} />
            <Row label="Email" value={lead.contact.email} />
            <Row label="Booking" value={lead.onlineBooking.method} />
          </dl>
          {lead.socialProfiles.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {lead.socialProfiles.map((p) => (
                <a
                  key={p.url}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="chip capitalize transition hover:border-cyan-400/40 hover:text-cyan-200"
                >
                  {p.platform} ↗
                </a>
              ))}
            </div>
          )}
        </Card>
      </div>

      {compared && <MarketComparisonCard comparison={compared} />}

      <OpportunityReportSection result={result} />
      <OutreachSection result={result} comparison={compared} />

      <details className="panel group text-sm text-slate-400">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3">
          <span className="label">Run details</span>
          <span className="font-mono text-xs">
            {result.sources.length} pages · ${result.usage.costUsd.toFixed(4)} ·{" "}
            {(result.usage.durationMs / 1000).toFixed(1)}s
            <span className="ml-2 inline-block transition group-open:rotate-90">›</span>
          </span>
        </summary>
        <div className="space-y-4 border-t border-white/[0.06] px-5 py-4">
          <ul className="space-y-1 font-mono text-xs">
            {result.sources.map((s) => (
              <li key={s.url} className="truncate">
                <span className="text-emerald-400/80">GET </span>
                <a className="text-slate-300 hover:text-cyan-300" href={s.url} target="_blank" rel="noreferrer">
                  {s.url}
                </a>
                {s.truncated && <span className="text-slate-500"> (truncated)</span>}
              </li>
            ))}
            {result.skipped.map((s) => (
              <li key={s.url} className="truncate text-slate-500">
                <span className="text-amber-400/80">SKIP </span>
                {s.url} ({s.reason})
              </li>
            ))}
          </ul>
          {result.steps?.length > 0 && <AgentLog steps={result.steps} running={false} title="agent.timeline" />}
          <p className="font-mono text-xs">
            {result.usage.model} · {result.usage.inputTokens.toLocaleString()} in /{" "}
            {result.usage.outputTokens.toLocaleString()} out tokens
          </p>
        </div>
      </details>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "gap" }) {
  const color = tone === "good" ? "text-emerald-300" : tone === "gap" ? "text-amber-300" : "text-slate-100";
  return (
    <div className="panel px-4 py-3">
      <div className="label !text-[10px]">{label}</div>
      <div className={`mt-1 font-mono text-lg font-semibold capitalize ${color}`}>{value}</div>
    </div>
  );
}

function Card({ title, children, accent }: { title: string; children: React.ReactNode; accent?: boolean }) {
  return (
    <div className={`${accent ? "panel-live" : "panel"} p-5`}>
      <h3 className={`label mb-3 ${accent ? "!text-cyan-300/90" : ""}`}>{title}</h3>
      <div className="text-slate-300">{children}</div>
    </div>
  );
}

function List({ items, empty, marker }: { items: string[]; empty: string; marker: string }) {
  if (items.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="space-y-2 text-sm leading-relaxed">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2.5">
          <span aria-hidden className="mt-0.5 shrink-0 font-mono text-[10px] text-cyan-400/70">
            {marker}
          </span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="label !text-[10px] pt-0.5">{label}</dt>
      <dd className="text-right text-slate-200">{value ?? <span className="text-slate-600">—</span>}</dd>
    </div>
  );
}

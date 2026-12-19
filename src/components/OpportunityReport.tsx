"use client";

import { postJson } from "@/lib/apiClient";
import { useEffect, useState } from "react";
import type { ResearchResult } from "@/lib/schema";
import type { ReportResult } from "@/lib/reportSchema";
import { leadKey, recordSpend, updateItem, usePipelineState } from "@/lib/pipelineStore";
import { Elapsed, ErrorNote } from "./Ui";

const TOOL_LABELS: Record<string, string> = {
  ai_phone_receptionist: "AI phone receptionist",
  booking_assistant: "Booking assistant",
  dm_and_messaging_assistant: "DM & messaging assistant",
  website_chat_assistant: "Website chat assistant",
  reminders_and_follow_up: "Reminders & follow-up",
  review_management: "Review management",
  social_content: "Social content",
  email_marketing: "Email marketing",
  admin_automation: "Admin automation",
  other: "Other",
};

const DIFFICULTY_STYLE = {
  easy: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  medium: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  hard: "border-rose-400/30 bg-rose-400/10 text-rose-200",
};

const range = (r: { low: number; high: number }, prefix = "") =>
  r.low === r.high ? `${prefix}${r.low}` : `${prefix}${r.low}–${prefix}${r.high}`;

export function OpportunityReportSection({ result }: { result: ResearchResult }) {
  const [loading, setLoading] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<ReportResult | null>(null);
  const key = leadKey(result);
  const saved = usePipelineState().items[key];
  // A report saved with the pipeline entry is shown without paying to regenerate it.
  const report = fresh ?? saved?.report ?? null;

  // If the lead is added to the pipeline after its report was written, save the report with it.
  useEffect(() => {
    if (saved && !saved.report && fresh) updateItem(key, { report: fresh });
  }, [saved, fresh, key]);

  function setReport(data: ReportResult) {
    setFresh(data);
    recordSpend("report", data.usage.costUsd);
    if (saved) updateItem(key, { report: data });
  }

  async function generate() {
    setLoading(true);
    setStartedAt(Date.now());
    setError(null);
    try {
      const res = await postJson("/api/report", { website: result.website, lead: result.lead, place: result.place });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Report failed");
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report failed");
    } finally {
      setLoading(false);
    }
  }

  if (!report) {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl border border-dashed border-cyan-400/30 bg-gradient-to-br from-cyan-400/[0.07] via-transparent to-violet-400/[0.07] p-6 ${
          loading ? "scanning" : ""
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <p className="label !text-cyan-300/90">AI Opportunity Report</p>
            <p className="mt-2 text-slate-300">
              Specific ways AI tools could save this business time, each backed by evidence from their site.
            </p>
            <p className="mt-1 font-mono text-xs text-slate-500">≈ $0.10–0.15 · about 45 seconds</p>
          </div>
          <button type="button" onClick={generate} disabled={loading} className="btn-primary">
            {loading ? (
              <>
                Analyzing <Elapsed since={startedAt} />
              </>
            ) : (
              <>Generate report →</>
            )}
          </button>
        </div>
        {error && (
          <div className="mt-4">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
      </div>
    );
  }

  return <ReportView report={report} businessName={result.lead.businessName} />;
}

function ReportView({ report: { report, usage }, businessName }: { report: ReportResult; businessName: string }) {
  const totalHours = report.recommendations.reduce(
    (t, r) => ({ low: t.low + r.hoursSavedPerWeek.low, high: t.high + r.hoursSavedPerWeek.high }),
    { low: 0, high: 0 },
  );

  return (
    <article className="print-report panel-live rise p-6 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/[0.08] pb-6">
        <div>
          <p className="label !text-cyan-300/90">AI Opportunity Report</p>
          <h3 className="mt-2 text-3xl font-semibold tracking-tight text-white">{businessName}</h3>
        </div>
        <div className="text-right">
          <div className="bg-gradient-to-r from-cyan-300 to-violet-300 bg-clip-text font-mono text-4xl font-semibold text-transparent tabular-nums">
            {range(totalHours)}
            <span className="ml-1 text-lg">hrs</span>
          </div>
          <div className="label mt-1 !text-[10px]">potential time saved / week</div>
        </div>
      </header>

      <p className="mt-6 text-lg leading-relaxed text-slate-300">{report.summary}</p>

      <ol className="mt-8 space-y-4">
        {report.recommendations.map((rec, i) => {
          const quick = i === report.quickWinIndex;
          return (
            <li
              key={i}
              className={`break-inside-avoid rounded-xl border p-5 ${
                quick ? "border-cyan-400/40 bg-cyan-400/[0.04]" : "border-white/[0.08] bg-black/20"
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm text-cyan-300/80">{String(i + 1).padStart(2, "0")}</span>
                <h4 className="text-lg font-semibold text-white">{rec.title}</h4>
                {quick && (
                  <span className="rounded-full bg-gradient-to-r from-cyan-300 to-violet-300 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-slate-950 uppercase">
                    Quick win
                  </span>
                )}
              </div>
              <div className="mt-4 rounded-lg border-l-2 border-cyan-400/50 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
                <span className="label mb-1 block !text-[10px]">What we saw</span>
                {rec.evidence}
              </div>
              <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="label mb-1 block !text-[10px]">Why it matters</span>
                  <p className="text-slate-300">{rec.problem}</p>
                </div>
                <div>
                  <span className="label mb-1 block !text-[10px]">What AI would do</span>
                  <p className="text-slate-300">{rec.solution}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="chip">{TOOL_LABELS[rec.toolType] ?? rec.toolType}</span>
                <span className="chip !text-cyan-200">~{range(rec.hoursSavedPerWeek)} hrs/week</span>
                <span className="chip">~{range(rec.monthlyCostUsd, "$")}/mo</span>
                <span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] capitalize ${DIFFICULTY_STYLE[rec.difficulty]}`}>
                  {rec.difficulty} setup
                </span>
              </div>
              {rec.toolExamples.length > 0 && (
                <p className="mt-3 font-mono text-xs text-slate-500">tools: {rec.toolExamples.join(" · ")}</p>
              )}
              <p className="mt-3 text-sm text-slate-200">
                <span className="mr-2 font-mono text-xs text-emerald-300">FIRST STEP →</span>
                {rec.firstStep}
              </p>
            </li>
          );
        })}
      </ol>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Box title="Already working well" items={report.alreadyDoingWell} marker="✓" markerClass="text-emerald-400" />
        <Box title="Questions to confirm" items={report.questionsForOwner} marker="?" markerClass="text-violet-300" />
      </div>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5 text-xs text-slate-500">
        <span>Based only on public website and Google listing information. Time and cost figures are estimates.</span>
        <span className="no-print flex items-center gap-3 font-mono">
          <span>
            ${usage.costUsd.toFixed(4)} · {(usage.durationMs / 1000).toFixed(1)}s
          </span>
          <button type="button" onClick={() => window.print()} className="btn-ghost">
            Print / save PDF
          </button>
        </span>
      </footer>
    </article>
  );
}

function Box({
  title,
  items,
  marker,
  markerClass,
}: {
  title: string;
  items: string[];
  marker: string;
  markerClass: string;
}) {
  return (
    <div className="break-inside-avoid rounded-xl border border-white/[0.08] bg-black/20 p-5">
      <h4 className="label mb-3">{title}</h4>
      <ul className="space-y-2 text-sm text-slate-300">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2.5">
            <span aria-hidden className={`shrink-0 font-mono ${markerClass}`}>
              {marker}
            </span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

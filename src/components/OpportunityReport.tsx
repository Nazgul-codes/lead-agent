"use client";

import { postJson } from "@/lib/apiClient";
import { useEffect, useState } from "react";
import type { ResearchResult } from "@/lib/schema";
import type { ReportResult } from "@/lib/reportSchema";
import { leadKey, recordSpend, updateItem, usePipelineState } from "@/lib/pipelineStore";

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
  easy: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  medium: "bg-amber-50 text-amber-800 ring-amber-200",
  hard: "bg-rose-50 text-rose-800 ring-rose-200",
};

const range = (r: { low: number; high: number }, prefix = "") =>
  r.low === r.high ? `${prefix}${r.low}` : `${prefix}${r.low}–${prefix}${r.high}`;

export function OpportunityReportSection({ result }: { result: ResearchResult }) {
  const [loading, setLoading] = useState(false);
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
      <div className="rounded-xl border border-dashed border-teal-300 bg-teal-50/50 p-5">
        <h3 className="font-semibold text-slate-900">AI Opportunity Report</h3>
        <p className="mt-1 text-sm text-slate-600">
          Specific ways AI tools could save this business time, each backed by evidence from their site. About
          $0.05–$0.15 per report.
        </p>
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="mt-3 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {loading ? "Writing report…" : "Generate report"}
        </button>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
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
    <article className="print-report rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">AI Opportunity Report</p>
          <h3 className="mt-1 text-2xl font-semibold text-slate-900">{businessName}</h3>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-teal-800">{range(totalHours)} hrs</div>
          <div className="text-xs text-slate-500">potential time saved per week</div>
        </div>
      </header>

      <p className="mt-4 text-slate-800">{report.summary}</p>

      <ol className="mt-6 space-y-4">
        {report.recommendations.map((rec, i) => (
          <li key={i} className="break-inside-avoid rounded-lg border border-slate-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                {i + 1}
              </span>
              <h4 className="font-semibold text-slate-900">{rec.title}</h4>
              {i === report.quickWinIndex && (
                <span className="rounded-full bg-teal-700 px-2 py-0.5 text-xs font-medium text-white">Quick win</span>
              )}
            </div>
            <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <span className="font-medium text-slate-900">What we saw: </span>
              {rec.evidence}
            </p>
            <p className="mt-2 text-sm text-slate-700">
              <span className="font-medium text-slate-900">Why it matters: </span>
              {rec.problem}
            </p>
            <p className="mt-2 text-sm text-slate-700">
              <span className="font-medium text-slate-900">What AI would do: </span>
              {rec.solution}
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <Chip>{TOOL_LABELS[rec.toolType] ?? rec.toolType}</Chip>
              <Chip>Saves ~{range(rec.hoursSavedPerWeek)} hrs/week</Chip>
              <Chip>~{range(rec.monthlyCostUsd, "$")}/month</Chip>
              <span className={`rounded-full px-2.5 py-1 capitalize ring-1 ${DIFFICULTY_STYLE[rec.difficulty]}`}>
                {rec.difficulty} setup
              </span>
            </div>
            {rec.toolExamples.length > 0 && (
              <p className="mt-2 text-xs text-slate-500">Tools like: {rec.toolExamples.join(", ")}</p>
            )}
            <p className="mt-2 text-sm text-slate-800">
              <span className="font-medium">First step: </span>
              {rec.firstStep}
            </p>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="break-inside-avoid">
          <h4 className="font-semibold text-slate-900">Already working well</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
            {report.alreadyDoingWell.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
        <div className="break-inside-avoid">
          <h4 className="font-semibold text-slate-900">Questions to confirm</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
            {report.questionsForOwner.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      </div>

      <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500">
        <span>
          Based only on public website and Google listing information. Time and cost figures are estimates.
        </span>
        <span className="no-print flex items-center gap-3">
          <span>
            ${usage.costUsd.toFixed(4)} · {(usage.durationMs / 1000).toFixed(1)}s
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
          >
            Print / save PDF
          </button>
        </span>
      </footer>
    </article>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700 ring-1 ring-slate-200">{children}</span>;
}

"use client";

import { resetSpend, usePipelineState } from "@/lib/pipelineStore";

/** Live telemetry strip: Claude spend and activity in this browser. */
export function CostMeter() {
  const { spend, items } = usePipelineState();
  const runs = spend.leads + spend.reports;
  const cells: [string, string][] = [
    ["Spend", `$${spend.costUsd.toFixed(2)}`],
    ["Leads", String(spend.leads)],
    ["Reports", String(spend.reports)],
    ["Avg / run", runs ? `$${(spend.costUsd / runs).toFixed(3)}` : "—"],
    ["Pipeline", String(Object.keys(items).length)],
  ];
  return (
    <div className="panel grid grid-cols-3 overflow-hidden sm:grid-cols-5 [&>div]:border-white/[0.06] sm:[&>div+div]:border-l">
      {cells.map(([label, value]) => (
        <div key={label} className={`px-4 py-3 ${label === "Avg / run" || label === "Pipeline" ? "hidden sm:block" : ""}`}>
          <div className="label !text-[10px]">{label}</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">{value}</div>
        </div>
      ))}
      {runs > 0 && (
        <button
          type="button"
          onClick={() => confirm("Reset the spend counter to $0?") && resetSpend()}
          className="col-span-full border-t border-white/[0.06] py-1 font-mono text-[10px] tracking-widest text-slate-500 uppercase hover:text-cyan-300"
        >
          reset counters
        </button>
      )}
    </div>
  );
}

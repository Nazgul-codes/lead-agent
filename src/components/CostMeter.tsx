"use client";

import { resetSpend, usePipelineState } from "@/lib/pipelineStore";

/** Running Claude spend in this browser: every lead and report adds to it. */
export function CostMeter() {
  const { spend } = usePipelineState();
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-right shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Claude spend</div>
      <div className="text-xl font-semibold text-slate-900">${spend.costUsd.toFixed(2)}</div>
      <div className="text-xs text-slate-500">
        {spend.leads} lead{spend.leads === 1 ? "" : "s"} · {spend.reports} report{spend.reports === 1 ? "" : "s"}
        {spend.leads + spend.reports > 0 && (
          <>
            {" · "}
            <span>${(spend.costUsd / (spend.leads + spend.reports)).toFixed(3)} avg</span>
            {" · "}
            <button
              type="button"
              onClick={() => confirm("Reset the spend counter to $0?") && resetSpend()}
              className="underline hover:text-slate-700"
            >
              reset
            </button>
          </>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { MarketSearch } from "@/components/MarketSearch";
import { SingleSite } from "@/components/SingleSite";
import { Pipeline } from "@/components/Pipeline";
import { CostMeter } from "@/components/CostMeter";
import { AccessCode } from "@/components/AccessCode";
import { usePipelineState } from "@/lib/pipelineStore";

const DEFAULT_OFFER = "Website refresh, online booking setup, and local marketing for small pet businesses";

type Mode = "market" | "single" | "pipeline";

export default function Home() {
  const [mode, setMode] = useState<Mode>("market");
  const [offer, setOffer] = useState(DEFAULT_OFFER);
  const pipelineCount = Object.keys(usePipelineState().items).length;

  const tabs: [Mode, string][] = [
    ["market", "Search a market"],
    ["single", "One website"],
    ["pipeline", `Pipeline${pipelineCount ? ` (${pipelineCount})` : ""}`],
  ];

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-12">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-sm font-medium uppercase tracking-wide text-teal-700">Lead Research Agent</p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-900">Find and research pet business leads</h1>
          <p className="mt-2 text-slate-600">
            Search a market or paste one website. The agent reads each business&apos;s site, scores it against what
            you sell, and shows where AI could save them time.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <AccessCode />
          <CostMeter />
        </div>
      </header>

      <div role="tablist" className="mb-5 inline-flex rounded-lg bg-slate-200 p-1 text-sm font-medium">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            className={`rounded-md px-4 py-1.5 ${mode === key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode !== "pipeline" && (
        <label className="mb-6 block max-w-3xl">
          <span className="text-sm font-medium text-slate-700">What you&apos;re selling</span>
          <textarea
            value={offer}
            onChange={(e) => setOffer(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-200"
          />
        </label>
      )}

      <div hidden={mode !== "market"} className="max-w-3xl">
        <MarketSearch offer={offer} />
      </div>
      <div hidden={mode !== "single"} className="max-w-3xl">
        <SingleSite offer={offer} />
      </div>
      <div hidden={mode !== "pipeline"}>
        <Pipeline />
      </div>
    </main>
  );
}

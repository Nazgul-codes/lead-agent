"use client";

import { useEffect, useState } from "react";
import { MarketSearch } from "@/components/MarketSearch";
import { SingleSite } from "@/components/SingleSite";
import { Pipeline } from "@/components/Pipeline";
import { CostMeter } from "@/components/CostMeter";
import { AccessCode } from "@/components/AccessCode";
import { useNow } from "@/components/Ui";
import { usePipelineState } from "@/lib/pipelineStore";
import { OFFER_KEY } from "@/lib/apiClient";

const DEFAULT_OFFER = "Website refresh, online booking setup, and local marketing for small businesses";

type Mode = "market" | "single" | "pipeline";

export default function Home() {
  const [mode, setMode] = useState<Mode>("market");
  const [offer, setOffer] = useState(DEFAULT_OFFER);
  // Outreach drafts (deep inside lead views) read the current offer from here.
  useEffect(() => localStorage.setItem(OFFER_KEY, offer), [offer]);
  const pipelineCount = Object.keys(usePipelineState().items).length;

  const tabs: [Mode, string, string][] = [
    ["market", "01", "Search a market"],
    ["single", "02", "One website"],
    ["pipeline", "03", `Pipeline${pipelineCount ? ` · ${pipelineCount}` : ""}`],
  ];

  return (
    <>
      <StatusBar />
      <main className="mx-auto w-full max-w-6xl px-5 pt-10 pb-20">
        <header className="mb-8 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="label !text-cyan-300/90">Lead Research Agent</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
              Research any market{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-violet-300 bg-clip-text text-transparent">
                in seconds.
              </span>
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-slate-400">
              Name a market or paste a website. The agent reads each business&apos;s site, scores it against what you
              sell, and finds where AI could save them time.
            </p>
          </div>
          <CostMeter />
        </header>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div role="tablist" className="panel inline-flex max-w-full gap-1 overflow-x-auto p-1">
            {tabs.map(([key, num, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={mode === key}
                onClick={() => setMode(key)}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition sm:px-4 ${
                  mode === key
                    ? "bg-gradient-to-b from-white/[0.12] to-white/[0.04] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_0_1px_rgba(34,211,238,0.35)]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span className={`hidden font-mono text-[10px] sm:inline ${mode === key ? "text-cyan-300" : "text-slate-600"}`}>
                  {num}
                </span>
                {label}
              </button>
            ))}
          </div>
          <AccessCode />
        </div>

        {mode !== "pipeline" && (
          <label className="panel mb-6 block max-w-4xl p-4">
            <span className="label">What you&apos;re selling</span>
            <textarea
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              rows={2}
              className="field mt-2 resize-none"
            />
          </label>
        )}

        <div hidden={mode !== "market"} className="max-w-4xl">
          <MarketSearch offer={offer} />
        </div>
        <div hidden={mode !== "single"} className="max-w-4xl">
          <SingleSite offer={offer} />
        </div>
        <div hidden={mode !== "pipeline"}>
          <Pipeline />
        </div>
      </main>
    </>
  );
}

/** Thin system bar across the top: agent status, model and a live UTC clock. */
function StatusBar() {
  const now = useNow();
  const time = now ? new Date(now).toISOString().slice(11, 19) : "--:--:--";
  return (
    <div className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#05070d]/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2 font-mono text-[11px] text-slate-500">
        <span className="flex items-center gap-2">
          <span className="live-dot" />
          <span className="text-slate-300">AGENT ONLINE</span>
          <span className="hidden sm:inline">· haiku-5-5 research · opus-5-5 reports · 3 workers</span>
        </span>
        <span className="tabular-nums">{time} UTC</span>
      </div>
    </div>
  );
}

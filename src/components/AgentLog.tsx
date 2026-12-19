"use client";

import { Elapsed } from "./Ui";

/**
 * The agent's run log, styled as a live terminal. While running, the last line is highlighted
 * and a cursor blinks after it.
 */
export function AgentLog({
  steps,
  running,
  startedAt,
  title = "agent.log",
}: {
  steps: { atMs?: number; message: string }[];
  running: boolean;
  startedAt?: number;
  title?: string;
}) {
  if (steps.length === 0 && !running) return null;
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-black/50">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2 font-mono text-[11px] text-slate-500">
        <span className="flex items-center gap-2">
          {running ? <span className="live-dot" /> : <span className="h-2 w-2 rounded-full bg-slate-600" />}
          {title}
        </span>
        {running && startedAt != null ? <Elapsed since={startedAt} /> : <span>{steps.length} steps</span>}
      </div>
      <ol className="space-y-1 px-4 py-3 font-mono text-xs leading-relaxed">
        {steps.map((s, i) => {
          const active = running && i === steps.length - 1;
          return (
            <li key={i} className={`rise flex gap-3 ${active ? "text-cyan-200" : "text-slate-400"}`}>
              <span className="w-12 shrink-0 text-right text-slate-600 tabular-nums">
                {s.atMs != null ? `${(s.atMs / 1000).toFixed(1)}s` : String(i + 1).padStart(2, "0")}
              </span>
              <span aria-hidden className={active ? "text-cyan-300" : "text-emerald-400/80"}>
                {active ? "›" : "✓"}
              </span>
              <span>
                {s.message}
                {active && <span className="cursor ml-1.5" />}
              </span>
            </li>
          );
        })}
        {running && steps.length === 0 && (
          <li className="flex gap-3 text-cyan-200">
            <span className="w-12 shrink-0 text-right text-slate-600">00</span>
            <span>›</span>
            <span>
              Starting agent
              <span className="cursor ml-1.5" />
            </span>
          </li>
        )}
      </ol>
    </div>
  );
}

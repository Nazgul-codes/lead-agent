"use client";

import { useEffect, useState } from "react";

/** Colour for a 0-100 fit score: strong leads glow green, medium amber, weak stay muted. */
export function scoreTone(score: number) {
  if (score >= 70) return { stroke: "#34d399", text: "text-emerald-300", glow: "rgba(52,211,153,0.45)" };
  if (score >= 40) return { stroke: "#fbbf24", text: "text-amber-300", glow: "rgba(251,191,36,0.35)" };
  return { stroke: "#64748b", text: "text-slate-400", glow: "rgba(100,116,139,0.2)" };
}

/** Circular gauge for a fit score. Animates from empty to the score when it first appears. */
export function ScoreRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(score));
    return () => cancelAnimationFrame(id);
  }, [score]);

  const stroke = Math.max(3, size / 14);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tone = scoreTone(score);
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size, filter: `drop-shadow(0 0 ${size / 6}px ${tone.glow})` }}
      role="img"
      aria-label={`Fit score ${score} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tone.stroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`font-mono font-semibold tabular-nums ${tone.text}`} style={{ fontSize: size * 0.32 }}>
          {score}
        </span>
        {label && <span className="label -mt-0.5 !text-[9px] !tracking-[0.15em]">{label}</span>}
      </div>
    </div>
  );
}

/** Ticks once a second; renders nothing on the server so the clock never mismatches. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the clock after mount
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Seconds since a start time, ticking while running. */
export function Elapsed({ since }: { since: number }) {
  const now = useNow(100);
  if (now == null) return null;
  return <span className="tabular-nums">{((now - since) / 1000).toFixed(1)}s</span>;
}

/** Section heading in console style: a small mono label with an optional right-hand readout. */
export function PanelHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3">
      <span className="label">{title}</span>
      {right && <span className="font-mono text-xs text-slate-400">{right}</span>}
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rise rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
      <span className="mr-2 font-mono text-rose-400">ERR</span>
      {children}
    </div>
  );
}

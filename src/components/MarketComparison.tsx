"use client";

import type { MarketComparison } from "@/lib/compare";

const yes = <span className="text-emerald-300">✓</span>;
const no = <span className="text-slate-600">—</span>;

/** How this lead compares with the other businesses from the same market search. */
export function MarketComparisonCard({ comparison }: { comparison: MarketComparison }) {
  const { rows, behind, ahead, peerCount } = comparison;
  return (
    <section className="panel p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="label !text-amber-300/90">Market comparison</p>
        <span className="font-mono text-[11px] text-slate-500">
          vs {peerCount} other {peerCount === 1 ? "business" : "businesses"} in this search · computed, not generated
        </span>
      </div>

      {(behind.length > 0 || ahead.length > 0) && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Side title="Behind the others" items={behind} tone="behind" empty="Not behind on anything we compare" />
          <Side title="Ahead of the others" items={ahead} tone="ahead" empty="No clear lead on anything we compare" />
        </div>
      )}

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="label !text-[10px] text-left">
              <th className="py-2 pr-3 font-normal">Business</th>
              <th className="px-3 py-2 text-right font-normal">Rating</th>
              <th className="px-3 py-2 text-right font-normal">Reviews</th>
              <th className="px-3 py-2 text-center font-normal">Books online</th>
              <th className="px-3 py-2 text-center font-normal">Prices</th>
              <th className="py-2 pl-3 text-right font-normal">Website</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[13px] tabular-nums">
            {rows.map((r) => (
              <tr
                key={r.name}
                className={`border-t border-white/[0.06] ${r.isTarget ? "bg-cyan-400/[0.06] text-white" : "text-slate-400"}`}
              >
                <td className="max-w-[220px] truncate py-2.5 pr-3 font-sans">
                  {r.isTarget && <span className="mr-2 text-cyan-300">›</span>}
                  {r.name}
                </td>
                <td className="px-3 py-2.5 text-right">{r.rating?.toFixed(1) ?? "—"}</td>
                <td className="px-3 py-2.5 text-right">{r.reviewCount?.toLocaleString() ?? "—"}</td>
                <td className="px-3 py-2.5 text-center">{r.onlineBooking ? yes : no}</td>
                <td className="px-3 py-2.5 text-center">{r.pricesListed ? yes : no}</td>
                <td className="py-2.5 pl-3 text-right">{r.websiteScore}/10</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Side({ title, items, tone, empty }: { title: string; items: string[]; tone: "behind" | "ahead"; empty: string }) {
  const color = tone === "behind" ? "border-amber-400/30 bg-amber-400/[0.05]" : "border-emerald-400/30 bg-emerald-400/[0.05]";
  const marker = tone === "behind" ? <span className="text-amber-300">▼</span> : <span className="text-emerald-300">▲</span>;
  return (
    <div className={`rounded-xl border p-4 ${color}`}>
      <p className="label">{title}</p>
      {items.length ? (
        <ul className="mt-2 space-y-1.5 text-sm text-slate-200">
          {items.map((s) => (
            <li key={s} className="flex gap-2">
              {marker}
              <span>{s}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate-500">{empty}</p>
      )}
    </div>
  );
}

"use client";

import { postJson } from "@/lib/apiClient";
import { useRef, useState } from "react";
import type { PlaceResult } from "@/lib/places";
import type { ResearchResult } from "@/lib/schema";
import { readNdjson, type SearchEvent } from "@/lib/searchEvents";
import { recordSpend } from "@/lib/pipelineStore";
import { LeadDetails } from "./LeadDetails";
import { compareToMarket } from "@/lib/compare";
import { Elapsed, ErrorNote, ScoreRing } from "./Ui";

type Row = {
  place: PlaceResult;
  status: "queued" | "researching" | "done" | "no_website" | "error";
  result?: ResearchResult;
  error?: string;
  latestStep?: string;
};

const EXAMPLES = ["hair salons in Austin, TX", "dentists in Denver, CO", "HVAC contractors in Phoenix, AZ"];

export function MarketSearch({ offer }: { offer: string }) {
  const [query, setQuery] = useState(EXAMPLES[0]);
  const [limit, setLimit] = useState(5);
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [totalCost, setTotalCost] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [merged, setMerged] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  function update(placeId: string, patch: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.place.placeId === placeId ? { ...r, ...patch } : r)));
  }

  function handle(event: SearchEvent) {
    switch (event.type) {
      case "found":
        setRows(event.places.map((place) => ({ place, status: "queued" })));
        setMerged(event.merged);
        break;
      case "researching":
        update(event.placeId, { status: "researching" });
        break;
      case "step":
        update(event.placeId, { latestStep: event.message });
        break;
      case "no_website":
        update(event.placeId, { status: "no_website" });
        break;
      case "done":
        update(event.placeId, { status: "done", result: event.result });
        recordSpend("lead", event.result.usage.costUsd);
        break;
      case "error":
        update(event.placeId, { status: "error", error: event.error });
        break;
      case "complete":
        setTotalCost(event.totalCostUsd);
        break;
    }
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setStartedAt(Date.now());
    setError(null);
    setRows([]);
    setTotalCost(null);
    setOpenId(null);
    setMerged(0);
    try {
      const res = await postJson("/api/search", { query, limit, offer }, controller.signal);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Search failed");
      }
      await readNdjson(res, handle);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setError(err instanceof Error ? err.message : "Search failed");
      }
    } finally {
      setRunning(false);
    }
  }

  const sorted = [...rows].sort((a, b) => sortKey(b) - sortKey(a));
  const doneCount = rows.filter((r) => r.status !== "queued" && r.status !== "researching").length;
  const progress = rows.length ? doneCount / rows.length : 0;

  return (
    <div className="space-y-6">
      <form onSubmit={search} className="panel-live space-y-3 p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-64 flex-1">
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-cyan-400/70">
              ›
            </span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Market to search"
              placeholder="business type in City, ST"
              required
              className="field !pl-8"
            />
          </div>
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            aria-label="Number of businesses"
            className="field !w-auto font-mono text-sm"
          >
            {[3, 5, 10].map((n) => (
              <option key={n} value={n} className="bg-slate-900">
                {n} businesses
              </option>
            ))}
          </select>
          <button type="submit" disabled={running} className="btn-primary">
            {running ? "Researching…" : "Find leads"}
            {!running && <span aria-hidden>→</span>}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="label !text-[10px]">Try</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setQuery(ex)}
              className="chip transition hover:border-cyan-400/40 hover:text-cyan-200"
            >
              {ex}
            </button>
          ))}
          <span className="ml-auto font-mono text-[11px] text-slate-500">≈ $0.002 per business</span>
        </div>
      </form>

      {error && <ErrorNote>{error}</ErrorNote>}

      {rows.length > 0 && (
        <div className="panel overflow-hidden">
          <div className="border-b border-white/[0.06] px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-slate-400">
              <span className="flex items-center gap-2">
                {running ? <span className="live-dot" /> : <span className="h-2 w-2 rounded-full bg-emerald-400" />}
                <span className="text-slate-200">
                  {doneCount}/{rows.length}
                </span>{" "}
                researched
                {running && (
                  <>
                    {" · "}
                    <Elapsed since={startedAt} />
                  </>
                )}
              </span>
              <span>
                {merged > 0 && `${merged} duplicate location${merged > 1 ? "s" : ""} merged · `}
                {totalCost != null && <span className="text-cyan-300">${totalCost.toFixed(4)}</span>}
              </span>
            </div>
            <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-[width] duration-500"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          </div>
          <ul className="divide-y divide-white/[0.05]">
            {sorted.map((row) => {
              const open = openId === row.place.placeId;
              return (
                <li key={row.place.placeId} className="rise">
                  <button
                    type="button"
                    disabled={row.status !== "done"}
                    onClick={() => setOpenId(open ? null : row.place.placeId)}
                    aria-expanded={open}
                    className={`flex w-full items-center gap-4 px-5 py-4 text-left transition enabled:hover:bg-white/[0.03] ${
                      row.status === "researching" ? "scanning" : ""
                    } ${open ? "bg-white/[0.03]" : ""}`}
                  >
                    <Badge row={row} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-slate-100">{row.place.name}</span>
                        {row.result && (
                          <span className="chip hidden shrink-0 sm:inline">{row.result.lead.businessCategory}</span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-sm text-slate-500">
                        {row.place.rating != null && (
                          <span className="text-amber-300/80">
                            ★ {row.place.rating} <span className="text-slate-500">({row.place.reviewCount ?? 0})</span> ·{" "}
                          </span>
                        )}
                        {row.place.address}
                      </div>
                      {row.status === "done" && row.result && (
                        <div className="mt-1.5 line-clamp-2 text-sm text-slate-300">{row.result.lead.fitReason}</div>
                      )}
                      {row.status === "researching" && row.latestStep && (
                        <div className="mt-1.5 font-mono text-xs text-cyan-300">
                          › {row.latestStep}
                          <span className="cursor ml-1.5" />
                        </div>
                      )}
                      {row.status === "error" && <div className="mt-1.5 text-sm text-rose-300">{row.error}</div>}
                      {row.status === "no_website" && (
                        <div className="mt-1.5 text-sm text-slate-400">
                          No website on Google{row.place.phone ? ` · ${row.place.phone}` : ""}. That gap may itself be
                          a lead.
                        </div>
                      )}
                    </div>
                    {row.status === "done" && (
                      <span aria-hidden className={`font-mono text-slate-500 transition ${open ? "rotate-90" : ""}`}>
                        ›
                      </span>
                    )}
                  </button>
                  {open && row.result && (
                    <div className="border-t border-white/[0.05] bg-black/20 px-5 py-5">
                      <LeadDetails
                        result={row.result}
                        comparison={compareToMarket(
                          row.result,
                          rows.filter((r) => r !== row && r.status === "done" && r.result).map((r) => r.result!),
                        )}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function sortKey(row: Row) {
  if (row.status === "done" && row.result) return row.result.lead.fitScore;
  if (row.status === "no_website") return -1;
  if (row.status === "error") return -3;
  return -2;
}

function Badge({ row }: { row: Row }) {
  if (row.status === "done" && row.result) return <ScoreRing score={row.result.lead.fitScore} size={52} />;
  const base =
    "flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border font-mono text-[9px] tracking-wider uppercase";
  if (row.status === "researching") {
    return (
      <span className={`${base} relative border-cyan-400/40 text-cyan-300`}>
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-cyan-300" />
        read
      </span>
    );
  }
  if (row.status === "no_website") return <span className={`${base} border-white/10 text-slate-500`}>no site</span>;
  if (row.status === "error") return <span className={`${base} border-rose-500/40 text-rose-300`}>fail</span>;
  return <span className={`${base} border-dashed border-white/15 text-slate-600`}>queue</span>;
}

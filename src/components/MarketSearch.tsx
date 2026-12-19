"use client";

import { postJson } from "@/lib/apiClient";
import { useRef, useState } from "react";
import type { PlaceResult } from "@/lib/places";
import type { ResearchResult } from "@/lib/schema";
import { readNdjson, type SearchEvent } from "@/lib/searchEvents";
import { recordSpend } from "@/lib/pipelineStore";
import { LeadDetails, scoreColor } from "./LeadDetails";

type Row = {
  place: PlaceResult;
  status: "queued" | "researching" | "done" | "no_website" | "error";
  result?: ResearchResult;
  error?: string;
  latestStep?: string;
};

export function MarketSearch({ offer }: { offer: string }) {
  const [query, setQuery] = useState("dog groomers in Columbus, OH");
  const [limit, setLimit] = useState(5);
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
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

  return (
    <div className="space-y-6">
      <form onSubmit={search} className="flex flex-wrap gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Market to search"
          required
          className="min-w-64 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-200"
        />
        <select
          value={limit}
          onChange={(e) => setLimit(Number(e.target.value))}
          aria-label="Number of businesses"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
        >
          {[3, 5, 10].map((n) => (
            <option key={n} value={n}>
              {n} businesses
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={running}
          className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {running ? "Researching…" : "Find leads"}
        </button>
      </form>
      <p className="-mt-3 text-sm text-slate-500">
        Each researched business costs about $0.03–$0.10 in Claude usage, depending on how many pages its site has. Businesses without a website are listed but not
        researched.
      </p>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {error}
        </div>
      )}

      {rows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 text-sm text-slate-600">
            <span>
              {doneCount} of {rows.length} checked
            </span>
            <span>
              {merged > 0 && `${merged} duplicate location${merged > 1 ? "s" : ""} merged · `}
              {totalCost != null && `Search cost $${totalCost.toFixed(4)}`}
            </span>
          </div>
          <ul className="divide-y divide-slate-100">
            {sorted.map((row) => (
              <li key={row.place.placeId}>
                <button
                  type="button"
                  disabled={row.status !== "done"}
                  onClick={() => setOpenId(openId === row.place.placeId ? null : row.place.placeId)}
                  className="flex w-full items-center gap-4 px-5 py-3 text-left enabled:hover:bg-slate-50"
                >
                  <Badge row={row} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-slate-900">{row.place.name}</div>
                    <div className="truncate text-sm text-slate-500">
                      {row.place.rating != null && `★ ${row.place.rating} (${row.place.reviewCount ?? 0}) · `}
                      {row.place.address}
                    </div>
                    {row.status === "done" && row.result && (
                      <div className="mt-1 line-clamp-2 text-sm text-slate-700">{row.result.lead.fitReason}</div>
                    )}
                    {row.status === "researching" && row.latestStep && (
                      <div className="mt-1 font-mono text-xs text-teal-800">● {row.latestStep}</div>
                    )}
                    {row.status === "error" && <div className="mt-1 text-sm text-red-700">{row.error}</div>}
                    {row.status === "no_website" && (
                      <div className="mt-1 text-sm text-slate-600">
                        No website on Google{row.place.phone ? ` · ${row.place.phone}` : ""}. That gap may itself be a
                        lead.
                      </div>
                    )}
                  </div>
                </button>
                {openId === row.place.placeId && row.result && (
                  <div className="bg-slate-50 px-5 py-5">
                    <LeadDetails result={row.result} />
                  </div>
                )}
              </li>
            ))}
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
  const base = "flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-center ring-1";
  if (row.status === "done" && row.result) {
    return (
      <span className={`${base} text-lg font-bold ${scoreColor(row.result.lead.fitScore)}`}>
        {row.result.lead.fitScore}
      </span>
    );
  }
  if (row.status === "researching") {
    return (
      <span className={`${base} animate-pulse bg-teal-50 text-xs text-teal-800 ring-teal-200`}>reading</span>
    );
  }
  if (row.status === "no_website") {
    return <span className={`${base} bg-slate-50 text-xs text-slate-600 ring-slate-200`}>no site</span>;
  }
  if (row.status === "error") {
    return <span className={`${base} bg-red-50 text-xs text-red-700 ring-red-200`}>failed</span>;
  }
  return <span className={`${base} bg-white text-xs text-slate-400 ring-slate-200`}>queued</span>;
}

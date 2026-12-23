"use client";

import { useSyncExternalStore } from "react";
import type { ResearchResult } from "./schema";
import type { ReportResult } from "./reportSchema";
import type { OutreachResult } from "./outreach";
import type { MarketComparison } from "./compare";

/**
 * Pipeline + spend tracking, saved in the browser (localStorage).
 * No server database needed, so the deployed demo works with zero setup.
 */

export const STAGES = ["new", "contacted", "replied", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABELS: Record<Stage, string> = {
  new: "New",
  contacted: "Contacted",
  replied: "Replied",
  won: "Won",
  lost: "Lost",
};

export type PipelineItem = {
  key: string;
  result: ResearchResult;
  report: ReportResult | null;
  /** Latest outreach email draft (subject and body as the user last edited them). */
  outreach?: OutreachResult | null;
  /** Snapshot of how the lead compared with the rest of its market search, taken when it was saved. */
  comparison?: MarketComparison | null;
  /** Where this lead lives in HubSpot after "Send to HubSpot". */
  hubspot?: { companyId: string; contactId: string | null; noteId: string; url: string | null; syncedAt: number } | null;
  stage: Stage;
  notes: string;
  addedAt: number;
  updatedAt: number;
};

export type Spend = { leads: number; reports: number; costUsd: number };

type State = { items: Record<string, PipelineItem>; spend: Spend };

const STORAGE_KEY = "lead-agent:v1";
const EMPTY: State = { items: {}, spend: { leads: 0, reports: 0, costUsd: 0 } };

let cache: State | null = null;
const listeners = new Set<() => void>();

function read(): State {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    cache = raw ? migrate({ ...EMPTY, ...JSON.parse(raw) }) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache!;
}

/** Leads saved before the app went multi-industry had businessTypes instead of industry/businessCategory. */
function migrate(state: State): State {
  for (const item of Object.values(state.items)) {
    const lead = item.result.lead as typeof item.result.lead & { businessTypes?: string[] };
    if (lead.businessCategory === undefined) {
      lead.businessCategory = (lead.businessTypes ?? []).map((t) => t.replaceAll("_", " ")).join(", ") || "Business";
      lead.industry = "Pet services";
      delete lead.businessTypes;
    }
  }
  return state;
}

function write(next: State) {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: keep in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePipelineState(): State {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** One pipeline entry per website. */
export function leadKey(result: ResearchResult): string {
  try {
    return new URL(result.website).hostname.replace(/^www\./, "");
  } catch {
    return result.website;
  }
}

export function addToPipeline(result: ResearchResult, report?: ReportResult | null, comparison?: MarketComparison | null) {
  const state = read();
  const key = leadKey(result);
  const existing = state.items[key];
  const now = Date.now();
  write({
    ...state,
    items: {
      ...state.items,
      [key]: existing
        ? { ...existing, result, report: report ?? existing.report, comparison: comparison ?? existing.comparison, updatedAt: now }
        : { key, result, report: report ?? null, comparison: comparison ?? null, stage: "new", notes: "", addedAt: now, updatedAt: now },
    },
  });
}

export function updateItem(key: string, patch: Partial<Pick<PipelineItem, "stage" | "notes" | "report" | "outreach" | "hubspot">>) {
  const state = read();
  const item = state.items[key];
  if (!item) return;
  write({ ...state, items: { ...state.items, [key]: { ...item, ...patch, updatedAt: Date.now() } } });
}

export function removeItem(key: string) {
  const state = read();
  const items = { ...state.items };
  delete items[key];
  write({ ...state, items });
}

/** Adds to the spend meter. Outreach drafts add cost only; they aren't counted as leads or reports. */
export function recordSpend(kind: "lead" | "report" | "outreach", costUsd: number) {
  const state = read();
  write({
    ...state,
    spend: {
      leads: state.spend.leads + (kind === "lead" ? 1 : 0),
      reports: state.spend.reports + (kind === "report" ? 1 : 0),
      costUsd: state.spend.costUsd + costUsd,
    },
  });
}

export function resetSpend() {
  write({ ...read(), spend: EMPTY.spend });
}

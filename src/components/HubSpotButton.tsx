"use client";

import { useEffect, useState } from "react";
import type { ResearchResult } from "@/lib/schema";
import type { MarketComparison } from "@/lib/compare";
import { postJson } from "@/lib/apiClient";
import { addToPipeline, leadKey, updateItem, usePipelineState } from "@/lib/pipelineStore";

let configuredCheck: Promise<boolean> | null = null;
function hubspotConfigured(): Promise<boolean> {
  configuredCheck ??= fetch("/api/hubspot")
    .then((r) => r.json())
    .then((d: { configured?: boolean }) => Boolean(d.configured))
    .catch(() => false);
  return configuredCheck;
}

/**
 * Sends the lead, its report and its email draft to HubSpot as a company + note.
 * Saving to the pipeline comes with it, since that's where the report and draft are kept.
 */
export function HubSpotButton({ result, comparison }: { result: ResearchResult; comparison: MarketComparison | null }) {
  const key = leadKey(result);
  const saved = usePipelineState().items[key];
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    hubspotConfigured().then((c) => live && setConfigured(c));
    return () => {
      live = false;
    };
  }, []);

  if (!configured) return null;
  const synced = saved?.hubspot ?? null;

  async function send() {
    setSending(true);
    setError(null);
    if (!saved) addToPipeline(result, null, comparison);
    try {
      const res = await postJson("/api/hubspot", {
        lead: result.lead,
        website: result.website,
        place: result.place,
        report: saved?.report?.report ?? null,
        outreach: saved?.outreach?.draft ?? null,
        comparison: comparison ? { peerCount: comparison.peerCount, behind: comparison.behind, ahead: comparison.ahead } : null,
        companyId: synced?.companyId ?? null,
        noteId: synced?.noteId ?? null,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HubSpot sync failed (${res.status})`);
      updateItem(key, {
        hubspot: { companyId: data.companyId, contactId: data.contactId, noteId: data.noteId, url: data.url, syncedAt: Date.now() },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "HubSpot sync failed.");
    } finally {
      setSending(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {synced && (
        <span className="inline-flex items-center gap-2 rounded-full border border-orange-400/30 bg-orange-400/10 px-3 py-1 font-mono text-xs text-orange-200">
          <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
          In HubSpot
          {synced.url && (
            <a href={synced.url} target="_blank" rel="noreferrer" className="underline decoration-orange-300/40 hover:text-white">
              open ↗
            </a>
          )}
        </span>
      )}
      <button type="button" onClick={send} disabled={sending} className="btn-ghost" title="Company, contact and a note with the score, report and draft email">
        {sending ? "Sending…" : synced ? "↻ Update in HubSpot" : "→ Send to HubSpot"}
      </button>
      {error && <span className="basis-full text-xs text-rose-300">{error}</span>}
    </span>
  );
}

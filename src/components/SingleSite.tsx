"use client";

import { postJson } from "@/lib/apiClient";
import { useState } from "react";
import type { ResearchResult } from "@/lib/schema";
import { readNdjson } from "@/lib/searchEvents";
import { recordSpend } from "@/lib/pipelineStore";
import { LeadDetails } from "./LeadDetails";
import { AgentLog } from "./AgentLog";
import { ErrorNote } from "./Ui";

export function SingleSite({ offer }: { offer: string }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<{ message: string }[]>([]);
  const [result, setResult] = useState<ResearchResult | null>(null);

  async function research(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setStartedAt(Date.now());
    setError(null);
    setResult(null);
    setSteps([]);
    try {
      const res = await postJson("/api/research", { url, offer });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Request failed");
      }
      await readNdjson(res, (event) => {
        if (event.type === "step") setSteps((s) => [...s, { message: event.message }]);
        if (event.type === "error") setError(event.error);
        if (event.type === "done") {
          setResult(event.result);
          recordSpend("lead", event.result.usage.costUsd);
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={research} className="panel-live flex flex-wrap gap-3 p-4">
        <div className="relative min-w-64 flex-1">
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-cyan-400/70">
            ›
          </span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="any-business-website.com"
            aria-label="Business website"
            required
            className="field !pl-8 font-mono text-sm"
          />
        </div>
        <button type="submit" disabled={loading} className="btn-primary">
          {loading ? "Researching…" : "Research lead"}
          {!loading && <span aria-hidden>→</span>}
        </button>
      </form>
      {(loading || (steps.length > 0 && !result)) && <AgentLog steps={steps} running={loading} startedAt={startedAt} />}
      {error && <ErrorNote>{error}</ErrorNote>}
      {result && (
        <div className="rise">
          <LeadDetails result={result} />
        </div>
      )}
    </div>
  );
}

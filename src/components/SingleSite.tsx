"use client";

import { postJson } from "@/lib/apiClient";
import { useState } from "react";
import type { ResearchResult } from "@/lib/schema";
import { readNdjson } from "@/lib/searchEvents";
import { recordSpend } from "@/lib/pipelineStore";
import { LeadDetails } from "./LeadDetails";
import { AgentLog } from "./AgentLog";

export function SingleSite({ offer }: { offer: string }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<{ message: string }[]>([]);
  const [result, setResult] = useState<ResearchResult | null>(null);

  async function research(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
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
      <form onSubmit={research} className="flex gap-3">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="example-dog-grooming.com"
          aria-label="Business website"
          required
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-200"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white hover:bg-teal-800 disabled:opacity-60"
        >
          {loading ? "Researching…" : "Research lead"}
        </button>
      </form>
      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="mb-3 text-sm font-medium text-slate-800">Agent working…</p>
          <AgentLog steps={steps} running />
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {error}
        </div>
      )}
      {result && <LeadDetails result={result} />}
    </div>
  );
}

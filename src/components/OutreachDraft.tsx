"use client";

import { useEffect, useState } from "react";
import { getStored, OFFER_KEY, postJson, SENDER_KEY } from "@/lib/apiClient";
import type { ResearchResult } from "@/lib/schema";
import type { OutreachResult } from "@/lib/outreach";
import type { MarketComparison } from "@/lib/compare";
import { leadKey, recordSpend, updateItem, usePipelineState } from "@/lib/pipelineStore";
import { Elapsed, ErrorNote } from "./Ui";

/** Writes a first cold email from the lead's facts. It only drafts: the user reviews, edits and sends it themselves. */
export function OutreachSection({ result, comparison }: { result: ResearchResult; comparison?: MarketComparison | null }) {
  const key = leadKey(result);
  const saved = usePipelineState().items[key];
  const [fresh, setFresh] = useState<OutreachResult | null>(null);
  const draft = fresh ?? saved?.outreach ?? null;

  // Lead views only render client-side (after a search or from the saved pipeline), so localStorage is available.
  const [sender, setSender] = useState(() => getStored(SENDER_KEY));
  const [loading, setLoading] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // If the lead is added to the pipeline after the email was drafted, save the draft with it.
  useEffect(() => {
    if (saved && !saved.outreach && fresh) updateItem(key, { outreach: fresh });
  }, [saved, fresh, key]);

  function save(next: OutreachResult) {
    setFresh(next);
    if (saved) updateItem(key, { outreach: next });
  }

  async function generate() {
    setLoading(true);
    setStartedAt(Date.now());
    setError(null);
    localStorage.setItem(SENDER_KEY, sender.trim());
    try {
      const res = await postJson("/api/outreach", {
        lead: result.lead,
        place: result.place,
        report: saved?.report?.report ?? null,
        comparison: comparison ? { peerCount: comparison.peerCount, behind: comparison.behind, ahead: comparison.ahead } : null,
        offer: getStored(OFFER_KEY),
        senderName: sender,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Drafting failed");
      recordSpend("outreach", data.usage.costUsd);
      save(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Drafting failed");
    } finally {
      setLoading(false);
    }
  }

  const senderField = (
    <label className="block">
      <span className="label">Sign as</span>
      <input
        value={sender}
        onChange={(e) => setSender(e.target.value)}
        placeholder="Your name"
        maxLength={80}
        className="field mt-1.5 w-48 py-2 text-sm"
      />
    </label>
  );

  if (!draft) {
    return (
      <div className={`panel relative overflow-hidden p-6 ${loading ? "scanning" : ""}`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="label !text-violet-300/90">Outreach email</p>
            <p className="mt-2 text-slate-300">
              A short first email that opens with something true about this business and ties it to what you sell.
            </p>
            <p className="mt-1 font-mono text-xs text-slate-500">≈ $0.02 · about 10 seconds · you send it, not the agent</p>
          </div>
          <div className="flex items-end gap-3">
            {senderField}
            <button type="button" onClick={generate} disabled={loading} className="btn-primary">
              {loading ? (
                <>
                  Drafting <Elapsed since={startedAt} />
                </>
              ) : (
                <>Draft email →</>
              )}
            </button>
          </div>
        </div>
        {error && (
          <div className="mt-4">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
      </div>
    );
  }

  return (
    <DraftView
      draft={draft}
      email={result.lead.contact.email}
      onChange={save}
      onRedraft={generate}
      loading={loading}
      startedAt={startedAt}
      error={error}
      senderField={senderField}
    />
  );
}

function DraftView({
  draft,
  email,
  onChange,
  onRedraft,
  loading,
  startedAt,
  error,
  senderField,
}: {
  draft: OutreachResult;
  email: string | null;
  onChange: (next: OutreachResult) => void;
  onRedraft: () => void;
  loading: boolean;
  startedAt: number;
  error: string | null;
  senderField: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const { subject, body, factsUsed } = draft.draft;
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  const edit = (patch: Partial<OutreachResult["draft"]>) => onChange({ ...draft, draft: { ...draft.draft, ...patch } });

  async function copy() {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section className={`panel-live rise relative overflow-hidden p-6 ${loading ? "scanning" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="label !text-violet-300/90">Outreach email</p>
        <span className="font-mono text-[11px] text-slate-500">
          {words} words · ${draft.usage.costUsd.toFixed(3)} · {(draft.usage.durationMs / 1000).toFixed(1)}s
        </span>
      </div>

      <label className="mt-4 block">
        <span className="label">Subject</span>
        <input value={subject} onChange={(e) => edit({ subject: e.target.value })} className="field mt-1.5 w-full" />
      </label>
      <label className="mt-4 block">
        <span className="label">Body</span>
        <textarea
          value={body}
          onChange={(e) => edit({ body: e.target.value })}
          rows={Math.min(16, body.split("\n").length + 3)}
          className="field mt-1.5 w-full resize-y leading-relaxed"
        />
      </label>

      {factsUsed.length > 0 && (
        <div className="mt-4">
          <p className="label">Based on</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {factsUsed.map((f) => (
              <li key={f} className="chip max-w-full !normal-case">
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-white/[0.06] pt-5">
        {senderField}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onRedraft} disabled={loading} className="btn-ghost">
            {loading ? (
              <>
                Redrafting <Elapsed since={startedAt} />
              </>
            ) : (
              "Redraft"
            )}
          </button>
          {email && (
            <a
              className="btn-ghost"
              href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
            >
              Open in email app ↗
            </a>
          )}
          <button type="button" onClick={copy} className="btn-primary">
            {copied ? "Copied ✓" : "Copy email"}
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">Review before sending. The agent never sends email on its own.</p>
      {error && (
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";
import {
  STAGES,
  STAGE_LABELS,
  removeItem,
  updateItem,
  usePipelineState,
  type PipelineItem,
  type Stage,
} from "@/lib/pipelineStore";
import { LeadDetails, scoreColor } from "./LeadDetails";

export function Pipeline() {
  const { items } = usePipelineState();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const all = Object.values(items);
  const open = openKey ? items[openKey] : null;

  if (all.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
        No leads saved yet. Research a business, then click <strong>+ Add to pipeline</strong>.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {STAGES.map((stage) => {
          const column = all
            .filter((i) => i.stage === stage)
            .sort((a, b) => b.result.lead.fitScore - a.result.lead.fitScore);
          return (
            <section key={stage} aria-label={STAGE_LABELS[stage]} className="rounded-xl bg-slate-100 p-3">
              <h3 className="mb-2 flex justify-between text-sm font-semibold text-slate-700">
                {STAGE_LABELS[stage]}
                <span className="text-slate-400">{column.length}</span>
              </h3>
              <ul className="space-y-2">
                {column.map((item) => (
                  <PipelineCard
                    key={item.key}
                    item={item}
                    selected={item.key === openKey}
                    onOpen={() => setOpenKey(item.key === openKey ? null : item.key)}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {open && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Stage</span>
              <select
                value={open.stage}
                onChange={(e) => updateItem(open.key, { stage: e.target.value as Stage })}
                className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Remove ${open.result.lead.businessName} from the pipeline?`)) {
                  removeItem(open.key);
                  setOpenKey(null);
                }
              }}
              className="rounded-lg px-3 py-2 text-sm text-red-700 hover:bg-red-50"
            >
              Remove
            </button>
          </div>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Notes</span>
            <textarea
              value={open.notes}
              onChange={(e) => updateItem(open.key, { notes: e.target.value })}
              rows={3}
              placeholder="Called Tuesday, owner interested in booking setup…"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
            />
          </label>
          <LeadDetails result={open.result} />
        </div>
      )}
    </div>
  );
}

function PipelineCard({ item, selected, onOpen }: { item: PipelineItem; selected: boolean; onOpen: () => void }) {
  const stageIndex = STAGES.indexOf(item.stage);
  const move = (delta: number) => updateItem(item.key, { stage: STAGES[stageIndex + delta] });
  return (
    <li className={`rounded-lg bg-white p-3 shadow-sm ring-1 ${selected ? "ring-teal-500" : "ring-slate-200"}`}>
      <button type="button" onClick={onOpen} className="flex w-full items-start gap-2 text-left">
        <span className={`rounded-md px-1.5 py-0.5 text-sm font-bold ring-1 ${scoreColor(item.result.lead.fitScore)}`}>
          {item.result.lead.fitScore}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-900">{item.result.lead.businessName}</span>
          <span className="block truncate text-xs text-slate-500">
            {item.result.lead.location ?? ""}
            {item.report ? " · report ready" : ""}
          </span>
        </span>
      </button>
      {item.notes && <p className="mt-2 line-clamp-2 text-xs text-slate-600">{item.notes}</p>}
      <div className="mt-2 flex justify-between text-xs">
        <button
          type="button"
          disabled={stageIndex === 0}
          onClick={() => move(-1)}
          aria-label={`Move ${item.result.lead.businessName} back a stage`}
          className="rounded px-2 py-0.5 text-slate-600 enabled:hover:bg-slate-100 disabled:opacity-30"
        >
          ←
        </button>
        <button
          type="button"
          disabled={stageIndex === STAGES.length - 1}
          onClick={() => move(1)}
          aria-label={`Move ${item.result.lead.businessName} forward a stage`}
          className="rounded px-2 py-0.5 text-slate-600 enabled:hover:bg-slate-100 disabled:opacity-30"
        >
          →
        </button>
      </div>
    </li>
  );
}

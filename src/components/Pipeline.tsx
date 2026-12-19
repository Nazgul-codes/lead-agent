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
import { LeadDetails } from "./LeadDetails";
import { ScoreRing } from "./Ui";

const STAGE_DOT: Record<Stage, string> = {
  new: "bg-cyan-400",
  contacted: "bg-sky-400",
  replied: "bg-violet-400",
  won: "bg-emerald-400",
  lost: "bg-slate-500",
};

export function Pipeline() {
  const { items } = usePipelineState();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const all = Object.values(items);
  const open = openKey ? items[openKey] : null;

  if (all.length === 0) {
    return (
      <div className="panel border-dashed p-10 text-center text-slate-400">
        <p className="label mb-2">Pipeline empty</p>
        Research a business, then click <span className="text-cyan-300">+ Add to pipeline</span>.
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
            <section key={stage} aria-label={STAGE_LABELS[stage]} className="panel p-3">
              <h3 className="mb-3 flex items-center justify-between px-1">
                <span className="flex items-center gap-2">
                  <span className={`h-1.5 w-1.5 rounded-full ${STAGE_DOT[stage]}`} />
                  <span className="label">{STAGE_LABELS[stage]}</span>
                </span>
                <span className="font-mono text-xs text-slate-500">{column.length}</span>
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
        <div className="rise space-y-4">
          <div className="panel flex flex-wrap items-end gap-4 p-4">
            <label className="block">
              <span className="label">Stage</span>
              <select
                value={open.stage}
                onChange={(e) => updateItem(open.key, { stage: e.target.value as Stage })}
                className="field mt-2 !w-auto font-mono text-sm"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s} className="bg-slate-900">
                    {STAGE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-64 flex-1">
              <span className="label">Notes</span>
              <textarea
                value={open.notes}
                onChange={(e) => updateItem(open.key, { notes: e.target.value })}
                rows={1}
                placeholder="Called Tuesday, owner interested in booking setup…"
                className="field mt-2 resize-y"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Remove ${open.result.lead.businessName} from the pipeline?`)) {
                  removeItem(open.key);
                  setOpenKey(null);
                }
              }}
              className="btn-ghost !border-rose-500/30 !text-rose-300 hover:!bg-rose-500/10"
            >
              Remove
            </button>
          </div>
          <LeadDetails result={open.result} />
        </div>
      )}
    </div>
  );
}

function PipelineCard({ item, selected, onOpen }: { item: PipelineItem; selected: boolean; onOpen: () => void }) {
  const stageIndex = STAGES.indexOf(item.stage);
  const move = (delta: number) => updateItem(item.key, { stage: STAGES[stageIndex + delta] });
  const lead = item.result.lead;
  return (
    <li
      className={`rounded-xl border bg-black/30 p-3 transition ${
        selected ? "border-cyan-400/50 shadow-[0_0_20px_-6px_rgba(34,211,238,0.5)]" : "border-white/[0.07] hover:border-white/15"
      }`}
    >
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-2.5 text-left">
        <ScoreRing score={lead.fitScore} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-100">{lead.businessName}</span>
          <span className="block truncate font-mono text-[10px] text-slate-500">
            {lead.businessCategory}
            {item.report ? " · report ✓" : ""}
          </span>
        </span>
      </button>
      {item.notes && <p className="mt-2 line-clamp-2 text-xs text-slate-400">{item.notes}</p>}
      <div className="mt-2 flex justify-between font-mono text-xs">
        <button
          type="button"
          disabled={stageIndex === 0}
          onClick={() => move(-1)}
          aria-label={`Move ${lead.businessName} back a stage`}
          className="rounded-md px-2 py-0.5 text-slate-500 enabled:hover:bg-white/5 enabled:hover:text-cyan-300 disabled:opacity-20"
        >
          ←
        </button>
        <button
          type="button"
          disabled={stageIndex === STAGES.length - 1}
          onClick={() => move(1)}
          aria-label={`Move ${lead.businessName} forward a stage`}
          className="rounded-md px-2 py-0.5 text-slate-500 enabled:hover:bg-white/5 enabled:hover:text-cyan-300 disabled:opacity-20"
        >
          →
        </button>
      </div>
    </li>
  );
}

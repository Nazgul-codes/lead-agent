/** Step-by-step log of what the agent did. The last step pulses while the agent is still working. */
export function AgentLog({
  steps,
  running,
}: {
  steps: { atMs?: number; message: string }[];
  running: boolean;
}) {
  if (steps.length === 0) return null;
  return (
    <ol className="space-y-1.5 font-mono text-xs">
      {steps.map((s, i) => {
        const active = running && i === steps.length - 1;
        return (
          <li key={i} className={`flex gap-2 ${active ? "text-teal-800" : "text-slate-600"}`}>
            <span aria-hidden className={active ? "animate-pulse" : ""}>
              {active ? "●" : "✓"}
            </span>
            {s.atMs != null && <span className="w-12 shrink-0 text-slate-400">{(s.atMs / 1000).toFixed(1)}s</span>}
            <span>{s.message}</span>
          </li>
        );
      })}
    </ol>
  );
}

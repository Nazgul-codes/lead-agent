// Fact-accuracy eval for the lead research agent.
//
// Runs every case in evals/cases.json through the app's real /api/research endpoint
// (the dev server must be running), grades the extracted facts against
// evals/answer-key.json, and writes per-case results you can re-open later.
//
// Usage:
//   node scripts/run-eval.mjs                      # full pass: 20 cases x 2 reps (~$2.60)
//   node scripts/run-eval.mjs --only black-dog,purrr --reps 1
//   node scripts/run-eval.mjs --label v1           # results go to .claude/hillclimb/lead-facts/v1
//   node scripts/run-eval.mjs --report-only        # re-print the summary, no API calls
//
// Re-running the same label resumes: finished (case, rep) pairs are skipped.
import { readFile, writeFile, appendFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]);
    return acc;
  }, []),
);
const LABEL = args.label ?? "baseline";
const REPS = Number(args.reps ?? 2);
const BASE = args.base ?? "http://localhost:3100";
const CONCURRENCY = 3;
const CASE_TIMEOUT_MS = 180_000;
const MAX_ATTEMPTS = 3;

const FLOW_DIR = ".claude/hillclimb/lead-facts";
const OUT = `${FLOW_DIR}/${LABEL}`;
const FIELDS = ["phone", "email", "booking", "prices", "address", "city", "type"];
const FIELD_LABELS = {
  phone: "Phone",
  email: "Email",
  booking: "Online booking",
  prices: "Prices listed",
  address: "Street address",
  city: "City",
  type: "Business type",
};

const cases = JSON.parse(await readFile("evals/cases.json", "utf8"));
const key = JSON.parse(await readFile("evals/answer-key.json", "utf8")).cases;
const only = typeof args.only === "string" ? new Set(args.only.split(",")) : null;
const selected = cases.filter((c) => !only || only.has(c.id));

await mkdir(`${OUT}/traces`, { recursive: true });
await writeFile(
  `${FLOW_DIR}/_state.json`,
  JSON.stringify(
    {
      metrics: [
        { id: "facts", label: "Facts correct", kind: "float", scale: 1 },
        ...FIELDS.map((id) => ({ id, label: FIELD_LABELS[id], kind: "binary" })),
      ],
      perf_fields: [
        { id: "cost_usd", label: "Cost", unit: "$" },
        { id: "latency_s", label: "Latency", unit: "s" },
        { id: "fit_score", label: "Fit score" },
      ],
    },
    null,
    2,
  ),
);

// ---------- grading ----------
const digits = (s) => {
  const d = String(s ?? "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
};
const normEmail = (s) => String(s ?? "").toLowerCase().trim();
// Street directions and suffixes compare in short form: "Southeast Division Street" = "SE Division St".
const STREET_WORDS = { north: "n", south: "s", east: "e", west: "w", northeast: "ne", northwest: "nw", southeast: "se", southwest: "sw", street: "st", avenue: "ave", road: "rd", boulevard: "blvd", drive: "dr", lane: "ln", highway: "hwy" };
const norm = (s) =>
  String(s ?? "").toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ").trim()
    .split(" ").map((w) => STREET_WORDS[w] ?? w).join(" ");

const TYPE_KEYWORDS = {
  groomer: ["groom"],
  trainer: ["train"],
  boarding: ["board", "kennel", "hotel", "resort", "lodging"],
  daycare: ["daycare", "day care", "day camp"],
  walker_or_sitter: ["walk", "sitt"],
};

/** Returns { grade: {field: 0|1, facts}, explanation: {field: why} }. Skipped fields are left out. */
export function gradeLead(lead, expected) {
  const grade = {};
  const explanation = {};
  const check = (field, pass, got, want) => {
    grade[field] = pass ? 1 : 0;
    explanation[field] = `${pass ? "PASS" : "FAIL"} - got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`;
  };

  if (expected.phone !== "skip") {
    const got = lead.contact.phone;
    const pass = expected.phone === null ? !got : expected.phone.includes(digits(got));
    check("phone", pass, got, expected.phone ?? "none");
  }
  if (expected.email !== "skip") {
    const got = lead.contact.email;
    const pass = expected.email === null ? !got : expected.email.includes(normEmail(got));
    check("email", pass, got, expected.email ?? "none");
  }
  if (expected.onlineBooking !== "skip") {
    const got = lead.onlineBooking.available;
    check("booking", got === expected.onlineBooking, got, expected.onlineBooking);
  }
  if (expected.pricesListed !== "skip") {
    const got = lead.services.some((s) => s.price && /\d/.test(s.price));
    check("prices", got === expected.pricesListed, got, expected.pricesListed);
  }
  if (expected.street !== "skip") {
    const got = lead.streetAddress;
    const pass = expected.street === null ? !got : expected.street.some((s) => norm(got).includes(norm(s)));
    check("address", pass, got, expected.street ?? "none");
  }
  if (expected.city !== "skip") {
    const got = [lead.location, lead.streetAddress].filter(Boolean).join(" | ");
    check("city", expected.city.some((c) => norm(got).includes(norm(c))), got, expected.city);
  }
  if (expected.type !== "skip") {
    // The agent now describes the business in its own words (any industry), so match by keyword.
    const words = TYPE_KEYWORDS[expected.type] ?? [expected.type];
    const got = `${lead.industry} | ${lead.businessCategory}`;
    check("type", words.some((w) => got.toLowerCase().includes(w)), got, expected.type);
  }

  const graded = FIELDS.filter((f) => f in grade);
  grade.facts = graded.length ? graded.reduce((t, f) => t + grade[f], 0) / graded.length : 0;
  return { grade, explanation };
}

// ---------- running ----------
async function readJsonl(path) {
  if (!existsSync(path)) return [];
  return (await readFile(path, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

async function researchOnce(website) {
  const res = await fetch(`${BASE}/api/research`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: website }),
    signal: AbortSignal.timeout(CASE_TIMEOUT_MS),
  });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}: ${await res.text()}`), { cls: "harness" });
  const text = await res.text();
  const events = text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const done = events.find((e) => e.type === "done");
  if (done) return done.result;
  const err = events.find((e) => e.type === "error");
  const message = err?.error ?? "no result";
  const cls = /rate limit/i.test(message) ? "rate_limit" : /declined/i.test(message) ? "refusal" : "app_error";
  throw Object.assign(new Error(message), { cls });
}

async function runCase(c, rep) {
  const started = Date.now();
  let attempt = 0;
  for (;;) {
    attempt++;
    try {
      const result = await researchOnce(c.website);
      const { grade, explanation } = gradeLead(result.lead, key[c.id]);
      const row = {
        prompt_id: c.id,
        prompt: c.website,
        tags: [c.type, ...c.tags.filter((t) => t !== c.type)],
        status: "ok",
        model: result.usage.model,
        usage: { input_tokens: result.usage.inputTokens, output_tokens: result.usage.outputTokens },
        cost_usd: result.usage.costUsd,
        latency_s: Math.round((Date.now() - started) / 100) / 10,
        fit_score: result.lead.fitScore,
        retries: attempt - 1,
        grade,
        explanation,
        meta: { rep, confidence: result.lead.confidence, pages: result.sources.map((s) => s.url) },
      };
      await writeFile(
        `${OUT}/traces/${c.id}_rep${rep}.json`,
        JSON.stringify(
          [
            { role: "user", content: `Research ${c.website}` },
            ...result.steps.map((s) => ({ role: "tool_call", name: "agent_step", content: s.message })),
            { role: "assistant", content: JSON.stringify(result.lead, null, 2) },
          ],
          null,
          2,
        ),
      );
      await appendFile(`${OUT}/results.jsonl`, JSON.stringify(row) + "\n");
      return row;
    } catch (err) {
      const cls = err.name === "TimeoutError" ? "timeout" : (err.cls ?? "harness");
      await appendFile(
        `${OUT}/errors.jsonl`,
        JSON.stringify({ prompt_id: c.id, rep, attempt, class: cls, error: String(err.message).slice(0, 300) }) + "\n",
      );
      const retryable = cls === "rate_limit" || cls === "harness";
      if (!retryable || attempt >= MAX_ATTEMPTS) {
        console.log(`  ✗ ${c.id} rep ${rep}: ${cls} - ${String(err.message).slice(0, 120)}`);
        return null;
      }
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}

// --regrade: re-score saved runs against the current answer key (no API calls).
if (args.regrade) {
  const saved = await readJsonl(`${OUT}/results.jsonl`);
  const regraded = [];
  for (const row of saved) {
    const trace = JSON.parse(await readFile(`${OUT}/traces/${row.prompt_id}_rep${row.meta.rep}.json`, "utf8"));
    const lead = JSON.parse(trace.at(-1).content);
    regraded.push({ ...row, ...gradeLead(lead, key[row.prompt_id]) });
  }
  await writeFile(`${OUT}/results.jsonl`, regraded.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`Re-graded ${regraded.length} saved runs against the current answer key.`);
} else if (!args["report-only"]) {
  const done = new Set((await readJsonl(`${OUT}/results.jsonl`)).map((r) => `${r.prompt_id}#${r.meta.rep}`));
  const queue = [];
  for (const c of selected) for (let rep = 0; rep < REPS; rep++) if (!done.has(`${c.id}#${rep}`)) queue.push([c, rep]);
  console.log(`Running ${queue.length} case-runs (${selected.length} cases x ${REPS} reps, ${done.size} already done) -> ${OUT}`);
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const row = await runCase(...job);
        if (row) {
          const fails = FIELDS.filter((f) => row.grade[f] === 0);
          console.log(
            `  ${row.grade.facts === 1 ? "✓" : "•"} ${row.prompt_id} rep ${row.meta.rep}: ${Math.round(row.grade.facts * 100)}%` +
              (fails.length ? ` (missed: ${fails.join(", ")})` : "") +
              ` · $${row.cost_usd.toFixed(3)} · ${row.latency_s}s`,
          );
        }
      }
    }),
  );
}

// ---------- summary ----------
const rows = (await readJsonl(`${OUT}/results.jsonl`)).filter((r) => !only || only.has(r.prompt_id));
const errors = (await readJsonl(`${OUT}/errors.jsonl`)).filter((e) => !only || only.has(e.prompt_id));
if (!rows.length) {
  console.log("No results yet.");
  process.exit(0);
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const facts = rows.map((r) => r.grade.facts);
const m = mean(facts);
const sd = Math.sqrt(mean(facts.map((x) => (x - m) ** 2)));
const ci = (1.96 * sd) / Math.sqrt(facts.length);

console.log(`\n=== ${LABEL}: ${rows.length} runs over ${new Set(rows.map((r) => r.prompt_id)).size} businesses ===`);
console.log(`Facts correct: ${(m * 100).toFixed(1)}% (±${(ci * 100).toFixed(1)} pts, 95% CI)`);
for (const f of FIELDS) {
  const graded = rows.filter((r) => f in r.grade);
  if (!graded.length) continue;
  const ok = graded.filter((r) => r.grade[f] === 1).length;
  console.log(`  ${FIELD_LABELS[f].padEnd(15)} ${ok}/${graded.length} (${Math.round((ok / graded.length) * 100)}%)`);
}
const byCase = Object.groupBy(rows, (r) => r.prompt_id);
const spreads = Object.values(byCase)
  .filter((rs) => rs.length > 1)
  .map((rs) => Math.max(...rs.map((r) => r.fit_score)) - Math.min(...rs.map((r) => r.fit_score)));
if (spreads.length) {
  console.log(
    `Fit-score consistency: average spread ${mean(spreads).toFixed(1)} points between runs (max ${Math.max(...spreads)})`,
  );
}
const cost = rows.reduce((t, r) => t + r.cost_usd, 0);
console.log(`Cost: $${cost.toFixed(2)} ($${(cost / rows.length).toFixed(3)}/run) · median latency ${[...rows.map((r) => r.latency_s)].sort((a, b) => a - b)[Math.floor(rows.length / 2)]}s`);
const failedRuns = new Set(errors.map((e) => `${e.prompt_id}#${e.rep}`));
const unresolved = [...failedRuns].filter((k) => !rows.some((r) => `${r.prompt_id}#${r.meta.rep}` === k));
if (unresolved.length) console.log(`Not scored (errors): ${unresolved.join(", ")}`);

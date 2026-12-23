# Lead Research Agent: Roadmap

An AI agent that finds small pet businesses, researches their websites, scores them as leads,
and shows each one where AI tools could save them time.

Demo market: pet businesses (groomers, trainers, boarding, daycare, sitters).

## Milestone 1: Research one website (done)
- Paste a URL → fetch homepage + up to 3 useful pages (follows robots.txt, blocks private addresses).
- Claude extracts structured lead data: services and prices, booking, contact, street address,
  social profiles, website quality, opportunities, 0-100 fit score with evidence.
- Run details: pages read, cost, time, tokens.
- First real test (Black Dog Grooming, Columbus): all checked facts correct, about $0.03 a lead.

## Milestone 2: Search → scored lead list (done)
- Type a market ("dog groomers in Columbus, OH") → Google Places API (New) Text Search.
- Request only needed fields to stay in the cheapest pricing tier.
- Research each business, then rank by fit score.
- Streams progress live; businesses with no website are listed, not researched.
- First real run: 5 Columbus groomers in 23s for $0.35 (~$0.07/lead).
- Known gap: multi-location businesses show once per location (merge by website later).

## Milestone 3: AI Opportunity Report (done)
- For any lead, generate a one-page report of 3-5 specific AI/automation recommendations.
- Each recommendation: evidence from the site, the problem, the AI tool or agent type,
  estimated hours saved per week, difficulty (easy/medium/hard), rough monthly cost.
- Must be evidence-based: no generic "add a chatbot" without a reason on the page.
- Framed honestly: based on public info only; includes questions to ask the owner.
- Printable / shareable layout suitable to hand to the business owner.
- First real run (Black Dog Grooming): 4 recommendations, 34s, $0.08; every quote checked against the site.
  One overstated count ("five places" vs 3) led to a stricter quoting rule in the prompt.

## Milestone 4: Live agent view, pipeline, and evals (done)
- Done: live agent steps (streamed), pipeline board (saved in the browser), cost meter, duplicate-location merge.
- Evals: 20 real businesses (evals/cases.json), hand-checked answer key (evals/answer-key.md), runner scripts/run-eval.mjs.
- Fact accuracy: baseline 97.1% → v1 99.2% after two site-reader fixes (20 businesses × 2 runs).
- Report quality (judge: Sonnet 5.5): baseline 95.9% -> v1 96.3%; specific 94.5% -> 99%, evidence ~89% (next target).
- Online-booking rule aligned (request forms count); last fact miss fixed.
- Live step-by-step view of the agent working.
- Pipeline board: New → Contacted → Replied → Won, with notes.
- Eval set of ~20 hand-checked businesses:
  - Fact accuracy for extracted fields.
  - Rubric scoring for recommendations (specific, evidence-backed, realistic).
  - Fit-score consistency across repeated runs (noted: same site scored 58, then 50).
- Cost meter across runs.

## Milestone 5: Ship it (in progress)
- Done: portfolio README with architecture diagram and the 'what broke' write-up; demo video script (docs/DEMO-SCRIPT.md); spend protection for a public demo (access code + per-visitor hourly limit, tested on a production build).
- Done: GitHub repo, Vercel deploy with access code and hourly limit, README with evals.
- Demo video: recorded with `scripts/record-demo.mjs` (drives the real app in Edge, captions, cuts the waits).

## Milestone 6: Any industry, new look, cheaper, outreach, comparison (done)
- Multi-industry: free-text industry + category, industry-neutral prompts and page picking, 40+ booking platforms.
- Redesign: dark live-console UI (status bar, telemetry strip, score gauges, streaming log, live topographic background).
- Model swap: lead research on Claude Haiku 5.5 after the fact eval scored 100% (vs 99.2% on Opus) at ~1/40th the cost.
- Outreach email drafts: grounded first email per lead (Opus 5.5), 20/20 on a judge + code eval after fixing judge leniency.
- Market comparison: each lead vs the rest of its search, computed in code (15 unit tests) and used by outreach drafts; 19/20 on the outreach eval with comparisons.
- HubSpot sync: company + contact + note through the 2026-09 CRM API, custom fit-score fields, no duplicates on re-send (tested on a live account).

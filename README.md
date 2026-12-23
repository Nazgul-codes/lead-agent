# Lead Research Agent

**An AI agent that finds small local businesses, reads their websites, scores them as sales leads,
and writes each one a short report on where AI tools could save them time.**

Type a market like *"dentists in Denver, CO"* or *"HVAC contractors in Phoenix, AZ"*. The agent finds the businesses on Google Maps,
reads each website the way a careful salesperson would, pulls out the facts that matter (services,
prices, booking, contact details), and ranks the businesses by how good a fit they are for your offer.
For any lead, it can write a one-page **AI Opportunity Report** you could hand to the owner.

Works for **any industry**: the agent classifies each business in its own words (e.g. "Family dentist",
"HVAC contractor", "Dog groomer") and recognises 40+ booking and reservation platforms across salons,
restaurants, health, home services and more.

**Live demo:** [lead-agent-liard-seven.vercel.app](https://lead-agent-liard-seven.vercel.app/).
Running live research needs an access code (to protect API spend); ask me for one.

> **Measured, not just demoed:** 100% fact accuracy across 20 real businesses × 2 runs on Claude Haiku 5.5,
> after an eval showed it could replace Opus for research at **~1/40th the cost** ($0.0013 per lead).
> 96.3% report quality from a separate judge model. See [Evals](#evals).

<!-- Screenshot / GIF: docs/demo.gif -->

## What it does

| Feature | Details |
|---|---|
| **Market search** | Google Places API (New) finds businesses; multi-location chains are merged by website |
| **Website research** | Reads the homepage plus up to 3 of the most useful pages (contact, pricing, booking...) |
| **Structured lead** | Business type, services and prices, price tier, online booking, phone, email, address, social profiles, website issues |
| **Fit score** | 0-100 with written reasons and evidence, so you can see *why* a lead ranks high |
| **AI Opportunity Report** | 3-5 evidence-backed recommendations, hours saved per week, monthly cost, difficulty, first step, questions for the owner. Printable. |
| **Live agent view** | Each step streams to the UI as it happens ("Reading /pricing", "Scored 80/100") |
| **Market comparison** | Each lead vs the rest of its search: rating, reviews, online booking, listed prices, website score, plus plain "behind" and "ahead" statements. Computed in code, saved with pipeline leads. |
| **Outreach email** | A first cold email that opens with a true detail from the business's own site and ties it to your offer. Editable, copy or open in your mail app. The agent drafts; you send. |
| **Pipeline** | New → Contacted → Replied → Won/Lost board with notes, saved in the browser |
| **HubSpot sync** | Sends a lead to HubSpot as a company, a contact (when the site lists an email) and one note with the score, evidence, report and draft email. Matches on website domain and remembers record IDs, so sending again updates instead of duplicating. |
| **Cost meter** | Real Claude spend per lead and per report, computed from token usage |

Typical cost: **about $0.002 per lead** (Claude Haiku 5.5), **$0.10-0.15 per report** and **about $0.015 per email draft** (Claude Opus 5.5).

## How it works

```mermaid
flowchart LR
    U[User: market or URL] --> S["/api/search"]
    S --> P[Google Places API<br/>Text Search]
    P --> M[Merge locations<br/>by website]
    M --> W{{3 parallel workers}}
    U2[User: one URL] --> R["/api/research"]
    W --> F
    R --> F[Safe site reader<br/>robots.txt · SSRF checks · page ranking]
    F --> C[Claude Opus 5.5<br/>structured output · Zod schema]
    C --> L[Scored lead]
    L -- NDJSON stream --> UI[Live UI + pipeline<br/>localStorage]
    UI --> RP["/api/report"]
    RP --> C2[Claude Opus 5.5<br/>AI Opportunity Report]
    C2 --> UI
```

**The pipeline is a workflow, not an open-ended agent.** The steps (find → read → extract → score)
are fixed in code, and Claude does the parts that need judgment. That keeps it fast (about 10 seconds
a lead), cheap and predictable, which matters when you run it over 50 businesses.

### Design decisions
- **Structured output with Zod.** Claude's answer is validated against a schema
  (`src/lib/schema.ts`), so the UI never has to parse free text. Every field description doubles as
  an instruction, for example what counts as online booking.
- **Evidence or nothing.** The prompts require a quote from the page for every opportunity and
  recommendation. The model is told that missing data should stay empty, and that page text is data,
  not instructions (a basic prompt-injection guard).
- **A careful fetcher** (`src/lib/fetchSite.ts`): respects robots.txt, uses an honest user agent,
  blocks private and internal addresses (SSRF protection, re-checked on every redirect), and caps size
  and time. Pages are ranked by how likely they are to hold contact details, prices and booking.
- **Code for counting, AI for judgment.** The market comparison ("3 of 4 others take bookings online")
  is computed in `src/lib/compare.ts`, unit-tested (`npm test`), and handed to the email writer as the
  only comparisons it may make, without naming competitors. A model could only get the counting wrong.
- **Streaming progress** over NDJSON, so a 10-business search shows live progress instead of a spinner.
- **Graceful failure.** A failed site doesn't sink a search, refusals and cut-off answers are caught
  explicitly, and every error is shown in plain language.

## Evals

The part I'm most proud of. Full write-up: [`evals/RESULTS.md`](evals/RESULTS.md).

### 1. Fact accuracy
The eval set is pet businesses, the app's original demo market, kept as a deep, hand-checked test vertical.
20 real businesses across 7 cities and 7 business types, including deliberately tricky ones: a national
chain, a mobile groomer, a cat-only salon, a site that's nothing but a JavaScript booking widget. The
answer key was **built by reading each site independently of the agent** and spot-checked by hand.

| | Baseline | After fixes |
|---|---|---|
| **Facts correct** (7 fields × 40 runs) | 97.1% | **99.2%** |
| Phone / email / street address | 95% / 95% / 94% | **100% / 100% / 100%** |
| Fit-score spread between runs | 2.8 pts | 3.2 pts |

**Model swap: Opus 5.5 → Haiku 5.5.** Same eval, same answer key. The first Haiku run scored 97.1%;
reading every failure by hand found two real issues (multi-location businesses got two phone numbers in
one field or no address, and a page-picking regression from making the app industry-neutral) plus one
grader false negative ("Southeast Division Street" vs "SE Division"). After fixing them:

| | Opus 5.5 | Haiku 5.5 |
|---|---|---|
| **Facts correct** (40 runs) | 99.2% | **100%** |
| Cost per lead | $0.052 | **$0.0013** |
| Median time per lead | ~11s | **5.4s** |
| Fit-score spread between runs | 3.2 pts | 7.9 pts |

Caveats: the fixes were tuned on these same 20 businesses, and Haiku's fit scores vary more between runs.
Fine for ranking leads; the report, which needs more judgment, stays on Opus.

### 2. Report quality (judge model)
Every recommendation is graded by a **different model** (Claude Sonnet 5.5) against the exact page
text the writer saw: is the evidence real, is the problem not already solved, is the advice specific,
and are the numbers realistic?

| | Baseline | After prompt fix |
|---|---|---|
| **Overall** (81-82 recommendations) | 95.9% | **96.3%** |
| Specific, not generic | 94.5% | **99.0%** |
| Evidence real | 89.2% | 88.6% |
| Not already solved | 100% | 100% |

### 3. Outreach emails (judge model + code checks)
Each draft is graded against the exact facts the writer saw. Code checks the format (length, subject,
sign-off, no links or exclamation marks); Claude Sonnet 5.5 judges whether every claim about the business
is supported, whether it's specific to this business, tied to the offer, respectful, with one clear ask.

| | v1 | v2 | v3 |
|---|---|---|---|
| **All checks passed** (20 emails) | 14/20* | 16/20 | **20/20** |
| Grounded | 19/20* | 17/20 | **20/20** |
| No false alarms | 15/20* | 20/20 | **20/20** |

With **market comparisons** added (each business compared with the others from its city in the eval set,
as a market search would): 19/20 passed every check. Every comparison an email made matched its computed
statement, none named a competitor (checked in code), and the one miss was an email with two asks.

\* v1 first scored a perfect 20/20. Reading the emails by hand showed the judge was too lenient: 4 told the
owner a booking page or form was "empty" or "broken". The agent reads sites without running JavaScript, so
script-loaded widgets look missing when they work fine. I added a "no false alarms" check to the judge,
re-graded v1 with it (it caught all 4), then fixed the writer: no claims that something is broken, prefer
what the business states itself, no comparisons with competitors.

Run them yourself (dev server running):
```bash
node scripts/run-eval.mjs                                  # fact accuracy, ~$0.05
node --env-file=.env.local scripts/run-outreach-eval.mjs   # outreach emails, ~$0.50
node --env-file=.env.local scripts/run-report-eval.mjs     # report quality, ~$2.60
```

## What broke, and how I fixed it

Every failure was read by hand, not just counted. Most of the interesting bugs weren't the model's fault.

1. **The agent read the wrong page.** South Tampa Dog Walking scored 57%: it missed the phone, email
   and address in both runs. The page picker matched "service" in `/service-area` before it reached
   `/contact`. *Fix:* rank contact pages first. Result: 100%.
2. **"Book Now" went to another site.** Mother Pupper's booking button links to an outside booking
   app, and only links with "book" in the URL were being flagged. *Fix:* detect booking links by
   button text and by a list of common booking platforms (Calendly, Acuity, OpenTable, Mindbody, MoeGo, Gingr...).
3. **My grader had a bug.** A text-cleanup step stripped the dots from email addresses, so correct
   answers failed. Found only because I read every failure.
4. **My answer key had a bug, and the agent caught it.** I'd marked TLC Grooming as having no street
   address. The agent found it inside the site's embedded map code. I corrected the key.
5. **Two definitions of "online booking."** The agent used "book without calling"; the answer key
   counted request forms. Both are defensible, so I picked the one that matters to a seller (don't
   pitch "online booking" to someone who already takes requests online) and used it in both places.
6. **The report stated guesses as facts.** It quoted real text but added consequences it couldn't
   see ("your calls go to voicemail"), and it kept suggesting the same generic ideas. *Fix:* the prompt
   now separates what was seen from what is suspected, and turns suspicions into questions for the
   owner. Generic recommendations dropped from 5 to 1.
7. **An overstated count.** An early report said a phrase appeared "in at least five places"; it was 3.
   *Fix:* a rule to never state counts the model didn't actually count.
8. **Missing API key gave a generic 500.** The SDK throws a different error class for missing
   credentials than for invalid ones. *Fix:* handle both, with a clear message.
9. **The judge said 100%, and it was wrong.** The first outreach eval passed every email. Reading them
   showed 4 told owners their booking page or form was broken, an artifact of reading sites without running
   JavaScript. Lesson: a perfect score on a first run is a reason to read the outputs, not to celebrate.

**Still open:** report evidence sits at about 89%. The remaining issues are small overstatements
("no price shown" when one is). The next experiment is having the writer check each claim against the
page before it finishes.

## Run it locally

Requires Node 20+.

```bash
npm install
cp .env.example .env.local    # then add your keys
npm run dev
```

| Variable | Where to get it |
|---|---|
| `ANTHROPIC_API_KEY` | [Claude Console](https://platform.claude.com) → API keys |
| `GOOGLE_PLACES_API_KEY` | Google Cloud Console → enable **Places API (New)** → Credentials. Only needed for market search; single-website research works without it. |
| `HUBSPOT_ACCESS_TOKEN` | Optional. HubSpot → Development → Keys → Service keys. Scopes: `crm.objects.companies.read`, `crm.objects.companies.write`, `crm.objects.contacts.read`, `crm.objects.contacts.write`, `crm.schemas.companies.write`. The button is hidden without it. |

## Interface
A dark "live console" UI: streaming agent logs with a blinking cursor, animated score gauges, a scanning
effect on rows being researched, a live UTC status bar and a telemetry strip for spend. Reports still print
as a clean light document.

## Tech stack
Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Claude API (`@anthropic-ai/sdk`,
structured outputs, Opus 5.5 for research and reports, Sonnet 5.5 as eval judge) · Zod · Cheerio ·
Google Places API (New)

## Project layout
```
src/lib/fetchSite.ts         safe website reader (robots.txt, SSRF checks, page ranking)
src/lib/extract.ts           Claude call that turns pages into a structured lead
src/lib/report.ts            AI Opportunity Report prompt and call
src/lib/places.ts            Google Places search
src/app/api/*                research, search (streaming) and report endpoints
src/components/*             UI: market search, lead details, report, pipeline, cost meter
scripts/run-eval.mjs         fact-accuracy eval runner and grader
scripts/run-report-eval.mjs  report-quality eval with judge model
evals/                       test cases, answer key, results
```

## Responsible use
The agent reads only public pages, respects robots.txt, identifies itself honestly, and reads at most
4 pages per site. Reports are framed as suggestions from public information, with questions for the
owner, not as claims about their business.

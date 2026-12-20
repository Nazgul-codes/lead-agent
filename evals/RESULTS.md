# Eval results: lead fact accuracy

**What's measured:** whether the agent correctly pulls 7 facts from a pet business's website
(phone, email, online booking yes/no, prices listed yes/no, street address, city, business type),
graded against a hand-checked answer key (`answer-key.md`). Website only: no Google data is passed in.

**Test set:** 20 real businesses, 7 cities, 7 business types, 5 deliberately tricky cases
(`cases.md`). Each business is run twice.

**Runner:** `node scripts/run-eval.mjs` (drives the app's real `/api/research` endpoint).

## Baseline: 2026-12-19

| Metric | Result |
|---|---|
| **Facts correct** | **97.1%** (±3.0 pts, 95% CI) over 40 runs |
| Phone | 38/40 (95%) |
| Email | 38/40 (95%) |
| Online booking | 32/34 (94%) |
| Prices listed | 32/32 (100%) |
| Street address | 34/36 (94%) |
| City | 38/38 (100%) |
| Business type | 40/40 (100%) |
| Fit-score consistency | average 2.8-point spread between runs (max 10) |
| Cost | $2.10 total, $0.052 per run |
| Speed | median 9.7 s per business |

### Every miss, diagnosed

| Business | Missed | Root cause | Fix |
|---|---|---|---|
| South Tampa Dog Walking | phone, email, address (both runs) | Page picker read `/service-area` (URL contains "service") instead of `/contact`. | Contact pages now ranked first. |
| Mother Pupper | online booking (both runs) | "Book Now" button links to an outside booking app (pawpartner.com); only links with "book" in the URL were flagged. | Booking links now detected by button text and by known booking platforms (MoeGo, Gingr, PawPartner, Acuity, and others). |

Both misses were consistent across runs. They were site-reading bugs, not reasoning errors.

### v1 (after the fixes): 2026-12-19, full 20 x 2 re-run

| Metric | Baseline | v1 |
|---|---|---|
| **Facts correct** | 97.1% | **99.2%** (±1.1) |
| Phone | 95% | **100%** |
| Email | 95% | **100%** |
| Online booking | 94% | 94% |
| Street address | 94% | **100%** |
| Prices, city, type | 100% | 100% |
| Fit-score spread between runs | 2.8 avg | 3.2 avg (max 12) |
| Cost | $2.10 | $2.07 |

Both fixes held, and no other business got worse on contact details. The one remaining miss is
**Noble Beast's online booking, in both runs**. With contact pages now read first, the agent read
/schedules, where classes have an "Interested in this Class" form and "staff follow up by email."
The agent's schema defines online booking as "book online without calling", so it said no. The
answer key counts a request form as yes. The miss comes from that definition gap, not from bad
reading: the definition needs to be settled one way and used in both places.

## Lessons from building the eval
- **Answer keys have errors too.** In the pilot, the agent found TLC Grooming's street address
  inside an embedded map; the independent read had marked it "none". The key was corrected.
- **Graders have bugs too.** A text-cleanup step stripped dots from email addresses, failing correct
  answers. Found by reading every failure instead of trusting the score.
- **Unreadable sites are a good test.** Fluff 'n' Buff's site is a JavaScript booking page with no
  readable text. The agent returned no phone, email or address and marked confidence "low",
  rather than making anything up.

---

# Eval results: AI Opportunity Report quality

**What's measured:** each recommendation in a generated report is graded by a separate judge model
(Claude Sonnet 5.5; reports are written by Claude Opus 5.5) against the exact page text the writer saw:

| Check | Pass means |
|---|---|
| Evidence real | The "what we saw" quotes and claims are on the site (yes = 1, partly = 0.5, no = 0) |
| Not already solved | It doesn't recommend something the business already has |
| Specific | It's tied to this business and wouldn't fit any pet business word for word |
| Realistic numbers | Hours saved fit the business's size, and tool costs are plausible |

**Test set:** the same 20 businesses, 1 report each. **Runner:** `node --env-file=.env.local scripts/run-report-eval.mjs`.

## Baseline: 2026-12-19

| Metric | Result |
|---|---|
| **Overall** | **95.9%** (±1.9 pts) across 82 recommendations |
| Evidence real | 89.2% (no recommendation scored "no"; 17 were "partly") |
| Not already solved | 100% |
| Specific | 94.5% (5 marked generic) |
| Realistic numbers | 100% |
| Cost | $2.54 for 20 reports + grading ($0.127 each), median 42 s |

9 of 20 reports were perfect. No report recommended something the business already had, and none had
unrealistic numbers.

### Patterns in what the judge marked down
1. **Assumed problems stated as facts (most "partly" evidence).** The quotes are real, but the report
   adds an unshown consequence, such as "calls go to voicemail", "clients miss confirmations" or
   "cancellations leave suites empty." The judge is right: those are guesses.
2. **Generic recommendations recur.** "Automated review requests" and "AI drafts your email replies"
   account for all 5 "generic" marks.
3. **A few small factual slips.** For example, an error message said to be "on every page" was on 3 pages.

**Next prompt fix (not yet run):** have the report label unconfirmed consequences as questions
("If calls go to voicemail after hours…") and move them to "Questions to confirm"; and drop
review-request and email-drafting ideas unless the site shows a specific gap.

## v1 prompt fix: 2026-12-19 (all 20 reports)

The prompt now says: keep the evidence field to what the pages show, phrase unseen consequences as
possibilities with a matching question for the owner, and only suggest review requests or AI email
replies when the site shows a specific gap.

| Check | Baseline | v1 |
|---|---|---|
| **Overall** | 95.9% | **96.3%** (±1.7) |
| Evidence real | 89.2% | 88.6% |
| Specific | 94.5% | **99.0%** |
| Not already solved | 100% | 100% |
| Realistic numbers | 100% | 97.5% |
| Perfect reports | 9 / 20 | 9 / 20 |
| Cost | $2.54 | $2.64 |

- **Generic ideas: fixed.** Generic marks went from 5 to 1. The one left is "AI social captions" for Laurel Oak.
- **Evidence: unchanged** (within noise). The kind of error changed: guesses stated as facts
  ("calls go to voicemail") are gone, and what's left is small overstatement of what's on the pages
  ("no price shown" when one is, "on every page"). The next fix to try is having the writer check each
  claim against the page text before finishing.
- **Realistic numbers dipped slightly.** Two recommendations had hours saved the judge called a stretch
  (for example, 2-5 hours a week for a $10 add-on). Worth watching.
- The prompt change is kept: a clear gain in specificity, and the other checks are within noise.

## Online-booking definition aligned: 2026-12-19
The agent's schema now uses the answer key's rule: a booking request or enrollment form, a booking-app
link or a reservations portal counts as online booking. Re-checked on 6 businesses, both yes and no cases
(Noble Beast, Black Dog, TLC, Mother Pupper, Pet Paradise, Dog Days): **6/6 at 100%**, including
Noble Beast, the last remaining fact miss.

## Model swap: Opus 5.5 → Haiku 5.5 (lead extraction)

Same 20 businesses × 2 runs, same answer key. Results in `.claude/hillclimb/lead-facts/haiku` and `haiku-v2`.

| Run | Facts correct | Cost (40 runs) | Median latency |
|---|---|---|---|
| Opus 5.5 (v1) | 99.2% | $2.07 | ~11s |
| Haiku 5.5, first run | 97.1% | $0.05 | 5.9s |
| Haiku 5.5, after fixes | **100%** | $0.05 | 5.4s |

Every failure in the first Haiku run was read by hand:
- **Multi-location businesses** (Mother Pupper, As The Fur Flies): Haiku put both locations' phone numbers
  or emails into one field, or left the street address null rather than choose. Fix: schema descriptions now
  ask for the main location's value, one per field.
- **Page-picking regression** (found in the pilot): after the industry-neutral rewrite, the site reader no
  longer opened `/daycare`, so prices were missed. Fix: after known page types, fall back to the site's other
  top-level menu pages (skipping blog, cart, legal and similar).
- **Grader false negative** (Dog Days): "Southeast Division Street" was marked wrong against "SE Division".
  Fix: the grader compares street directions and suffixes in short form.

Caveats: the fixes were tuned on this set, so 100% is an upper bound for unseen sites. Fit scores vary more
on Haiku (7.9-point average spread between runs vs 3.2 on Opus). Reports stay on Opus 5.5.

## Outreach email drafts

20 drafts, one per business, written by Claude Opus 5.5 from the leads saved in `lead-facts/haiku-v2`.
Code checks format; Claude Sonnet 5.5 judges each claim against the exact facts the writer saw.
Results in `.claude/hillclimb/outreach-quality/`.

| Run | All checks passed | Notes |
|---|---|---|
| v1 | 20/20 → **14/20** after re-grading | Judge too lenient; see below |
| v2 | 16/20 | False alarms fixed; 3 competitor comparisons/guesses, 1 grader false negative |
| v3 | **20/20** | Hand-checked the four former false-alarm cases |

- **v1:** the judge passed everything. Reading all 20 by hand found 4 emails telling the owner a booking
  page or form was empty or broken (Fluff 'n' Buff, Barkin' Creek, Paws R Us, Laurel Oak). The site reader
  doesn't run JavaScript, so script-loaded widgets look missing. Added a "no false alarms" judge check and
  re-graded v1 with it (`v1-rejudged`): it caught all 4, plus a cautious one (TLC) and one general claim (Purrr).
- **Fixes:** the email prompt forbids claiming anything is empty, missing or broken, and prefers what the
  business states itself. The research prompt now warns about script-loaded content too; that cut such
  website issues from 15 to 10 across 40 runs (most of the rest are hedged), so the email rule is the real guard.
- **v2 → v3:** two emails compared the business with competitors ("not every groomer is that upfront") and one
  guessed a reason for a policy. Added a rule against both. A "!" failure came from a real class name
  ("COME! The Best Recall Class"); the grader now allows punctuation copied from the facts.
- The fact eval re-run after the research-prompt change (`haiku-v3`) stayed at 100%.

Caveats: rules were tuned on these 20 businesses; the judge is a model and was inconsistent on one borderline
case (a quoted form-setup error), which the judge prompt now addresses explicitly.

## Outreach emails with market comparisons

`--with-peers` compares each business with the other eval businesses from its city (18 of 20 have
local peers; Phoenix and Tampa act as no-comparison controls), using the same code as the app
(`src/lib/compare.ts`, 15 unit tests). The judge treats every comparison as a claim that must match a
computed statement; code checks that no competitor is named. Results in `outreach-quality/peers-v1`.

| | Result |
|---|---|
| All checks passed | **19/20** |
| Grounded (incl. comparisons) | 20/20 |
| Named a competitor | 0/20 |
| One clear ask | 19/20 (Barkin' Creek made two asks; no comparison involved) |
| Cost | $0.52 total, $0.016 per draft |

Read by hand: 6 emails used a comparison, each matching its statement ("both other trainers that came up
in my search show theirs", "the other groomers... all list their prices"); the rest left it out when it
didn't fit the pitch, as the prompt asks. Emails call the peers "groomers" or "trainers" while the
statements say "businesses"; in the app all peers come from one search, so that holds.

Writing the comparison sentences in code surfaced grammar edge cases before any model saw them
("1 of the 1 other business", "3 of the 3"); they now read "The other business...", "Both other...",
"All 3 other...", covered by tests.

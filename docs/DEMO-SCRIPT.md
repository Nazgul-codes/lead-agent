# Demo video script (about 2.5 minutes, screen recording, no camera)

**Format:** screen recording with a voiceover, or on-screen captions if you'd rather not narrate.
Record at 1920x1080 with the browser zoomed to about 125% so text reads on a phone.
**Tools:** Windows Snipping Tool (screen recording) or OBS (free). Captions: CapCut or Clipchamp (both free).

**Before you record**
- Have API credits (one take costs about $0.60).
- Clear the pipeline and reset the cost meter so the numbers start at $0.
- Do one practice run of the same search first, so you know the businesses that will come up.
- Close other tabs and turn on Do Not Disturb.
- Have `evals/RESULTS.md` open in a second tab (GitHub view renders the tables nicely).

---

## 1. The hook (0:00-0:15)
**Screen:** the app's home page.

> "Small-business sales starts with research: finding businesses, reading their websites, figuring
> out who's worth calling. This agent does that in seconds, and tells you exactly where AI could
> save each business time."

## 2. Market search, live (0:15-0:50)
**Screen:** type `dentists in Denver, CO`, pick **5 businesses**, click **Find leads**.
Let the rows fill in. Hover one row so the live step text ("Reading /pricing") is visible.

> "I type a market. It finds the businesses on Google Maps, merges chains with multiple locations,
> then three workers read the sites in parallel. You can watch each step as it happens: which
> pages it's reading, then its score."

**Point out:** the "duplicate location merged" line and the total search cost (around $0.30).

## 3. One lead, up close (0:50-1:20)
**Screen:** click the top-scoring row to open it. Scroll slowly: score card → Opportunities →
Contact & booking → Services and prices.

> "Every lead gets a fit score with the reasons behind it, and every opportunity cites evidence from
> their own site. Phone, email, address, prices, whether they take bookings online: all pulled into
> structured fields, and nothing's invented. If it's not on the site, the field stays empty."

**Point out:** open **Run details** → the agent timeline and the cost of this lead (a fraction of a cent).

## 4. The AI Opportunity Report (1:20-1:50)
**Screen:** click **Generate report**. While it runs (~40 s), cut ahead in editing. Scroll the report:
hours-saved total, one recommendation with "What we saw", the "Quick win" badge, "Questions to confirm".

> "For any lead, it writes a one-page report for the owner: three to five specific ways AI tools
> could save them time. Each one quotes what it saw on their site, estimates hours and monthly cost,
> and ends with questions to confirm, because it only sees public information."

## 5. Pipeline (1:50-2:05)
**Screen:** click **+ Add to pipeline**, open the **Pipeline** tab, click → to move the card to
Contacted, type a short note.

> "Leads go into a simple pipeline, with the report saved alongside."

## 6. The evals: the part that matters (2:05-2:35)
**Screen:** switch to `evals/RESULTS.md` (or the README's Evals section). Scroll the tables.

> "The part I'm proudest of is the testing. I built an answer key for 20 real businesses by
> reading each site independently, then measured the agent: 97% of facts right at first. Every miss
> traced back to site-reading bugs, like reading the 'service area' page instead of the contact page.
> After fixing them, 99%. A second model grades every report recommendation for real evidence and
> specificity: 96%. Along the way the agent caught a mistake in my own answer key."

## 7. Close (2:35-2:45)
**Screen:** the README on GitHub, top section.

> "Built with Next.js and the Claude API. Code, evals and the full write-up are on GitHub, linked below."

---

**Editing tips**
- Speed up the waiting parts 2-4x, and cut the report wait entirely.
- Add a caption with the cost when it appears ("$0.002 per lead") so viewers can't miss it.
- Export at 1080p. Upload to YouTube as **Unlisted**, then link it at the top of the README and in
  job applications.
- Keep your name out of the video and the URL if you don't want it public: the voiceover and the app
  don't need it.

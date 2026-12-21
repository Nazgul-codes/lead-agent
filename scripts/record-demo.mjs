// Records the demo video by driving the real app in Microsoft Edge, with on-screen captions and a
// visible cursor, then encodes an MP4 with ffmpeg. Long waits (the report) are cut out.
//
// Needs: a production build running (DEMO_ACCESS_CODE empty), playwright-core, ffmpeg.
//   node scripts/record-demo.mjs --base http://localhost:3200 --ffmpeg <path to ffmpeg.exe>
// Costs about $0.11 in API calls per take (5-business search, one report, one email).
import { chromium } from "playwright-core";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]);
    return acc;
  }, []),
);
const BASE = args.base ?? "http://localhost:3200";
const FFMPEG = args.ffmpeg ?? "ffmpeg";
const QUERY = args.query ?? "dentists in Denver, CO";
const SENDER = args.sender ?? "Jacob Pinkney";
const REPO = "https://github.com/Nazgul-codes/lead-agent";
const OUT_DIR = "docs/demo";
const FRAMES = `${OUT_DIR}/frames`;
const OUT = `${OUT_DIR}/${args.out ?? "lead-agent-demo.mp4"}`;
const FPS = 30;

// ---------- overlay: captions, title cards, cursor (injected into every page) ----------
const OVERLAY = () => {
  const css = `
    #demo-caption{position:fixed;left:50%;bottom:44px;transform:translate(-50%,12px);max-width:1080px;width:max-content;
      padding:16px 28px;border-radius:18px;background:rgba(5,7,13,.82);border:1px solid rgba(103,232,249,.28);
      box-shadow:0 10px 40px rgba(0,0,0,.55),0 0 30px -10px rgba(34,211,238,.45);backdrop-filter:blur(10px);
      color:#f1f5f9;font:500 25px/1.4 ui-sans-serif,system-ui,"Segoe UI",sans-serif;text-align:center;
      opacity:0;transition:opacity .45s ease,transform .45s ease;z-index:2147483646;pointer-events:none}
    #demo-caption.on{opacity:1;transform:translate(-50%,0)}
    #demo-caption b{color:#67e8f9;font-weight:600}
    #demo-card{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
      background:radial-gradient(ellipse at 50% 30%,rgba(8,47,73,.55),rgba(5,7,13,.94) 70%);backdrop-filter:blur(6px);
      color:#f1f5f9;font-family:ui-sans-serif,system-ui,"Segoe UI",sans-serif;text-align:center;z-index:2147483645;
      opacity:0;transition:opacity .6s ease;pointer-events:none}
    #demo-card.on{opacity:1}
    #demo-card .k{font:600 15px/1 ui-monospace,Consolas,monospace;letter-spacing:.3em;color:#67e8f9;text-transform:uppercase}
    #demo-card h1{margin:0;font-size:76px;font-weight:650;letter-spacing:-.02em;
      background:linear-gradient(90deg,#fff,#a5f3fc 55%,#c4b5fd);-webkit-background-clip:text;color:transparent}
    #demo-card p{margin:0;max-width:900px;font-size:27px;line-height:1.45;color:#cbd5e1}
    #demo-card .m{font:500 21px/1.7 ui-monospace,Consolas,monospace;color:#94a3b8}
    #demo-card .m span{color:#e2e8f0}
    #demo-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
      transition:left .7s cubic-bezier(.4,0,.2,1),top .7s cubic-bezier(.4,0,.2,1),opacity .3s;opacity:0;
      filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
    #demo-cursor.on{opacity:1}
    .demo-ripple{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;
      border:2px solid rgba(103,232,249,.9);z-index:2147483646;pointer-events:none;animation:demo-rip .55s ease-out forwards}
    @keyframes demo-rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}`;
  const mount = () => {
    if (document.getElementById("demo-caption")) return;
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
    const cap = Object.assign(document.createElement("div"), { id: "demo-caption" });
    const card = Object.assign(document.createElement("div"), { id: "demo-card" });
    const cur = Object.assign(document.createElement("div"), { id: "demo-cursor" });
    cur.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9.5-6.6 1.3 3.9 7.4-2.9 1.5-3.9-7.4L4 18.6z" fill="#fff" stroke="#05070d" stroke-width="1.4"/></svg>`;
    document.body.append(cap, card, cur);
  };
  window.__demo = {
    mount,
    caption(html) {
      mount();
      const el = document.getElementById("demo-caption");
      if (!html) return el.classList.remove("on");
      el.classList.remove("on");
      setTimeout(() => {
        el.innerHTML = html;
        el.classList.add("on");
      }, el.innerHTML ? 250 : 0);
    },
    card(html) {
      mount();
      const el = document.getElementById("demo-card");
      if (!html) return el.classList.remove("on");
      el.innerHTML = html;
      el.classList.add("on");
    },
    cursor(x, y) {
      mount();
      const el = document.getElementById("demo-cursor");
      el.classList.add("on");
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    },
    ripple(x, y) {
      const r = Object.assign(document.createElement("div"), { className: "demo-ripple" });
      r.style.left = `${x}px`;
      r.style.top = `${y}px`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 700);
    },
    // Smooth scroll over a set time, so the camera move reads well on video.
    scrollTo(y, ms) {
      return new Promise((done) => {
        const from = window.scrollY;
        const to = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
        const t0 = performance.now();
        const step = (t) => {
          const k = Math.min(1, (t - t0) / ms);
          const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
          window.scrollTo(0, from + (to - from) * e);
          k < 1 ? requestAnimationFrame(step) : done();
        };
        requestAnimationFrame(step);
      });
    },
  };
  if (document.readyState !== "loading") mount();
  else document.addEventListener("DOMContentLoaded", mount);
};

// ---------- recording ----------
await rm(FRAMES, { recursive: true, force: true });
await mkdir(FRAMES, { recursive: true });

const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({
  viewport: { width: 1536, height: 864 }, // x1.25 = 1920x1080, like a browser zoomed to 125%
  deviceScaleFactor: 1.25,
  colorScheme: "dark",
  reducedMotion: "no-preference",
});
await context.addInitScript(OVERLAY);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

const frames = []; // { t: seconds on the video clock, file }
let paused = false;
let pausedAt = 0;
let offset = 0; // seconds cut out so far
let justCut = false;
let endT = 0;
const pending = [];
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  if (paused) return;
  const file = `${FRAMES}/${String(frames.length).padStart(6, "0")}.jpg`;
  frames.push({ t: metadata.timestamp - offset, file, afterCut: justCut });
  justCut = false;
  pending.push(writeFile(file, Buffer.from(data, "base64")));
});
async function startCapture() {
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
}
/** Cut: nothing between cut() and uncut() ends up in the video. */
function cut() {
  paused = true;
  pausedAt = Date.now() / 1000;
}
function uncut() {
  offset += Date.now() / 1000 - pausedAt;
  justCut = true;
  paused = false;
}

const sleep = (ms) => page.waitForTimeout(ms);
const caption = async (html, holdMs = 0) => {
  await page.evaluate((h) => window.__demo.caption(h), html);
  if (holdMs) await sleep(holdMs);
};
const card = (html) => page.evaluate((h) => window.__demo.card(h), html);
async function scrollToEl(locator, ms = 1400, margin = 90) {
  const box = await locator.boundingBox();
  const y = await page.evaluate(([top, m]) => window.scrollY + top - m, [box.y, margin]);
  await page.evaluate(([yy, d]) => window.__demo.scrollTo(yy, d), [y, ms]);
  await sleep(250);
}
const scrollBy = (dy, ms) => page.evaluate(([d, t]) => window.__demo.scrollTo(window.scrollY + d, t), [dy, ms]);
async function pointAt(locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  const x = b.x + Math.min(b.width / 2, 60);
  const y = b.y + b.height / 2;
  await page.evaluate(([xx, yy]) => window.__demo.cursor(xx, yy), [x, y]);
  await sleep(800);
  return [x, y];
}
async function click(locator) {
  const [x, y] = await pointAt(locator);
  await page.evaluate(([xx, yy]) => window.__demo.ripple(xx, yy), [x, y]);
  await locator.click();
  await sleep(350);
}
async function type(locator, text) {
  await click(locator);
  await page.keyboard.press("Control+A");
  await page.keyboard.type(text, { delay: 55 });
}

const t0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s] ${m}`);

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await startCapture();

  // 1. Title + hook
  log("title");
  await card(`<div class="k">Portfolio demo</div><h1>Lead Research Agent</h1>
    <p>An AI agent that researches local businesses, scores them as sales leads, and finds where AI could save them time.</p>`);
  await sleep(4500);
  await card("");
  await sleep(700);
  await caption("Selling to small businesses starts with research. <b>This agent does it in seconds.</b>", 4200);

  // 2. Market search
  log("search");
  const search = page.getByPlaceholder("business type in City, ST");
  await caption("Type any market. It finds the businesses on <b>Google Maps</b>…");
  await scrollToEl(search, 1000, 340);
  await type(search, QUERY);
  await sleep(500);
  await click(page.getByRole("button", { name: /Find leads/ }));
  await caption("…then <b>three workers</b> read each website in parallel. Every step streams live.");
  await sleep(1500);
  await scrollToEl(page.getByText(/researched/).first(), 1200, 120);
  await page.waitForFunction(
    () => {
      const m = document.body.innerText.match(/(\d+)\/(\d+)\s+researched/);
      return m && m[1] === m[2];
    },
    null,
    { timeout: 180_000 },
  );
  await sleep(1200);
  const cost = await page.evaluate(() => document.body.innerText.match(/\$0\.\d{4}/)?.[0] ?? "");
  await caption(`Five businesses read, structured and scored${cost ? `, for <b>${cost}</b> in total` : ""}.`, 4200);

  // 3. One lead up close
  log("lead");
  await caption("Every lead gets a <b>fit score</b>, with reasons and evidence from its own site.");
  await click(page.getByRole("button", { name: /^Fit score/ }).first());
  await sleep(1200);
  await scrollToEl(page.getByText("Opportunities", { exact: true }).first(), 1600, 260);
  await sleep(2600);
  await caption("Phone, email, prices, online booking: structured fields. <b>If it's not on the site, it stays empty.</b>");
  await scrollBy(420, 1800);
  await sleep(3200);

  const comparison = page.getByText("Market comparison", { exact: true });
  if (await comparison.count()) {
    await caption("It compares each business with the rest of the search. <b>Plain code, not AI:</b> counting shouldn't be a guess.");
    await scrollToEl(comparison, 1600, 110);
    await sleep(5200);
  }

  // 4. AI Opportunity Report (the ~40 s wait is cut)
  log("report");
  const gen = page.getByRole("button", { name: /Generate report/ });
  await scrollToEl(gen, 1200, 360);
  await caption("For any lead, it writes an <b>AI Opportunity Report</b> for the owner.");
  await click(gen);
  await sleep(2200);
  cut();
  await page.getByRole("button", { name: /Print \/ save PDF/ }).waitFor({ timeout: 180_000 });
  await sleep(800);
  uncut();
  await scrollToEl(page.getByText("AI Opportunity Report", { exact: true }).first(), 1200, 90);
  await caption("Each recommendation quotes <b>what it saw</b> on their site, with hours saved and monthly cost.");
  await sleep(3000);
  await scrollBy(560, 2600);
  await sleep(3200);
  await caption("It ends with <b>questions for the owner</b>, because it only sees public information.");
  await scrollToEl(page.getByText("Questions to confirm", { exact: true }).first(), 2600, 160);
  await sleep(3000);

  // 5. Outreach email
  log("email");
  const sender = page.getByPlaceholder("Your name");
  await scrollToEl(page.getByText("Outreach email", { exact: true }).first(), 1400, 200);
  await caption("Then it drafts a first email that opens with <b>something true</b> about the business.");
  await type(sender, SENDER);
  await click(page.getByRole("button", { name: /Draft email/ }));
  cut();
  await page.getByRole("button", { name: /Copy email/ }).waitFor({ timeout: 120_000 });
  await sleep(600);
  uncut();
  await scrollToEl(page.getByText("Outreach email", { exact: true }).first(), 1200, 90);
  await sleep(3500);
  await caption("Every fact it used is listed. <b>It drafts; you review and send.</b>");
  await scrollToEl(page.getByText("Based on", { exact: true }).first(), 1400, 300);
  await sleep(3800);

  // 6. Pipeline
  log("pipeline");
  await page.evaluate(() => window.__demo.scrollTo(0, 1600));
  await sleep(1700);
  await caption("Leads go into a <b>pipeline</b>, with the report and email saved alongside.");
  await click(page.getByRole("button", { name: /Add to pipeline/ }));
  await click(page.getByRole("tab", { name: /Pipeline/ }));
  await sleep(900);
  await click(page.getByRole("button", { name: /forward a stage/ }).first());
  await sleep(700);
  await click(page.getByRole("button", { name: /^Fit score/ }).first());
  await type(page.getByPlaceholder(/Called Tuesday/), "Sent intro email. Follow up Thursday.");
  await sleep(2200);

  // 7. Evals on GitHub
  log("evals");
  await caption("");
  await page.goto(`${REPO}#evals`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  const evals = page.locator("article").getByRole("heading", { name: "Evals", exact: true });
  await scrollToEl(evals, 400, 30);
  await caption("The part I'm proudest of: <b>the evals.</b> An answer key for 20 real businesses, built by hand.", 3800);
  await scrollToEl(page.locator("article").getByRole("heading", { name: /1\. Fact accuracy/ }), 1800, 40);
  await caption("Facts: <b>97% → 99%</b> after fixing site-reading bugs. Then <b>100%</b> on a model ~40× cheaper.", 5200);
  await scrollToEl(page.locator("article").getByRole("heading", { name: /3\. Outreach emails/ }), 2400, 40);
  await caption("A second model grades every report and email. When it said 100%, <b>I read the emails anyway</b>…", 4800);
  await caption("…found 4 that called working pages broken, <b>fixed the judge, then the writer.</b>", 5000);

  // 8. End card
  log("end");
  await caption("");
  await card(`<div class="k">Lead Research Agent</div><h1>Try it. Read the evals.</h1>
    <div class="m">Live demo&nbsp; <span>lead-agent-liard-seven.vercel.app</span><br>Code + evals&nbsp; <span>github.com/Nazgul-codes/lead-agent</span></div>
    <p style="font-size:21px;color:#94a3b8">Built with Next.js and the Claude API</p>`);
  await sleep(5500);
  endT = Date.now() / 1000 - offset;
} finally {
  await cdp.send("Page.stopScreencast").catch(() => {});
  await Promise.all(pending);
  await browser.close();
}

// ---------- encode ----------
log(`encoding ${frames.length} frames`);
const lines = ["ffconcat version 1.0"];
for (let i = 0; i < frames.length; i++) {
  // A frame stays on screen until the next one (a still page sends no frames), except across a cut.
  const nx = frames[i + 1];
  const next = nx ? nx.t : Math.max(endT, frames[i].t + 1 / FPS);
  const d = nx?.afterCut ? 1 / FPS : Math.max(next - frames[i].t, 0.001);
  lines.push(`file '${frames[i].file.split("/").pop()}'`, `duration ${d.toFixed(4)}`);
}
lines.push(`file '${frames.at(-1).file.split("/").pop()}'`);
await writeFile(`${FRAMES}/list.txt`, lines.join("\n"));
const res = spawnSync(
  FFMPEG,
  ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${FRAMES}/list.txt`,
    "-vf", `fps=${FPS},scale=1920:1080:flags=lanczos,format=yuv420p`,
    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-movflags", "+faststart", OUT],
  { stdio: "inherit" },
);
if (res.status !== 0) throw new Error("ffmpeg failed");
log(`done -> ${OUT}`);

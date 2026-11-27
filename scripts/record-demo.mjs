// Records a captioned product tour of Resume it (fictional demo data only).
// Usage: node scripts/record-demo.mjs   (app must be running on http://localhost:3000)
// Output: docs/demo/frames/ + frames.txt + marks.json; then run scripts/build-demo-video.py
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const URL = process.env.APP_URL ?? "http://localhost:3000";
const OUT = path.resolve("docs/demo");
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  // Chrome's screencast captures CSS pixels, so render at 1920×1080 and zoom the page 1.5×
  // (same layout as a 1280×720 window, at full-HD sharpness).
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
await page.goto(URL, { waitUntil: "networkidle2" });

// ---- Recording helpers injected into the page: captions, title cards, a visible cursor ----
const ZOOM = 1.5;
await page.addStyleTag({
  content: `
  html { zoom: ${ZOOM}; }
  main { max-width: 1040px !important; }
  nextjs-portal { display: none !important; }
  #rec-caption { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 9999;
    max-width: 1000px; padding: 12px 22px; border-radius: 10px; border: 3px solid #1d1a2f;
    background: #fdfaf0; color: #1d1a2f; font: 600 22px/1.3 var(--font-pixel-dialog), system-ui;
    box-shadow: 0 5px 0 #0e1120; text-align: center; transition: opacity .35s; pointer-events: none; }
  #rec-card { position: fixed; inset: 0; z-index: 10000; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 18px; background: #1b1f33; color: #f2d27a; transition: opacity .6s; text-align: center; pointer-events: none; }
  #rec-card h1 { font: 44px/1.2 var(--font-pixel-title); margin: 0; }
  #rec-card p { font: 26px/1.4 var(--font-pixel-dialog); color: #c7d0ee; margin: 0; max-width: 900px; }
  #rec-cursor { position: fixed; z-index: 10001; width: 22px; height: 22px; border-radius: 50%;
    background: rgba(242, 210, 122, .9); border: 3px solid #1d1a2f; pointer-events: none;
    transform: translate(-50%, -50%); transition: left .55s ease, top .55s ease, scale .15s; left: 640px; top: 360px; }
`,
});
await page.evaluate(() => {
  const cap = document.createElement("div");
  cap.id = "rec-caption";
  cap.style.opacity = "0";
  document.body.appendChild(cap);
  const cur = document.createElement("div");
  cur.id = "rec-cursor";
  document.body.appendChild(cur);
});

const caption = (text) =>
  page.evaluate((t) => {
    const c = document.getElementById("rec-caption");
    c.style.opacity = t ? "1" : "0";
    if (t) c.textContent = t;
  }, text);

const card = (title, sub) =>
  page.evaluate(
    (title, sub) => {
      let c = document.getElementById("rec-card");
      if (!c) {
        c = document.createElement("div");
        c.id = "rec-card";
        document.body.appendChild(c);
      }
      c.innerHTML = `<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}`;
      c.style.opacity = "1";
    },
    title,
    sub,
  );
const hideCard = () => page.evaluate(() => { const c = document.getElementById("rec-card"); if (c) c.style.opacity = "0"; });

const scrollTo = (y) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "smooth" }), y);
const scrollToEl = (selFn, offset = 90) =>
  page.evaluate(
    (src, offset) => {
      const el = new Function(`return (${src})()`)();
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: "smooth" });
    },
    selFn.toString(),
    offset,
  );

/** Scrolls the target into view, lets the scroll settle, moves the visible cursor there and clicks. */
async function click(selFn) {
  const src = selFn.toString();
  // Wait for the target to exist (some panels load from the server first).
  for (let i = 0; i < 40; i++) {
    if (await page.evaluate((src) => !!new Function(`return (${src})()`)(), src)) break;
    await sleep(200);
  }
  const found = await page.evaluate((src) => {
    const el = new Function(`return (${src})()`)();
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.top < 100 || r.bottom > window.innerHeight - 170) el.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  }, src);
  if (!found) throw new Error(`click target not found: ${src}`);
  // Wait until the page stops scrolling before measuring.
  let last = -1;
  for (let i = 0; i < 30; i++) {
    const y = await page.evaluate(() => window.scrollY);
    if (y === last) break;
    last = y;
    await sleep(120);
  }
  const pt = await page.evaluate((src) => {
    const r = new Function(`return (${src})()`)().getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, src);
  // The cursor lives inside the zoomed page, so convert screen pixels back to CSS pixels.
  await page.evaluate(({ x, y, z }) => Object.assign(document.getElementById("rec-cursor").style, { left: `${x / z}px`, top: `${y / z}px` }), { ...pt, z: ZOOM });
  await sleep(600);
  await page.evaluate(() => (document.getElementById("rec-cursor").style.scale = "0.7"));
  await page.mouse.click(pt.x, pt.y);
  await sleep(150);
  await page.evaluate(() => (document.getElementById("rec-cursor").style.scale = "1"));
}

const byText = (sel, text) => `() => [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.textContent.includes(${JSON.stringify(text)}) || e.title?.includes(${JSON.stringify(text)}))`;
const fn = (src) => ({ toString: () => src });
const tab = (name) => click(fn(byText("[role=tab]", name)));

// ---- Record ----
// Capture frames straight from Chrome at 1920×1080.
const FRAMES = path.join(OUT, "frames");
fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });
const cdp = await page.createCDPSession();
const frames = [];
cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
  const file = `${String(frames.length).padStart(5, "0")}.jpg`;
  fs.writeFileSync(path.join(FRAMES, file), Buffer.from(data, "base64"));
  frames.push({ file, t: metadata.timestamp });
  await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
const recorder = { stop: () => cdp.send("Page.stopScreencast") };
const t0 = Date.now();
const marks = [];
const mark = (name) => marks.push({ name, t: (Date.now() - t0) / 1000 });

mark("intro");
await card("RESUME IT", "A pixel office of AI agents that tailor your CV to a job,<br>score it like a real ATS, and write your cover letter.");
await sleep(4200);
await hideCard();
await sleep(700);

mark("brief");
await caption("Paste the job and company. Add your CV as PDF, Word, LaTeX or text.");
await scrollToEl(() => document.querySelector("[role=tablist]"), 20);
await sleep(900);
await click(fn(byText("button", "Load fictional example")));
await sleep(1600);
await page.select("#engine", "claude-code");
// Never show the real account email on video.
await page.evaluate(() => document.querySelectorAll("p").forEach((p) => /Signed in as/.test(p.textContent) && (p.textContent = "Signed in (Pro)")));
await caption("Run it free on a local model, on your Claude plan, or via the API. Pick each agent's model and effort.");
await click(fn(byText("button", "BALANCED")));
await click(fn(byText("button", "Per buddy")));
await scrollToEl(() => document.getElementById("engine"), 60);
await sleep(3200);

mark("office");
await scrollTo(0);
await caption("Meet the crew, named after the Suits cast. Your CV is the paper they pass around.");
await sleep(900);
await click(fn(byText("button", "scripted")));
await scrollTo(0);
// Seconds into the scripted demo (src/lib/demo.ts) when each caption should appear.
const officeCaptions = [
  [0, "The scanner reads your CV. Rachel screens it the way Workday and Greenhouse would."],
  [15, "Mike rewrites the bullets in the job's own words, using only facts from your CV."],
  [24, "Jessica, Louis and Donna review in parallel: gaps, fact-check, recruiter skim."],
  [37, "Louis raises a flag when an edit stretches the truth."],
  [44, "Mike folds in everyone's feedback, then Rachel re-scores."],
  [58, "Done. Mike walks over with questions only you can answer."],
];
const officeStart = Date.now();
for (const [at, text] of officeCaptions) {
  const wait = at * 1000 - (Date.now() - officeStart);
  if (wait > 0) await sleep(wait);
  await caption(text);
}
await sleep(Math.max(0, 76000 - (Date.now() - officeStart)));
mark("office-end");

mark("report");
await caption("A real ATS simulation: platform grades, knock-outs, and every requirement with its evidence.");
await scrollToEl(() => document.querySelector("[role=tablist]"), 20);
await sleep(600);
await tab("REPORT");
await sleep(700);
await scrollToEl(() => [...document.querySelectorAll("details > summary")].find((s) => s.textContent.includes("Rachel")), 10);
await sleep(2600);
await page.evaluate(() => [...document.querySelectorAll("details > summary")].find((s) => s.textContent.includes("EVERY REQUIREMENT"))?.parentElement.setAttribute("open", ""));
await scrollToEl(() => [...document.querySelectorAll("details > summary")].find((s) => s.textContent.includes("EVERY REQUIREMENT")), 120);
await sleep(3200);

mark("answers");
await caption("Answer Mike's questions. Your answers become facts he can use.");
await scrollToEl(() => document.querySelector('textarea[placeholder="Your answer (optional)"]'), 160);
await sleep(900);
await click(fn(`() => document.querySelector('textarea[placeholder="Your answer (optional)"]')`));
await page.keyboard.type("About 2 million GPS events a day", { delay: 45 });
await sleep(400);
await click(fn(byText("button", "TO MIKE")));
await scrollTo(0);
await caption("You hand your answers to Mike. He reworks the CV and Rachel re-scores it.");
await sleep(13500);
mark("answers-end");

mark("cv");
await caption("Download in Jake's Resume, Europass and more: PDF, Word, LaTeX. Or keep your own LaTeX, edited in place.");
await scrollToEl(() => document.querySelector("[role=tablist]"), 20);
await sleep(600);
await tab("MY CV");
await sleep(3200);
await page.evaluate(() => {
  const s = [...document.querySelectorAll("select")].find((x) => [...x.options].some((o) => o.value === "europass"));
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, "europass");
  s.dispatchEvent(new Event("change", { bubbles: true }));
});
await sleep(3000);

mark("letter");
await caption("Harvey writes your motivation letter: your facts, your reasons, no clichés.");
await tab("LETTER");
await sleep(500);
await click(fn(byText("button", "ASK HARVEY")));
await scrollTo(0);
await sleep(10500);
mark("letter-wait-end");
await scrollToEl(() => document.querySelector('textarea[aria-label="Motivation letter (editable)"]'), 140);
await sleep(3500);

mark("archive");
await caption("Every CV is filed in your archive. Tag it, note where you used it, reuse it for the next role.");
await scrollToEl(() => document.querySelector("[role=tablist]"), 20);
await click(fn(byText("button", "SAVE TO ARCHIVE")));
await sleep(900);
await tab("ARCHIVE");
await sleep(1000);
await click(fn(`() => document.querySelector(".binder")`));
await sleep(900);
await click(fn(`() => document.querySelector('input[placeholder="+ tag (Enter)"]')`));
await page.keyboard.type("applied", { delay: 60 });
await page.keyboard.press("Enter");
await sleep(2500);

mark("outro");
await caption("");
await card("RESUME IT", "Next.js · three.js · Claude<br>Facts stay yours.");
await sleep(4000);
mark("end");

await recorder.stop();
// Align marks with frame timestamps (both are wall-clock seconds).
const start = frames[0].t;
const offset = t0 / 1000 - start;
fs.writeFileSync(path.join(OUT, "marks.json"), JSON.stringify(marks.map((m) => ({ ...m, t: m.t + offset })), null, 2));
// Frames arrive only when the page changes; hold each one until the next.
const list = frames.map((f, i) => `file 'frames/${f.file}'\nduration ${((frames[i + 1]?.t ?? f.t + 0.5) - f.t).toFixed(4)}`).join("\n");
fs.writeFileSync(path.join(OUT, "frames.txt"), `${list}\nfile 'frames/${frames.at(-1).file}'\n`);
await browser.close();
console.log("recorded", marks);

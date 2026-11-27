import "server-only";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { findChrome } from "./exporters/pdf";
import type { Resume } from "./schema";

// Gretchen fills in an application form in a visible browser window and stops there.
// She never clicks Submit and never touches CAPTCHAs: you review, solve any check, and submit.

const PROFILE_DIR = path.join(process.cwd(), "data", "apply-browser"); // separate from your own Chrome profile
const FILES_DIR = path.join(process.cwd(), "data", "apply-files");

export type ApplyFiles = { cvPdf: Buffer; letterPdf?: Buffer; letterText?: string };
export type Answer = { question: string; answer: string };

export function contactFields(r: Resume) {
  const all = r.contact.join(" | ");
  const [first, ...rest] = r.name.replace(/\(.*?\)/g, "").trim().split(/\s+/);
  return {
    first,
    last: rest.join(" "),
    full: r.name.replace(/\(.*?\)/g, "").trim(),
    email: all.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "",
    phone: all.match(/\+?\d[\d\s().-]{7,}\d/)?.[0]?.trim() ?? "",
    linkedin: r.contact.find((c) => /linkedin\.com/i.test(c)) ?? "",
    github: r.contact.find((c) => /github\.com/i.test(c)) ?? "",
    website: r.contact.find((c) => /^(https?:\/\/)?[\w-]+\.[\w.]+(\/\S*)?$/i.test(c) && !/linkedin|github|@/.test(c)) ?? "",
    city: r.contact.find((c) => !/@|\d{5,}|\.com|http|linkedin|github/i.test(c) && /[a-z]/i.test(c)) ?? "",
  };
}

/** Lever's form lives at /apply; Greenhouse and Ashby show it on the posting page. */
function formUrl(url: string) {
  if (/jobs\.lever\.co\/[\w-]+\/[\w-]{36}\/?$/.test(url)) return url.replace(/\/?$/, "/apply");
  if (/jobs\.ashbyhq\.com\/[\w.-]+\/[\w-]{36}\/?$/.test(url)) return url.replace(/\/?$/, "/application");
  return url;
}

export async function openAndFill(url: string, resume: Resume, files: ApplyFiles, answers: Answer[]) {
  const chrome = findChrome();
  if (!chrome) throw new Error("Chrome/Edge/Brave not found. Set CHROME_PATH in .env.local.");
  fs.mkdirSync(FILES_DIR, { recursive: true });
  const base = resume.name.replace(/\(.*?\)/g, "").trim().replace(/[^A-Za-z0-9]+/g, "_") || "CV";
  const cvPath = path.join(FILES_DIR, `${base}_CV.pdf`);
  fs.writeFileSync(cvPath, files.cvPdf);
  const letterPath = files.letterPdf ? path.join(FILES_DIR, `${base}_Cover_Letter.pdf`) : null;
  if (letterPath) fs.writeFileSync(letterPath, files.letterPdf!);

  const testMode = process.env.APPLY_HEADLESS === "1"; // automated tests only: no window, close when done
  const browser = await puppeteer.launch({ executablePath: chrome, headless: testMode, defaultViewport: null, userDataDir: PROFILE_DIR, args: ["--no-first-run", "--no-default-browser-check"] });
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  await page.goto(formUrl(url), { waitUntil: "networkidle2", timeout: 45000 }).catch(() => undefined);

  const c = contactFields(resume);
  // Bundlers that keep function names (esbuild keepNames) call __name inside evaluated code.
  await page.evaluate("globalThis.__name ??= (f) => f");
  // In the page: find each field's label and fill the ones we recognise. Never submits.
  const filled: string[] = await page.evaluate(
    (c, answers, letterText) => {
      const done: string[] = [];
      const labelOf = (el: Element) => {
        const id = el.getAttribute("id");
        const byFor = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent : "";
        const wrap = el.closest("label, .field, .application-question, [class*=field], [class*=question]")?.querySelector("label, .application-label, legend")?.textContent;
        return [byFor, wrap, el.getAttribute("aria-label"), el.getAttribute("placeholder"), el.getAttribute("name")].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      };
      const set = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
        if (!v || el.value) return false; // never overwrite what's already there
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      };
      const rules: [RegExp, string][] = [
        [/first\s*name|given\s*name|voornaam|vorname/i, c.first],
        [/last\s*name|family\s*name|surname|achternaam|nachname/i, c.last],
        [/^(full\s*)?name\b|your name|legal name/i, c.full],
        [/e-?mail/i, c.email],
        [/phone|mobile|telephone|telefoon/i, c.phone],
        [/linkedin/i, c.linkedin],
        [/github/i, c.github],
        [/website|portfolio|personal (site|url)/i, c.website],
        [/^(current )?(location|city)\b|where are you (based|located)/i, c.city],
        [/cover letter/i, letterText],
      ];
      for (const el of Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=submit]), textarea"))) {
        const label = labelOf(el);
        if (!label) continue;
        const rule = rules.find(([re]) => re.test(label));
        let value = rule?.[1] ?? "";
        if (!value) {
          // Screening questions: match on the question's main words.
          const words = (s: string) => s.toLowerCase().match(/[a-z]{4,}/g) ?? [];
          const lw = new Set(words(label));
          const best = answers
            .map((a) => ({ a, hit: words(a.question).filter((w) => lw.has(w)).length }))
            .sort((x, y) => y.hit - x.hit)[0];
          if (best && best.hit >= 2 && !/^\[/.test(best.a.answer)) value = best.a.answer;
        }
        // Report the field by its visible label, not the matching soup.
        const shown = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent) || el.getAttribute("aria-label") || label;
        if (value && set(el, value)) done.push(shown.replace(/\s*\*\s*$/, "").trim().slice(0, 60));
      }
      return done;
    },
    c,
    answers,
    files.letterText ?? "",
  );

  // File uploads: résumé/CV first, then a cover-letter input if there is one.
  const inputs = await page.$$("input[type=file]");
  for (const input of inputs) {
    const label = await input.evaluate((el) =>
      [el.getAttribute("id"), el.getAttribute("name"), el.getAttribute("aria-label"), el.closest("div, label, fieldset")?.textContent?.slice(0, 120)].join(" "),
    );
    if (/cover/i.test(label) && letterPath) {
      await input.uploadFile(letterPath);
      filled.push("Cover letter (file)");
    } else if (/resume|résumé|\bcv\b|curriculum/i.test(label) || inputs.length === 1) {
      await input.uploadFile(cvPath);
      filled.push("Resume/CV (file)");
    }
  }
  if (testMode) {
    const values = await page.evaluate(() =>
      Object.fromEntries([...document.querySelectorAll<HTMLInputElement>("input, textarea")].map((e) => [e.name || e.id, e.type === "file" ? (e.files?.[0]?.name ?? "") : e.value])),
    );
    await browser.close();
    return { filled, cvPath, letterPath, values };
  }
  // Leave the window open for you; just let go of it.
  await browser.disconnect();
  return { filled, cvPath, letterPath };
}

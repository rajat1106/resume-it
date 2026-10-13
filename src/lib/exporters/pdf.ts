import "server-only";
import fs from "node:fs";
import puppeteer from "puppeteer-core";

/** Finds a Chrome-family browser on this machine for headless PDF rendering. */
export function findChrome(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean) as string[];
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

/** Renders a full HTML document to an A4 PDF with real, selectable (ATS-readable) text. */
export async function htmlToPdf(html: string): Promise<Buffer> {
  const executablePath = findChrome();
  if (!executablePath) throw new Error("No Chrome/Edge/Brave found for PDF export. Set CHROME_PATH in .env.local.");
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-first-run", "--no-default-browser-check"] });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: 20000 }).catch(() => undefined);
    // Web fonts (Google Fonts / Computer Modern) finish after "load"; give them a moment.
    await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]));
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

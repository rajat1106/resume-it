import "server-only";
import JSZip from "jszip";
import { getDocumentProxy } from "unpdf";

/**
 * Inspects the uploaded file for the layout features that real ATS parsers
 * (Workday, Taleo, iCIMS, SuccessFactors) are known to mangle.
 */
export type FileIssue = { severity: "high" | "medium" | "low"; issue: string; fix: string };
export type FileDiagnostics = { kind: "pdf" | "docx" | "tex" | "text"; pages?: number; issues: FileIssue[] };

const CONTACT = /@|\+?\d[\d\s().-]{7,}\d|linkedin\.com/i;

export async function inspectPdf(buf: Uint8Array): Promise<FileDiagnostics> {
  const pdf = await getDocumentProxy(buf);
  const issues: FileIssue[] = [];
  let chars = 0;
  let twoColumnLines = 0;
  let totalLines = 0;
  let midStartLines = 0; // lines that begin in the middle of the page (a right-hand column)
  let narrowLeftLines = 0; // lines that start at the margin but stop before the middle (a left-hand column)
  let oddGlyphs = 0;
  const topLines: string[] = [];
  const bottomLines: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const { width, height } = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    // Group text items into lines by their baseline.
    const lines = new Map<number, { x: number; w: number; s: string }[]>();
    for (const it of content.items as { str: string; transform: number[]; width: number }[]) {
      if (!it.str?.trim()) continue;
      chars += it.str.length;
      oddGlyphs += (it.str.match(/[-�]/g) ?? []).length;
      const y = Math.round(it.transform[5] / 3) * 3;
      const arr = lines.get(y) ?? [];
      arr.push({ x: it.transform[4], w: it.width, s: it.str });
      lines.set(y, arr);
    }
    for (const [y, items] of lines) {
      totalLines++;
      items.sort((a, b) => a.x - b.x);
      // A wide horizontal gap with real text on both sides, where the right block starts
      // in the middle of the page, is the signature of a two-column layout.
      for (let i = 1; i < items.length; i++) {
        const gap = items[i].x - (items[i - 1].x + items[i - 1].w);
        const rightStart = items[i].x / width;
        const leftText = items.slice(0, i).map((t) => t.s).join("").trim();
        const rightText = items.slice(i).map((t) => t.s).join("").trim();
        if (gap > width * 0.06 && rightStart > 0.3 && rightStart < 0.7 && leftText.length > 12 && rightText.length > 12) {
          twoColumnLines++;
          break;
        }
      }
      const text = items.map((t) => t.s).join(" ").trim();
      const minX = items[0].x / width;
      const maxX = Math.max(...items.map((t) => t.x + t.w)) / width;
      if (text.length >= 15 && minX > 0.35 && minX < 0.7) midStartLines++;
      if (text.length >= 15 && minX < 0.2 && maxX < 0.55) narrowLeftLines++;
      if (y > height * 0.94) topLines.push(text);
      if (y < height * 0.05) bottomLines.push(text);
    }
  }

  const pages = pdf.numPages;
  if (chars / pages < 150)
    issues.push({
      severity: "high",
      issue: "Little or no selectable text: this looks like a scanned or image-based PDF. ATS parsers read nothing.",
      fix: "Export a text PDF from Word, Google Docs or LaTeX, or upload the .docx.",
    });
  const columnLike = Math.max(twoColumnLines, midStartLines >= 3 && narrowLeftLines >= 3 ? Math.min(midStartLines, narrowLeftLines) : 0);
  if (columnLike >= 3 && columnLike / Math.max(1, totalLines) > 0.08)
    issues.push({
      severity: "high",
      issue: `Two-column layout detected (${columnLike} of ${totalLines} lines). Workday and Taleo often read across columns and scramble sections.`,
      fix: "Switch to a single-column layout (all formats in MY CV are single-column).",
    });
  if (oddGlyphs > 3)
    issues.push({
      severity: "medium",
      issue: `${oddGlyphs} icon or unmappable glyphs found (e.g. icon fonts next to contact details). Parsers see them as junk characters.`,
      fix: "Drop icons, or keep plain-text labels next to them (Email:, LinkedIn:).",
    });
  if (pages > 1) {
    const repeated = topLines.filter((l, i) => topLines.indexOf(l) !== i).concat(bottomLines.filter((l, i) => bottomLines.indexOf(l) !== i));
    if (repeated.some((l) => CONTACT.test(l)))
      issues.push({
        severity: "high",
        issue: "Contact details appear in a repeating page header/footer. Many ATS strip headers and footers before parsing.",
        fix: "Put name, email and phone in the body at the top of page 1.",
      });
  }
  if (pages > 2)
    issues.push({ severity: "low", issue: `${pages} pages. Recruiters skim; most roles expect 1–2.`, fix: "Trim older or less relevant roles." });
  return { kind: "pdf", pages, issues };
}

export async function inspectDocx(buf: Uint8Array): Promise<FileDiagnostics> {
  const zip = await JSZip.loadAsync(buf);
  const doc = (await zip.file("word/document.xml")?.async("string")) ?? "";
  const issues: FileIssue[] = [];
  const headerFooter = await Promise.all(
    Object.keys(zip.files)
      .filter((f) => /^word\/(header|footer)\d*\.xml$/.test(f))
      .map((f) => zip.file(f)!.async("string")),
  );
  const hfText = headerFooter.map((x) => x.replace(/<[^>]+>/g, " ")).join(" ");

  if (/<w:txbxContent/.test(doc))
    issues.push({
      severity: "high",
      issue: "Text boxes found. Workday and Taleo frequently skip text inside text boxes.",
      fix: "Move that text into normal paragraphs.",
    });
  const tables = (doc.match(/<w:tbl>/g) ?? []).length;
  if (tables)
    issues.push({
      severity: tables > 1 ? "high" : "medium",
      issue: `${tables} table${tables > 1 ? "s" : ""} found. Table cells are often flattened or read in the wrong order.`,
      fix: "Use plain lines with tab stops instead of tables (the Word export here does this).",
    });
  if (/<w:cols [^>]*w:num="[2-9]"/.test(doc))
    issues.push({ severity: "high", issue: "Multi-column section layout.", fix: "Use a single column." });
  if (CONTACT.test(hfText))
    issues.push({
      severity: "high",
      issue: "Contact details are in the Word header/footer, which many ATS discard.",
      fix: "Move name, email and phone into the body.",
    });
  if (/<w:drawing|<w:pict/.test(doc))
    issues.push({ severity: "low", issue: "Images or graphics found; they carry no text for the ATS.", fix: "Remove photos, logos and skill bars." });
  return { kind: "docx", issues };
}

export function inspectTex(tex: string): FileDiagnostics {
  const issues: FileIssue[] = [];
  if (/\\begin\{multicols\}|\\begin\{paracol\}/.test(tex))
    issues.push({ severity: "high", issue: "Multi-column environment in the LaTeX source.", fix: "Use a single column." });
  if (/\\begin\{minipage\}[\s\S]{0,400}\\begin\{minipage\}/.test(tex))
    issues.push({ severity: "medium", issue: "Side-by-side minipages can be read out of order.", fix: "Stack content vertically." });
  const icons = (tex.match(/\\fa[A-Z][A-Za-z]+/g) ?? []).length;
  if (icons)
    issues.push({
      severity: "low",
      issue: `${icons} Font Awesome icon${icons > 1 ? "s" : ""} (\\fa…). In the PDF they become private-use glyphs some parsers show as junk.`,
      fix: "Fine for most modern parsers; keep the text next to each icon so nothing depends on the icon.",
    });
  if (/\\includegraphics/.test(tex)) issues.push({ severity: "low", issue: "Images in the CV carry no text for the ATS.", fix: "Avoid photos and logos." });
  if (/\\fancyhead|\\lhead|\\rhead|\\chead/.test(tex) && /\\(f|l|r|c)head\{[^}]*(@|\\href)/.test(tex))
    issues.push({ severity: "high", issue: "Contact details in a page header.", fix: "Put them in the body." });
  return { kind: "tex", issues };
}

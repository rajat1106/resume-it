// Resume JSON → a complete, single-column, ATS-safe A4 HTML document.
// Used for the on-screen preview (iframe) and for the PDF export (headless Chrome).
import type { Resume } from "./schema";

export const CV_FORMATS = ["jake", "classic", "modern", "compact", "europass"] as const;
export type CvFormat = (typeof CV_FORMATS)[number];
export const CV_FORMAT_LABELS: Record<CvFormat, string> = {
  jake: "Jake's Resume (LaTeX classic)",
  classic: "Classic (serif)",
  modern: "Modern (sans)",
  compact: "Compact (one page)",
  europass: "Europass-style",
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Data: Kafka, SQL" → bold category label. */
function item(s: string) {
  const m = s.match(/^([^:]{1,40}):\s*(.+)$/);
  return m ? `<strong>${esc(m[1])}:</strong> ${esc(m[2])}` : esc(s);
}

const FONTS =
  '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">' +
  // Computer Modern, the LaTeX look for the Jake's Resume format
  '<link href="https://cdn.jsdelivr.net/npm/computer-modern@0.1.2/cmu-serif.min.css" rel="stylesheet">';

const BASE = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.cv { width: 210mm; min-height: 297mm; color: #16181d; }
.cv h1 { margin: 0; }
.cv .headline { margin-top: 2px; }
.cv .contact { margin-top: 4px; }
.cv h2 { margin: 0; break-after: avoid; }
.cv .entry { break-inside: avoid; }
.cv .eh { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
.cv .eh .r { white-space: nowrap; text-align: right; }
.cv ul { margin: 0; padding-left: 1.15em; }
.cv li { margin: 0; }
.cv p { margin: 0; }
`;

const STYLES: Record<CvFormat, string> = {
  classic: `
.cv { padding: 16mm 18mm; font-family: 'Source Serif 4', Georgia, serif; font-size: 10.5pt; line-height: 1.38; }
.cv header { text-align: center; }
.cv h1 { font-size: 22pt; font-weight: 700; letter-spacing: 0.02em; }
.cv .headline { font-size: 11pt; font-style: italic; }
.cv .contact { font-size: 9.5pt; color: #333; }
.cv .summary { margin-top: 10px; }
.cv section { margin-top: 12px; }
.cv h2 { font-size: 11pt; font-variant: small-caps; letter-spacing: 0.08em; border-bottom: 1px solid #222; padding-bottom: 2px; margin-bottom: 6px; }
.cv .entry { margin-top: 6px; }
.cv .eh .r { font-style: italic; }
.cv ul { margin-top: 2px; }
.cv li { margin-top: 1px; }
.cv .items li { list-style: none; margin-left: -1.15em; }
`,
  modern: `
.cv { padding: 15mm 17mm; font-family: 'IBM Plex Sans', Arial, sans-serif; font-size: 10pt; line-height: 1.42; }
.cv h1 { font-size: 23pt; font-weight: 700; color: #2f3aa8; letter-spacing: -0.01em; }
.cv .headline { font-size: 11pt; font-weight: 500; color: #333; }
.cv .contact { font-size: 9pt; color: #555; }
.cv .summary { margin-top: 10px; }
.cv section { margin-top: 13px; }
.cv h2 { font-size: 10pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #2f3aa8; border-bottom: 2px solid #c9ccef; padding-bottom: 3px; margin-bottom: 6px; }
.cv .entry { margin-top: 7px; }
.cv .eh .l strong { font-weight: 600; }
.cv .eh .r { color: #555; font-size: 9pt; }
.cv ul { margin-top: 2px; }
.cv li { margin-top: 1.5px; }
.cv li::marker { color: #2f3aa8; }
.cv .items li { list-style: none; margin-left: -1.15em; }
`,
  jake: `
.cv { padding: 13mm 14mm; font-family: 'Computer Modern Serif', 'CMU Serif', 'Latin Modern Roman', 'Times New Roman', serif; font-size: 10.5pt; line-height: 1.3; }
.cv header { text-align: center; }
.cv h1 { font-size: 25pt; font-weight: 700; font-variant: small-caps; letter-spacing: 0.01em; }
.cv .headline { font-size: 10.5pt; }
.cv .contact { font-size: 9.5pt; margin-top: 3px; }
.cv .summary { margin-top: 8px; font-size: 10pt; }
.cv section { margin-top: 9px; }
.cv h2 { font-size: 13pt; font-weight: 400; font-variant: small-caps; border-bottom: 0.8px solid #000; padding-bottom: 1px; margin-bottom: 4px; }
.cv .entry { margin: 4px 0 0 0.6em; }
.cv .eh2 { display: flex; justify-content: space-between; gap: 12px; font-size: 9.5pt; font-style: italic; }
.cv .eh .r { font-size: 10pt; }
.cv ul { margin-top: 2px; font-size: 9.6pt; }
.cv li { margin-top: 0; }
.cv .items { margin-left: 0.6em; padding-left: 0; }
.cv .items li { list-style: none; font-size: 9.6pt; }
`,
  europass: `
.cv { padding: 14mm 16mm; font-family: 'Open Sans', Arial, sans-serif; font-size: 9.5pt; line-height: 1.42; color: #1f1f1f; }
.cv header { border-bottom: 3px solid #0a4fa3; padding-bottom: 8px; }
.cv h1 { font-size: 20pt; font-weight: 700; color: #0a4fa3; }
.cv .headline { font-size: 11pt; font-weight: 600; }
.cv .contact { font-size: 9pt; color: #444; }
.cv .summary { margin-top: 10px; }
.cv section { margin-top: 14px; }
.cv h2 { font-size: 10.5pt; font-weight: 700; color: #0a4fa3; text-transform: uppercase; letter-spacing: 0.06em; border-bottom: 1px solid #0a4fa3; padding-bottom: 2px; margin-bottom: 7px; }
.cv .entry { display: grid; grid-template-columns: 34mm 1fr; column-gap: 5mm; margin-top: 8px; }
.cv .when { color: #0a4fa3; font-weight: 600; font-size: 8.8pt; padding-top: 1px; }
.cv .where { color: #555; font-size: 8.8pt; }
.cv .what strong { font-size: 10pt; }
.cv ul { margin-top: 2px; }
.cv .items { padding-left: 0; }
.cv .items li { list-style: none; margin-top: 2px; }
`,
  compact: `
.cv { padding: 11mm 13mm; font-family: 'IBM Plex Sans', Arial, sans-serif; font-size: 9pt; line-height: 1.3; }
.cv header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.cv h1 { font-size: 16pt; font-weight: 700; }
.cv .headline { font-size: 9.5pt; font-weight: 500; }
.cv .contact { width: 100%; font-size: 8.5pt; color: #444; margin-top: 1px; }
.cv .summary { margin-top: 6px; }
.cv section { margin-top: 7px; }
.cv h2 { font-size: 9pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid #999; padding-bottom: 1px; margin-bottom: 3px; }
.cv .entry { margin-top: 4px; }
.cv .eh .r { color: #444; font-size: 8.5pt; }
.cv ul { margin-top: 1px; }
.cv .items li { list-style: none; margin-left: -1.15em; }
`,
};

export function resumeBodyHtml(r: Resume, format: CvFormat = "classic"): string {
  const out: string[] = [];
  const sep = format === "jake" ? " &nbsp;|&nbsp; " : " &nbsp;·&nbsp; ";
  out.push(`<header><h1>${esc(r.name)}</h1>`);
  if (r.headline) out.push(`<div class="headline">${esc(r.headline)}</div>`);
  if (r.contact.length) out.push(`<div class="contact">${r.contact.map(esc).join(sep)}</div>`);
  out.push(`</header>`);
  if (r.summary) out.push(`<p class="summary">${esc(r.summary)}</p>`);
  for (const s of r.sections) {
    out.push(`<section><h2>${esc(s.title)}</h2>`);
    for (const e of s.entries) {
      const bullets = e.bullets.length ? `<ul>${e.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : "";
      if (format === "jake") {
        // Jake's two-line subheading: bold org | location, then italic role | dates
        const top = e.org || e.title;
        const second = e.org ? e.title : "";
        out.push(
          `<div class="entry"><div class="eh"><span class="l"><strong>${esc(top)}</strong></span><span class="r">${esc(e.location)}</span></div>` +
            (second || e.meta ? `<div class="eh2"><span>${esc(second)}</span><span>${esc(e.meta)}</span></div>` : "") +
            `${bullets}</div>`,
        );
      } else if (format === "europass") {
        out.push(
          `<div class="entry"><div class="when">${esc(e.meta)}</div><div class="what"><strong>${esc(e.title)}</strong>` +
            (e.org || e.location ? `<div class="where">${[e.org, e.location].filter(Boolean).map(esc).join(" – ")}</div>` : "") +
            `${bullets}</div></div>`,
        );
      } else {
        const left = [e.title && `<strong>${esc(e.title)}</strong>`, e.org && esc(e.org)].filter(Boolean).join(", ");
        const right = [e.location, e.meta].filter(Boolean).map(esc).join(" · ");
        out.push(`<div class="entry"><div class="eh"><span class="l">${left}</span><span class="r">${right}</span></div>${bullets}</div>`);
      }
    }
    if (s.items.length) out.push(`<ul class="items">${s.items.map((i) => `<li>${item(i)}</li>`).join("")}</ul>`);
    out.push(`</section>`);
  }
  return out.join("");
}

export function resumeToHtml(r: Resume, format: CvFormat): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(r.name)} – CV</title>${FONTS}<style>${BASE}${STYLES[format]}</style></head><body><div class="cv">${resumeBodyHtml(r, format)}</div></body></html>`;
}

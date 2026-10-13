import "server-only";
import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import type { Resume } from "../schema";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Paragraphs (blank-line separated), each a list of lines (single newlines kept, e.g. the sign-off). */
const paras = (letter: string) =>
  letter
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((p) => p.length);
const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** One-page A4 letter with the CV's name and contact line as the letterhead. */
export function letterToHtml(r: Resume, letter: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 0; } html,body{margin:0}
.l { width:210mm; min-height:297mm; box-sizing:border-box; padding:22mm 24mm; font-family:'Source Serif 4',Georgia,serif; font-size:11pt; line-height:1.55; color:#16181d; }
.h { border-bottom:1px solid #222; padding-bottom:8px; margin-bottom:22px; }
.h b { font-size:18pt; letter-spacing:.01em; } .h div { font-size:9.5pt; color:#444; margin-top:3px; }
.d { margin-bottom:18px; color:#333; } p { margin:0 0 12px; }
</style></head><body><div class="l">
<div class="h"><b>${esc(r.name)}</b><div>${r.contact.map(esc).join(" &nbsp;·&nbsp; ")}</div></div>
<div class="d">${today()}</div>
${paras(letter).map((p) => `<p>${p.map(esc).join("<br>")}</p>`).join("\n")}
</div></body></html>`;
}

export async function letterToDocx(r: Resume, letter: string): Promise<Buffer> {
  const doc = new Document({
    creator: "Resume it",
    styles: { default: { document: { run: { font: "Cambria", size: 22 } } } },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1250, bottom: 1250, left: 1360, right: 1360 } } },
        children: [
          new Paragraph({ children: [new TextRun({ text: r.name, bold: true, size: 34 })] }),
          new Paragraph({ spacing: { after: 300 }, children: [new TextRun({ text: r.contact.join("  ·  "), size: 19, color: "444444" })] }),
          new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 240 }, children: [new TextRun(today())] }),
          ...paras(letter).map(
            (lines) =>
              new Paragraph({ spacing: { after: 200 }, children: lines.map((l, i) => new TextRun({ text: l, break: i > 0 ? 1 : 0 })) }),
          ),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

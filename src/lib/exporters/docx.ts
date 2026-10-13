import "server-only";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Tab,
  TabStopType,
  TextRun,
} from "docx";
import type { CvFormat } from "../cvHtml";
import type { Resume } from "../schema";

// A4 in twips (1/20 pt)
const PAGE_W = 11906;
const PAGE_H = 16838;
const mm = (v: number) => Math.round((v / 25.4) * 1440);

const LOOK: Record<
  CvFormat,
  { font: string; size: number; name: number; margin: number; accent: string; center: boolean; gap: number }
> = {
  jake: { font: "Cambria", size: 21, name: 50, margin: mm(13), accent: "000000", center: true, gap: 160 },
  classic: { font: "Cambria", size: 21, name: 44, margin: mm(17), accent: "222222", center: true, gap: 200 },
  europass: { font: "Arial", size: 19, name: 40, margin: mm(16), accent: "0A4FA3", center: false, gap: 240 },
  modern: { font: "Calibri", size: 20, name: 46, margin: mm(16), accent: "2F3AA8", center: false, gap: 220 },
  compact: { font: "Calibri", size: 18, name: 32, margin: mm(12), accent: "222222", center: false, gap: 120 },
};

/** A real Word document: single column, dates right-aligned on a tab stop at the text edge. */
export async function resumeToDocx(r: Resume, format: CvFormat): Promise<Buffer> {
  const L = LOOK[format];
  const textWidth = PAGE_W - 2 * L.margin;
  const kids: Paragraph[] = [];
  const align = L.center ? AlignmentType.CENTER : AlignmentType.LEFT;

  kids.push(
    new Paragraph({
      alignment: align,
      children: [new TextRun({ text: r.name, bold: true, size: L.name, color: format === "modern" || format === "europass" ? L.accent : undefined, smallCaps: format === "jake" })],
    }),
  );
  if (r.headline)
    kids.push(
      new Paragraph({
        alignment: align,
        children: [new TextRun({ text: r.headline, italics: format === "classic", size: L.size + 2 })],
      }),
    );
  if (r.contact.length)
    kids.push(
      new Paragraph({
        alignment: align,
        spacing: { after: 80 },
        children: [new TextRun({ text: r.contact.join(format === "jake" ? "  |  " : "  ·  "), size: L.size - 2, color: "444444" })],
      }),
    );
  if (r.summary) kids.push(new Paragraph({ spacing: { before: 80 }, children: [new TextRun(r.summary)] }));

  for (const s of r.sections) {
    kids.push(
      new Paragraph({
        spacing: { before: L.gap, after: 60 },
        keepNext: true,
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: format === "modern" ? 12 : 6,
            color: format === "modern" ? "C9CCEF" : format === "europass" ? L.accent : "222222",
            space: 1,
          },
        },
        children: [
          new TextRun({
            text: s.title,
            bold: true,
            size: L.size + 1,
            color: format === "modern" || format === "europass" ? L.accent : undefined,
            smallCaps: format === "classic" || format === "jake",
            allCaps: format !== "classic" && format !== "jake",
          }),
        ],
      }),
    );
    for (const e of s.entries) {
      const tabs = [{ type: TabStopType.RIGHT, position: textWidth }];
      if (format === "jake") {
        kids.push(
          new Paragraph({
            spacing: { before: 80 },
            keepNext: true,
            tabStops: tabs,
            children: [new TextRun({ text: e.org || e.title, bold: true }), new TextRun({ children: [new Tab(), e.location] })],
          }),
          new Paragraph({
            keepNext: true,
            tabStops: tabs,
            children: [
              new TextRun({ text: e.org ? e.title : "", italics: true, size: L.size - 2 }),
              new TextRun({ children: [new Tab(), e.meta], italics: true, size: L.size - 2 }),
            ],
          }),
        );
        for (const b of e.bullets) kids.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun({ text: b, size: L.size - 2 })] }));
        continue;
      }
      if (format === "europass") {
        kids.push(
          new Paragraph({
            spacing: { before: 140 },
            keepNext: true,
            children: [new TextRun({ text: e.meta, bold: true, color: L.accent, size: L.size - 1 })],
          }),
          new Paragraph({ keepNext: true, children: [new TextRun({ text: e.title, bold: true, size: L.size + 1 })] }),
        );
        const where = [e.org, e.location].filter(Boolean).join(" – ");
        if (where) kids.push(new Paragraph({ keepNext: true, children: [new TextRun({ text: where, color: "555555", size: L.size - 1 })] }));
        for (const b of e.bullets) kids.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun(b)] }));
        continue;
      }
      const right = [e.location, e.meta].filter(Boolean).join(" · ");
      kids.push(
        new Paragraph({
          spacing: { before: format === "compact" ? 60 : 100 },
          keepNext: true,
          tabStops: tabs,
          children: [
            new TextRun({ text: e.title, bold: true }),
            ...(e.org ? [new TextRun({ text: `, ${e.org}` })] : []),
            ...(right
              ? [new TextRun({ children: [new Tab(), right], italics: format === "classic", color: "444444", size: L.size - 1 })]
              : []),
          ],
        }),
      );
      for (const b of e.bullets) kids.push(new Paragraph({ bullet: { level: 0 }, spacing: { before: 20 }, children: [new TextRun(b)] }));
    }
    for (const i of s.items) {
      const m = i.match(/^([^:]{1,40}):\s*(.+)$/);
      kids.push(
        new Paragraph({
          spacing: { before: 30 },
          children: m ? [new TextRun({ text: `${m[1]}: `, bold: true }), new TextRun(m[2])] : [new TextRun(i)],
        }),
      );
    }
  }

  const doc = new Document({
    creator: "Resume it",
    title: `${r.name} – CV`,
    styles: { default: { document: { run: { font: L.font, size: L.size } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_W, height: PAGE_H },
            margin: { top: L.margin, bottom: L.margin, left: L.margin, right: L.margin },
          },
        },
        children: kids,
      },
    ],
  });
  return Packer.toBuffer(doc);
}

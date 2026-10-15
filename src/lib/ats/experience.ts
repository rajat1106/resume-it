// Years of experience from the CV's own dates, the way Workday/SuccessFactors compute tenure
// from parsed work-history fields. Overlapping roles are merged, not double-counted.
import type { Resume } from "../schema";

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};
const PRESENT = /present|current|now|today|ongoing|heute|actuel/i;

type YM = { y: number; m: number };

function parsePoint(s: string, fallbackYear?: number): YM | null {
  s = s.trim().toLowerCase();
  if (PRESENT.test(s)) {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  }
  let m: RegExpMatchArray | null;
  if ((m = s.match(/(\d{1,2})[/.](\d{4})/))) return { y: +m[2], m: Math.min(11, Math.max(0, +m[1] - 1)) };
  if ((m = s.match(/(\d{4})[/.-](\d{1,2})\b/))) return { y: +m[1], m: Math.min(11, Math.max(0, +m[2] - 1)) };
  const mon = s.match(/(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*/);
  const yr = s.match(/(19|20)\d{2}/);
  if (yr) return { y: +yr[0], m: mon ? MONTHS[mon[1]] : 0 };
  if (mon && fallbackYear) return { y: fallbackYear, m: MONTHS[mon[1]] };
  return null;
}

/** "Mar 2021 – Present", "2018 - 2021", "07/2019 – 06/2021", "Jan -- June 2024" → months. */
export function parseRange(meta: string): { start: number; end: number } | null {
  const parts = meta.split(/\s*(?:–|—|-{1,3}|to|until|bis)\s*/i).filter(Boolean);
  if (parts.length < 2) return null;
  const endRaw = parts[parts.length - 1];
  const end = parsePoint(endRaw);
  if (!end) return null;
  const start = parsePoint(parts[0], end.y);
  if (!start) return null;
  const s = start.y * 12 + start.m;
  // Year-only end ("2018 – 2021") means through the end of that year's span; count to month 0 is fine.
  const e = end.y * 12 + end.m + (PRESENT.test(endRaw) ? 0 : 1);
  return e > s ? { start: s, end: e } : null;
}

const WORK_SECTION = /experience|employment|work|career|professional|positions|history/i;
const NOT_WORK = /education|project|volunteer|leadership|extracurricular|award|achievement|publication|certif/i;

export function yearsOfExperience(r: Resume): { years: number; roles: number; internships: number } {
  const ranges: { start: number; end: number }[] = [];
  let roles = 0;
  let internships = 0;
  for (const s of r.sections) {
    if (!WORK_SECTION.test(s.title) || NOT_WORK.test(s.title)) continue;
    for (const e of s.entries) {
      const rg = parseRange(e.meta);
      if (!rg) continue;
      roles++;
      if (/intern|trainee|apprentice|werkstudent/i.test(e.title)) {
        internships++;
        continue; // most requisitions don't count internships toward "X years"
      }
      ranges.push(rg);
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  let months = 0;
  let curS = -1;
  let curE = -1;
  for (const r2 of ranges) {
    if (r2.start > curE) {
      if (curE > curS) months += curE - curS;
      curS = r2.start;
      curE = r2.end;
    } else curE = Math.max(curE, r2.end);
  }
  if (curE > curS) months += curE - curS;
  return { years: Math.round((months / 12) * 10) / 10, roles, internships };
}

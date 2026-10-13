// Edits the candidate's own .tex in place: their preamble, macros, icons and spacing stay
// byte-for-byte; only bullet text (\resumeItem{...}), the headline and "\textbf{Cat}{: list}"
// skill lines are swapped for the edited wording.
import type { Entry, Resume } from "../schema";
import { texEscape } from "./latex";

type Span = { start: number; end: number; argStart: number; argEnd: number };

/** Every `\name{...}` with a balanced first argument. */
function findCommand(tex: string, name: string): Span[] {
  const out: Span[] = [];
  const re = new RegExp(`\\\\${name}\\s*\\{`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(tex))) {
    const argStart = m.index + m[0].length;
    let depth = 1;
    let i = argStart;
    for (; i < tex.length && depth > 0; i++) {
      const c = tex[i];
      if (c === "\\") i++;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
    }
    if (depth === 0) out.push({ start: m.index, end: i, argStart, argEnd: i - 1 });
  }
  return out;
}

/** Strips LaTeX so text from the .tex and from the parsed JSON can be compared. */
export function detex(s: string): string {
  return s
    .replace(/%.*$/gm, "")
    .replace(/\$\\rightarrow\$|\\rightarrow|→/g, " to ")
    .replace(/\\(textbf|textit|emph|underline|small|textsc|texttt)\s*\{/g, "{")
    .replace(/\\[a-zA-Z]+\*?/g, " ")
    .replace(/[{}$~\\]/g, " ")
    .replace(/``|''|[“”"']/g, "")
    .replace(/[–—]|--+/g, "-")
    .toLowerCase()
    .replace(/[^a-z0-9%+#.]+/g, " ")
    .trim();
}

function similarity(a: string, b: string): number {
  const A = new Set(detex(a).split(" ").filter((w) => w.length > 2));
  const B = new Set(detex(b).split(" ").filter((w) => w.length > 2));
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const w of A) if (B.has(w)) hit++;
  return hit / Math.max(A.size, B.size);
}

/** Plain text → LaTeX, with a few typographic niceties. */
function toTex(s: string): string {
  return texEscape(s).replace(/→/g, "$\\rightarrow$").replace(/(\d)\s*\\%/g, "$1\\%");
}

const entryKey = (e: Entry) => detex(`${e.title} ${e.org}`);

export type PatchResult = { tex: string; replaced: number; notes: string[] };

export function patchLatex(tex: string, original: Resume, final: Resume): PatchResult {
  const notes: string[] = [];
  const edits: { start: number; end: number; text: string }[] = [];

  // ---- Bullets: group \resumeItem runs (separated only by whitespace/comments) ----
  // Only real bullets: after \begin{document}, never macro bodies (which contain #1 etc.).
  const docStart = tex.indexOf("\\begin{document}");
  const items = findCommand(tex, "resumeItem").filter(
    (s) => s.start > docStart && !tex.slice(s.argStart, s.argEnd).includes("#"),
  );
  const runs: Span[][] = [];
  for (const it of items) {
    const last = runs.at(-1)?.at(-1);
    if (last && /^\s*(%[^\n]*\n\s*)*$/.test(tex.slice(last.end, it.start))) runs.at(-1)!.push(it);
    else runs.push([it]);
  }

  const origEntries = original.sections.flatMap((s) => s.entries).filter((e) => e.bullets.length);
  const finalEntries = final.sections.flatMap((s) => s.entries);
  let replaced = 0;

  runs.forEach((run, ri) => {
    const runText = run.map((s) => tex.slice(s.argStart, s.argEnd)).join(" ");
    // Prefer positional alignment; fall back to the most similar original entry.
    let orig: Entry | undefined = origEntries[ri];
    if (!orig || similarity(orig.bullets.join(" "), runText) < 0.35) {
      orig = undefined;
      let best = 0.35;
      for (const e of origEntries) {
        const sc = similarity(e.bullets.join(" "), runText);
        if (sc > best) {
          best = sc;
          orig = e;
        }
      }
    }
    if (!orig) return; // no confident match: leave this block exactly as written
    const fin = finalEntries.find((e) => entryKey(e) === entryKey(orig)) ??
      finalEntries.find((e) => similarity(`${e.title} ${e.org}`, `${orig.title} ${orig.org}`) > 0.6);
    if (!fin) {
      notes.push(`Couldn't find "${orig!.title}" in the edited CV; left it as is.`);
      return;
    }
    const same =
      fin.bullets.length === orig.bullets.length && fin.bullets.every((b, i) => detex(b) === detex(orig.bullets[i]));
    if (same) return;

    const first = run[0];
    const lineStart = tex.lastIndexOf("\n", first.start) + 1;
    const indent = tex.slice(lineStart, first.start).match(/^\s*/)?.[0] ?? "    ";
    const body = fin.bullets.map((b) => `\\resumeItem{${toTex(b)}}`).join(`\n${indent}`);
    edits.push({ start: first.start, end: run.at(-1)!.end, text: body });
    replaced += fin.bullets.length;
  });

  // ---- Headline ----
  if (original.headline && final.headline && detex(original.headline) !== detex(final.headline)) {
    const needle = toTex(original.headline);
    const at = tex.indexOf(needle);
    if (at >= 0) {
      edits.push({ start: at, end: at + needle.length, text: toTex(final.headline) });
      replaced++;
    } else notes.push("Headline changed, but the original line wasn't found verbatim in your .tex; left it.");
  }

  // ---- Skill lines: \textbf{Category}{: a, b, c} ----
  const finalItems = final.sections.flatMap((s) => s.items);
  const re = /\\textbf\{([^{}]+)\}\s*\{:\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tex))) {
    const cat = detex(m[1]);
    const listStart = m.index + m[0].length;
    let depth = 1;
    let i = listStart;
    for (; i < tex.length && depth > 0; i++) {
      if (tex[i] === "\\") i++;
      else if (tex[i] === "{") depth++;
      else if (tex[i] === "}") depth--;
    }
    const listEnd = i - 1;
    const match = finalItems.find((it) => {
      const k = it.match(/^([^:]{1,60}):/);
      return k && detex(k[1]) === cat;
    });
    if (!match) continue;
    const newList = match.replace(/^[^:]{1,60}:\s*/, "");
    if (detex(newList) !== detex(tex.slice(listStart, listEnd))) {
      edits.push({ start: listStart, end: listEnd, text: toTex(newList) });
      replaced++;
    }
  }

  if (final.summary && !original.summary) notes.push("The crew wrote a summary, but your template has no summary section, so it wasn't added.");

  // Apply from the end so offsets stay valid.
  let out = tex;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return { tex: out, replaced, notes };
}

export const isLatex = (s: string) => /\\documentclass/.test(s) && /\\begin\{document\}/.test(s);

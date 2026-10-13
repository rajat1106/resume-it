import type { Brief, QuillResult, Report, Resume, SproutResult, SquintResult, StepId } from "@/lib/schema";
import type { StepState } from "../useCrew";

const clip = (s: string, n = 46) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const q = (s: string) => `“${clip(s.replace(/^[-•*]\s*/, ""))}”`;

const STOP = new Set(
  "The A An And Or Of In On For With To We You Our Your What Who Nice Experience Strong Clear Design Build Own Partner Mentor Senior Platform Team Data Lead Production Infrastructure Lumenfold Logistics".split(" "),
);

/** Tech-ish terms from the JD (capitalised words, acronyms, things like C++ or dbt). */
export function jdKeywords(jd: string): string[] {
  const words = jd.match(/\b(?:[A-Z][A-Za-z0-9+#.]*[A-Za-z0-9+#]|dbt|[A-Z]{2,})\b/g) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const w of words) {
    const k = w.toLowerCase();
    if (STOP.has(w) || seen.has(k) || w.length < 2) continue;
    seen.add(k);
    out.push(w);
  }
  return out.slice(0, 24);
}

const bullets = (r?: Resume) => r?.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets)) ?? [];

/**
 * What each buddy is looking at right now, built from the real inputs of its step.
 * These are previews of the material, not the model's private reasoning.
 */
export function thoughtsFor(
  step: StepId,
  brief: Brief | null,
  steps: Record<StepId, StepState>,
): string[] {
  if (!brief) return [];
  const parsed = steps.parse.data as Resume | undefined;
  const edit = steps.edit.data as QuillResult | undefined;
  const review = steps.review.data as SproutResult | undefined;
  const flags = steps.factcheck.data as SquintResult | undefined;
  const cvLower = brief.cvText.toLowerCase();
  const jdLines = brief.jd.split("\n").map((l) => l.trim()).filter((l) => l.length > 12);

  switch (step) {
    case "parse":
      return brief.cvText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 12)
        .map((l) => `Reading ${q(l)}`);
    case "ats":
    case "rescore": {
      const kw = jdKeywords(brief.jd);
      const text = step === "rescore" && edit ? JSON.stringify(edit.resume).toLowerCase() : cvLower;
      return kw.map((k) => `Looking for ${k}… ${text.includes(k.toLowerCase()) ? "found ✔" : "missing ✘"}`);
    }
    case "edit":
      return bullets(parsed).map((b) => `Rewriting ${q(b)}`);
    case "review":
      return jdLines.map((l) => `Checking against ${q(l)}`);
    case "factcheck":
      return bullets(edit?.resume).map((b) => `Is this true? ${q(b)}`);
    case "recruiter":
      return [
        `Name & title: ${clip(parsed?.name ?? "…", 30)}`,
        parsed?.headline ? `Headline: ${q(parsed.headline)}` : "Headline…",
        "Last two roles & dates…",
        "Any gaps in the timeline?",
        "Education…",
        `Would ${brief.company || "they"} call back?`,
      ];
    case "revise": {
      const fixes = (flags?.flags ?? []).map((f) => `Fixing ${q(f.claim)}`);
      const sug = (review?.suggestions ?? []).filter((s) => !s.needsInfoFromUser).map((s) => `Applying: ${clip(s.suggestion)}`);
      return [...fixes, ...sug];
    }
  }
}

/** Harvey's previews while he writes the motivation letter. */
export function letterThoughts(brief: Brief | null, report: Report | null): string[] {
  const proofs = bullets(report?.final).slice(0, 4).map((b) => `Proof: ${q(b)}`);
  return [
    `Reading ${brief?.company || "the company"}'s profile…`,
    "What does this team actually need?",
    ...proofs,
    "No clichés. No “passionate”.",
    `Signing off as ${clip(report?.final.name ?? "you", 24)}`,
  ];
}

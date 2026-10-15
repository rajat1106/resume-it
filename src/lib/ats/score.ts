// Deterministic ATS scoring. Rachel (the LLM) extracts requirements and points at evidence;
// this file grounds that against the CV text and scores it the way an ATS pipeline works:
//   parse → knock-outs → literal keyword match (Taleo / iCIMS classic, recruiter searches)
//         → semantic match with recency (Workday HiredScore, iCIMS Coalesce, Oracle) → grade/tier.
import { resumeToPlainText } from "../render";
import type { KnockoutCheck, Requirement, RequirementMap, Resume, ScoredRequirement, ScoutResult } from "../schema";
import { yearsOfExperience } from "./experience";
import type { FileDiagnostics } from "./fileCheck";
import { containsTerm } from "./skills";

export const WEIGHTS = {
  must: 35,
  preferred: 10,
  literal: 15,
  experience: 15,
  title: 10,
  parse: 15,
} as const;

const MATCH_CREDIT = { exact: 1, equivalent: 0.9, related: 0.45, none: 0 } as const;
// Skills that only appear in a skills list count for less than skills shown in recent work.
const WHERE_WEIGHT = { current_role: 1, summary: 0.9, projects: 0.9, past_role: 0.85, education: 0.8, skills: 0.7, other: 0.7 } as const;

const KNOCKOUT_CATS = new Set(["experience_years", "education", "certification", "language", "location", "work_authorization"]);
const LITERAL_CATS = new Set(["hard_skill", "tool", "certification", "domain"]);

const STANDARD_HEADINGS =
  /^(summary|profile|professional summary|about( me)?|objective|experience|work experience|professional experience|employment( history)?|career history|education|skills|technical skills|core skills|key skills|competencies|projects|certifications?|licenses?( & certifications)?|awards|achievements|publications|languages|volunteer(ing)?|leadership|interests|references|training|courses)$/i;

function grounded(req: Requirement, cvText: string): ScoredRequirement {
  // Literal check in code, independent of the model.
  let literal: string | null = null;
  for (const k of req.keywords) {
    literal = containsTerm(cvText, k);
    if (literal) break;
  }
  let match = req.match;
  if (match === "none" && literal) match = "equivalent"; // the model missed it; the text has it
  if (match === "exact" && !literal && LITERAL_CATS.has(req.category)) match = "equivalent"; // "exact" means the words are there
  const best = req.evidence.reduce((w, e) => Math.max(w, WHERE_WEIGHT[e.where]), match === "none" ? 0 : 0.7);
  const credit = MATCH_CREDIT[match] * (match === "none" ? 0 : best);
  return { ...req, match, literal, credit };
}

function textChecks(r: Resume, text: string): { section: string[]; format: string[]; penalty: number } {
  const section: string[] = [];
  const format: string[] = [];
  let penalty = 0;
  const contact = [r.contact.join(" "), text.slice(0, 600)].join(" ");
  if (!/[\w.+-]+@[\w-]+\.[\w.]+/.test(contact)) {
    format.push("No email address found near the top. Recruiters can't contact you and parsers flag the profile as incomplete.");
    penalty += 25;
  }
  if (!/\+?\d[\d\s().-]{7,}\d/.test(contact)) {
    format.push("No phone number found.");
    penalty += 6;
  }
  const odd = r.sections.map((s) => s.title.trim()).filter((t) => !STANDARD_HEADINGS.test(t.replace(/[&:]/g, " ").replace(/\s+/g, " ").trim()));
  if (odd.length) {
    section.push(`Non-standard section heading${odd.length > 1 ? "s" : ""}: ${odd.map((o) => `"${o}"`).join(", ")}. ATS map sections by familiar names (Experience, Education, Skills…).`);
    penalty += Math.min(12, odd.length * 4);
  }
  if (!r.sections.some((s) => /skill|competenc/i.test(s.title))) {
    section.push("No dedicated Skills section. Most ATS extract a skills field from it, and recruiters filter on it.");
    penalty += 8;
  }
  if (!r.sections.some((s) => /experience|employment|career/i.test(s.title))) {
    section.push("No section titled Experience / Work Experience. Work history may not be parsed into job fields.");
    penalty += 12;
  }
  const metas = r.sections.flatMap((s) => s.entries.map((e) => e.meta)).filter(Boolean);
  const styles = new Set(metas.map((m) => (/\d{1,2}[/.]\d{4}/.test(m) ? "numeric" : /[a-z]{3}/i.test(m) ? "month-name" : "year-only")));
  if (styles.size > 1) {
    format.push("Mixed date formats (e.g. 'Mar 2021' and '03/2021'). Use one style, ideally 'Mon YYYY – Mon YYYY'.");
    penalty += 4;
  }
  const missingDates = r.sections
    .filter((s) => /experience|employment/i.test(s.title))
    .flatMap((s) => s.entries)
    .filter((e) => !/\d{4}/.test(e.meta)).length;
  if (missingDates) {
    format.push(`${missingDates} role${missingDates > 1 ? "s" : ""} without a year. ATS compute tenure from dates; missing dates read as gaps.`);
    penalty += 6;
  }
  const bullets = r.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets));
  const long = bullets.filter((b) => b.split(/\s+/).length > 45).length;
  if (long) {
    format.push(`${long} bullet${long > 1 ? "s" : ""} over 45 words. Recruiters skim; aim for 1–2 lines.`);
    penalty += 3;
  }
  const words = text.split(/\s+/).length;
  if (words > 1100) {
    format.push(`About ${words} words: long for most roles (aim for ~450–850).`);
    penalty += 4;
  }
  return { section, format, penalty };
}

/** The fixed part of a requisition: what the job asks for, independent of any CV. */
export type Requisition = Pick<RequirementMap, "jobTitle" | "seniority"> & {
  requirements: Pick<Requirement, "text" | "category" | "importance" | "keywords" | "yearsRequired">[];
};

export function requisitionOf(map: Pick<RequirementMap, "jobTitle" | "seniority" | "requirements">): Requisition {
  return {
    jobTitle: map.jobTitle,
    seniority: map.seniority,
    requirements: map.requirements.map(({ text, category, importance, keywords, yearsRequired }) => ({ text, category, importance, keywords, yearsRequired })),
  };
}

/**
 * Re-scores must use the same requisition as the first scan (a real ATS scores every
 * candidate against one fixed requisition). Copies the frozen requirements back over the
 * model's output, keeping only its evidence and match for each.
 */
export function pinRequisition(map: RequirementMap, req: Requisition): RequirementMap {
  const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const byText = new Map(map.requirements.map((r) => [key(r.text), r]));
  return {
    ...map,
    jobTitle: req.jobTitle,
    seniority: req.seniority,
    requirements: req.requirements.map((fixed, i) => {
      const got = byText.get(key(fixed.text)) ?? (map.requirements.length === req.requirements.length ? map.requirements[i] : undefined);
      return { ...fixed, evidence: got?.evidence ?? [], match: got?.match ?? "none", note: got?.note ?? "" };
    }),
  };
}

export function computeAts(map: RequirementMap, resume: Resume, file?: FileDiagnostics | null): ScoutResult {
  const text = resumeToPlainText(resume);
  const reqs = map.requirements.map((r) => grounded(r, text));
  const exp = yearsOfExperience(resume);
  const yearsReq = reqs.filter((r) => r.category === "experience_years" && r.yearsRequired).map((r) => r.yearsRequired!);
  const yearsRequired = yearsReq.length ? Math.max(...yearsReq) : null;

  // ---- Knock-outs (what iCIMS / Workday prescreening questions check) ----
  const knockouts: KnockoutCheck[] = reqs
    .filter((r) => KNOCKOUT_CATS.has(r.category) && r.importance === "must")
    .map((r) => {
      if (r.category === "experience_years" && r.yearsRequired) {
        const ok = exp.years >= r.yearsRequired;
        const near = exp.years >= r.yearsRequired - 1;
        return {
          requirement: r.text,
          status: ok ? "met" : near ? "unknown" : "risk",
          note: `CV dates add up to ~${exp.years} years of non-intern experience${exp.internships ? ` (+${exp.internships} internship${exp.internships > 1 ? "s" : ""})` : ""}; JD asks for ${r.yearsRequired}+.`,
        };
      }
      if (r.category === "location" || r.category === "work_authorization")
        return {
          requirement: r.text,
          status: r.match === "none" ? "unknown" : "met",
          note: r.match === "none" ? "Not stated on the CV. Expect a yes/no screening question; answer it honestly on the form." : r.note,
        };
      return { requirement: r.text, status: r.match === "none" ? "risk" : r.match === "related" ? "unknown" : "met", note: r.note };
    });
  const knockedOut = knockouts.filter((k) => k.status === "risk");

  // ---- Requirement coverage (semantic, with recency) ----
  const scorable = reqs.filter((r) => !["location", "work_authorization", "experience_years"].includes(r.category));
  const avg = (xs: ScoredRequirement[]) => (xs.length ? (xs.reduce((a, r) => a + r.credit, 0) / xs.length) * 100 : 100);
  const musts = scorable.filter((r) => r.importance === "must");
  const prefs = scorable.filter((r) => r.importance === "preferred");
  const mustScore = avg(musts.length ? musts : scorable);
  const prefScore = prefs.length ? avg(prefs) : mustScore;

  // ---- Literal keyword coverage (older ATS + recruiter boolean search) ----
  const lit = reqs.filter((r) => LITERAL_CATS.has(r.category));
  const litFound = lit.filter((r) => r.literal).length;
  const literalScore = lit.length ? (litFound / lit.length) * 100 : 100;

  // ---- Experience ----
  const expScore = yearsRequired ? Math.min(1, exp.years / yearsRequired) * 100 : exp.years > 0 ? 90 : 60;

  // ---- Title / searchability ----
  const jdTitle = map.jobTitle.replace(/\(.*?\)|[-–—|,].*$/g, "").trim();
  const titleText = [resume.headline, ...resume.sections.flatMap((s) => s.entries.map((e) => e.title))].join(" | ");
  const titleInCv = !!jdTitle && !!containsTerm(titleText, jdTitle);
  const titleScore = Math.max(titleInCv ? 100 : 0, { same: 95, close: 70, different: 35 }[map.titleMatch.verdict]);

  // ---- Parse & format ----
  const checks = textChecks(resume, text);
  const fileIssues = file?.issues ?? [];
  const filePenalty = fileIssues.reduce((a, i) => a + ({ high: 25, medium: 10, low: 3 } as const)[i.severity], 0);
  const parseScore = Math.max(0, 100 - checks.penalty - filePenalty);

  let score =
    (mustScore * WEIGHTS.must +
      prefScore * WEIGHTS.preferred +
      literalScore * WEIGHTS.literal +
      expScore * WEIGHTS.experience +
      titleScore * WEIGHTS.title +
      parseScore * WEIGHTS.parse) /
    100;
  if (knockedOut.length) score = Math.min(score, 55); // a failed must-have screens you out before ranking
  score = Math.round(score);

  const grade = score >= 80 ? "A" : score >= 65 ? "B" : score >= 50 ? "C" : "D";
  const tier = score >= 80 ? "Strong" : score >= 65 ? "Good" : score >= 50 ? "Partial" : "Limited";

  const primary = (r: ScoredRequirement) => r.keywords[0] ?? r.text;
  const order = (r: ScoredRequirement) => (r.importance === "must" ? 0 : 1);
  const kwReqs = reqs.filter((r) => !["location", "work_authorization", "responsibility"].includes(r.category));

  return {
    score,
    breakdown: [
      { category: "Must-have requirements", score: Math.round(mustScore), weight: WEIGHTS.must, note: `${musts.filter((r) => r.credit > 0.5).length}/${musts.length} must-haves clearly evidenced (recent roles count more than a skills list).` },
      { category: "Nice-to-haves", score: Math.round(prefScore), weight: WEIGHTS.preferred, note: `${prefs.filter((r) => r.credit > 0.5).length}/${prefs.length} preferred items evidenced.` },
      { category: "Exact keyword match", score: Math.round(literalScore), weight: WEIGHTS.literal, note: `${litFound}/${lit.length} skill terms appear in the JD's wording or a standard alias (what recruiter searches and older ATS match).` },
      { category: "Experience", score: Math.round(expScore), weight: WEIGHTS.experience, note: yearsRequired ? `~${exp.years} yrs on the CV vs ${yearsRequired}+ required.` : `~${exp.years} yrs on the CV; no explicit requirement.` },
      { category: "Job title match", score: Math.round(titleScore), weight: WEIGHTS.title, note: titleInCv ? `"${jdTitle}" appears in your headline or job titles.` : map.titleMatch.note },
      { category: "Parse & format", score: Math.round(parseScore), weight: WEIGHTS.parse, note: fileIssues.length || checks.penalty ? `${fileIssues.length + checks.format.length + checks.section.length} issue(s) that can break parsing or readability.` : "Clean, parseable structure." },
    ],
    matchedKeywords: kwReqs.filter((r) => r.credit > 0.5).sort((a, b) => order(a) - order(b)).map(primary),
    missingKeywords: kwReqs.filter((r) => r.credit <= 0.5 && !r.literal).sort((a, b) => order(a) - order(b)).map(primary),
    weakKeywords: kwReqs.filter((r) => r.credit <= 0.5 && r.literal).sort((a, b) => order(a) - order(b)).map(primary),
    sectionIssues: checks.section,
    formatIssues: [...fileIssues.map((i) => `${i.issue} Fix: ${i.fix}`), ...checks.format],
    summary: map.summary,
    jobTitle: map.jobTitle,
    requirements: reqs,
    knockouts,
    experience: { years: exp.years, required: yearsRequired, internships: exp.internships },
    platforms: {
      workday: { grade, fit: map.fit, gaps: map.gaps },
      greenhouse: { tier },
      icims: {
        qualified: !knockedOut.length,
        reason: knockedOut.length ? `Would likely be dispositioned as unqualified: ${knockedOut.map((k) => k.requirement).join("; ")}.` : "Passes the must-have requirements it can check.",
      },
      literal: { score: Math.round(literalScore), found: litFound, total: lit.length },
    },
    searchability: {
      titleInCv,
      note: titleInCv
        ? "Recruiters searching the ATS by this job title will find you."
        : `Recruiters often search by title. "${jdTitle}" isn't in your headline or titles; add it to the headline if it truthfully describes you.`,
    },
  };
}

import { z } from "zod";
import { PROVIDERS } from "./config";
import { AgentPrefsSchema } from "./modelPrefs";

// ---------- Structured CV (every agent reads/writes this) ----------

export const EntrySchema = z.object({
  title: z.string(),
  org: z.string(),
  meta: z.string().describe("Dates, e.g. 'Jan 2021 – Present'"),
  location: z.string(),
  bullets: z.array(z.string()),
});

export const SectionSchema = z.object({
  title: z.string(),
  entries: z.array(EntrySchema),
  items: z.array(z.string()).describe("Skill lines like 'Data: Kafka, SQL, Python'"),
});

export const ResumeSchema = z.object({
  name: z.string(),
  headline: z.string(),
  contact: z.array(z.string()),
  summary: z.string(),
  sections: z.array(SectionSchema),
});

export type Resume = z.infer<typeof ResumeSchema>;
export type Entry = z.infer<typeof EntrySchema>;
export type Section = z.infer<typeof SectionSchema>;

// ---------- Agent outputs ----------

// Rachel (LLM) maps every job requirement to evidence in the CV; code then scores it
// deterministically (src/lib/ats/score.ts), the way an ATS pipeline would.
export const REQ_CATEGORIES = [
  "hard_skill",
  "tool",
  "soft_skill",
  "certification",
  "education",
  "experience_years",
  "domain",
  "language",
  "location",
  "work_authorization",
  "responsibility",
] as const;
export const EVIDENCE_WHERE = ["summary", "current_role", "past_role", "projects", "skills", "education", "other"] as const;

export const RequirementSchema = z.object({
  text: z.string().describe("The requirement in a few words, as the JD states it"),
  category: z.enum(REQ_CATEGORIES),
  importance: z.enum(["must", "preferred"]),
  keywords: z.array(z.string()).describe("Exact JD wording first, then standard equivalents a recruiter would search for"),
  yearsRequired: z.number().nullable().describe("Only for experience_years requirements; otherwise null"),
  evidence: z.array(z.object({ quote: z.string().describe("Verbatim from the CV"), where: z.enum(EVIDENCE_WHERE) })),
  match: z.enum(["exact", "equivalent", "related", "none"]),
  note: z.string(),
});
export type Requirement = z.infer<typeof RequirementSchema>;

export const ScoutSchema = z.object({
  jobTitle: z.string(),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "principal", "manager", "director", "executive", "unspecified"]),
  requirements: z.array(RequirementSchema),
  titleMatch: z.object({ cvTitles: z.array(z.string()), verdict: z.enum(["same", "close", "different"]), note: z.string() }),
  companyFit: z.object({ score: z.number().describe("0-100"), note: z.string() }),
  fit: z.array(z.string()).describe("Workday-style Fit statements: why this candidate matches"),
  gaps: z.array(z.string()).describe("Workday-style Gap statements: what is missing or unclear"),
  summary: z.string(),
});
export type RequirementMap = z.infer<typeof ScoutSchema>;

export type KnockoutCheck = { requirement: string; status: "met" | "risk" | "unknown"; note: string };
export type ScoredRequirement = Requirement & { literal: string | null; credit: number };

/** The computed ATS report (what the UI shows as Rachel's result). */
export type ScoutResult = {
  score: number;
  breakdown: { category: string; score: number; weight: number; note: string }[];
  matchedKeywords: string[];
  missingKeywords: string[];
  /** On the CV, but only weakly (e.g. listed without use, or "basic"). */
  weakKeywords?: string[];
  sectionIssues: string[];
  formatIssues: string[];
  summary: string;
  jobTitle: string;
  requirements: ScoredRequirement[];
  knockouts: KnockoutCheck[];
  experience: { years: number; required: number | null; internships: number };
  platforms: {
    workday: { grade: "A" | "B" | "C" | "D"; fit: string[]; gaps: string[] };
    greenhouse: { tier: "Strong" | "Good" | "Partial" | "Limited" };
    icims: { qualified: boolean; reason: string };
    literal: { score: number; found: number; total: number };
  };
  searchability: { titleInCv: boolean; note: string };
};

export const ChangeSchema = z.object({
  section: z.string(),
  before: z.string(),
  after: z.string(),
  why: z.string(),
});
export type Change = z.infer<typeof ChangeSchema>;

export const QuillSchema = z.object({
  resume: ResumeSchema,
  changes: z.array(ChangeSchema),
  questions: z.array(z.string()).describe("Things only the candidate can answer; empty on the first pass"),
});
export type QuillResult = z.infer<typeof QuillSchema>;

export const Priority = z.enum(["high", "medium", "low"]);

export const SproutSchema = z.object({
  suggestions: z.array(
    z.object({
      priority: Priority,
      area: z.string(),
      suggestion: z.string(),
      needsInfoFromUser: z.boolean(),
    }),
  ),
  cut: z.array(z.string()),
  reorder: z.string(),
});
export type SproutResult = z.infer<typeof SproutSchema>;

export const SquintSchema = z.object({
  flags: z.array(
    z.object({
      severity: Priority,
      claim: z.string(),
      issue: z.string(),
      fix: z.string(),
    }),
  ),
  verdict: z.string(),
});
export type SquintResult = z.infer<typeof SquintSchema>;

export const PipSchema = z.object({
  sixSecondImpression: z.string(),
  verdict: z.enum(["interview", "maybe", "reject"]),
  reasons: z.array(z.string()),
  strongest: z.string(),
  weakest: z.string(),
});
export type PipResult = z.infer<typeof PipSchema>;

export const LetterSchema = z.object({
  letter: z.string(),
  subject: z.string(),
  factsUsed: z.array(z.string()),
  placeholders: z.array(z.string()),
});
export type LetterResult = z.infer<typeof LetterSchema>;

export const ScreeningSchema = z.object({
  answers: z.array(
    z.object({
      question: z.string(),
      answer: z.string().describe("Ready to paste; a [bracketed placeholder] when only the candidate knows"),
      needsYou: z.boolean(),
    }),
  ),
});
export type ScreeningResult = z.infer<typeof ScreeningSchema>;

// ---------- Brief / run ----------

export const BriefSchema = z.object({
  role: z.string().default(""),
  company: z.string().default(""),
  companyProfile: z.string().default(""),
  jd: z.string().min(1, "Job description is required"),
  cvText: z.string().min(1, "CV text is required"),
  loops: z.union([z.literal(1), z.literal(2)]).default(1),
  mode: z.enum(["tailor", "score"]).default("tailor"),
  provider: z.enum(PROVIDERS).optional(),
  /** Layout problems found in the uploaded file (columns, tables, text boxes…). */
  fileDiagnostics: z
    .object({
      kind: z.enum(["pdf", "docx", "tex", "text"]),
      pages: z.number().optional(),
      issues: z.array(z.object({ severity: z.enum(["high", "medium", "low"]), issue: z.string(), fix: z.string() })),
    })
    .nullable()
    .optional(),
  /** Per-buddy model + effort (Claude Code / Claude API engines). */
  prefs: AgentPrefsSchema.optional(),
});
export type Brief = z.infer<typeof BriefSchema>;

export type StepId =
  | "parse"
  | "ats"
  | "edit"
  | "review"
  | "factcheck"
  | "recruiter"
  | "revise"
  | "rescore";

export type Usage = {
  agent: string;
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
};

export type Report = {
  original: Resume;
  atsBefore?: ScoutResult;
  edit?: QuillResult;
  review?: SproutResult;
  factcheck?: SquintResult;
  recruiter?: PipResult;
  revisions: QuillResult[];
  atsAfter?: ScoutResult;
  final: Resume;
  /** Questions the candidate answered (their answers count as facts from then on). */
  answers?: { question: string; answer: string }[];
  /** Harvey's motivation letter, if one was written. */
  letter?: LetterResult;
  usage: Usage[];
};

export const AnswersSchema = z.object({
  brief: BriefSchema,
  report: z.custom<Report>((v) => !!v && typeof v === "object" && "original" in (v as object) && "final" in (v as object)),
  answers: z.array(z.object({ question: z.string(), answer: z.string() })),
});

// Events streamed from /api/run (and /api/answers) to the browser.
// `source` names who hands the CV to the step when it isn't the usual buddy (e.g. "you" with answers).
export type CrewEvent =
  | { type: "step"; step: StepId; status: "working"; agent: string; message: string; loop?: number; source?: string }
  | { type: "step"; step: StepId; status: "done"; agent: string; message: string; loop?: number; data: unknown }
  | { type: "step"; step: StepId; status: "error"; agent: string; message: string; loop?: number }
  | { type: "usage"; usage: Usage }
  | { type: "complete"; report: Report }
  | { type: "error"; message: string };

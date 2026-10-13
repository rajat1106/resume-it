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

export const ScoutSchema = z.object({
  score: z.number().describe("Overall ATS match 0-100"),
  breakdown: z
    .array(
      z.object({
        category: z.enum([
          "Keyword match",
          "Skills coverage",
          "Experience relevance",
          "Seniority fit",
          "Company fit",
          "Format & parseability",
        ]),
        score: z.number().describe("0-100"),
        weight: z.number().describe("Weight in percent; all weights sum to 100"),
        note: z.string(),
      }),
    )
    .describe("One row per category, in the order listed in the enum"),
  matchedKeywords: z.array(z.string()),
  missingKeywords: z.array(z.string()),
  sectionIssues: z.array(z.string()),
  formatIssues: z.array(z.string()),
  summary: z.string(),
});
export type ScoutResult = z.infer<typeof ScoutSchema>;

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

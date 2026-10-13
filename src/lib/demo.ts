// A scripted crew run on the fictional example, for "Watch a demo". No AI calls.
import type { LetterResult, CrewEvent, QuillResult, Report, Resume, ScoutResult, SproutResult, SquintResult, PipResult } from "./schema";
import { SEED } from "./seed";

const original: Resume = {
  name: "JORDAN QUILLBY (fictional example)",
  headline: "Data Engineer",
  contact: ["jordan.quillby@example.com", "+44 7700 900123", "Leeds, UK", "linkedin.com/in/jordan-quillby-example"],
  summary: "Data engineer with 6 years of experience building pipelines and warehouses. I like making data reliable and easy to use.",
  sections: [
    {
      title: "Experience",
      entries: [
        {
          title: "Data Engineer",
          org: "Parcelwise (fictional)",
          meta: "Mar 2021 – Present",
          location: "Leeds",
          bullets: [
            "Responsible for the data pipelines that feed the delivery tracking dashboards",
            "Worked on moving our batch jobs from cron scripts to Airflow, about 60 DAGs in total",
            "Built Kafka consumers in Python to ingest courier GPS events into our S3 data lake",
            "Helped set up dbt for the analytics team and wrote a lot of the core models in Snowflake",
          ],
        },
      ],
      items: [],
    },
    { title: "Skills", entries: [], items: ["Python, SQL, Airflow, Kafka, dbt, Snowflake, Postgres, AWS (S3, Lambda), Docker, Git", "Terraform (basic)"] },
  ],
};

const edited: Resume = {
  ...original,
  headline: "Data Engineer · Streaming & Warehouse Platforms",
  summary: "Data engineer with 6 years building streaming and batch pipelines (Kafka, Airflow) and dbt + Snowflake warehouses, with on-call ownership of a production data platform.",
  sections: [
    {
      ...original.sections[0],
      entries: [
        {
          ...original.sections[0].entries[0],
          bullets: [
            "Own the pipelines feeding delivery-tracking dashboards, including on-call for the data platform",
            "Migrated ~60 batch jobs from cron scripts to Airflow DAGs",
            "Built Python Kafka consumers streaming courier GPS events into an S3 data lake",
            "Set up dbt for the analytics team and wrote core Snowflake models",
          ],
        },
      ],
    },
    { title: "Skills", entries: [], items: ["Data: Python, SQL, Kafka, Airflow, dbt, Snowflake, Postgres", "Cloud & infra: AWS (S3, Lambda), Docker, Terraform (basic), Git"] },
  ],
};

const atsBefore: ScoutResult = {
  score: 61,
  breakdown: [
    { category: "Keyword match", score: 58, weight: 30, note: "Kafka, Airflow, dbt, Snowflake present; Spark and Great Expectations missing." },
    { category: "Skills coverage", score: 65, weight: 20, note: "Core stack covered; Terraform only basic." },
    { category: "Experience relevance", score: 70, weight: 20, note: "Streaming + warehouse work is directly relevant." },
    { category: "Seniority fit", score: 55, weight: 10, note: "Mentoring shown, but little design leadership." },
    { category: "Company fit", score: 60, weight: 10, note: "Delivery/logistics domain is a plus." },
    { category: "Format & parseability", score: 50, weight: 10, note: "Vague verbs; skills in one long line." },
  ],
  matchedKeywords: ["Python", "SQL", "Kafka", "Airflow", "dbt", "Snowflake", "AWS"],
  missingKeywords: ["Spark", "Great Expectations", "Kubernetes", "data quality", "lineage", "design reviews"],
  sectionIssues: ["Summary doesn't target the role"],
  formatIssues: ["Skills listed as one long line"],
  summary: "Solid stack overlap, but bullets undersell ownership and the JD's data-quality focus is invisible.",
};
const atsAfter: ScoutResult = {
  ...atsBefore,
  score: 74,
  missingKeywords: ["Spark", "Great Expectations", "Kubernetes"],
  summary: "Clearer ownership and grouped skills; remaining gaps are skills the CV doesn't show.",
};
const changes = original.sections[0].entries[0].bullets.map((b, i) => ({
  section: "Experience",
  before: b,
  after: edited.sections[0].entries[0].bullets[i],
  why: "Mirror the JD's ownership language with a stronger verb",
}));
const edit: QuillResult = { resume: edited, changes, questions: [] };
const review: SproutResult = {
  suggestions: [
    { priority: "high", area: "Experience", suggestion: "Say how much data the Kafka consumers handle (events/day).", needsInfoFromUser: true },
    { priority: "medium", area: "Skills", suggestion: "Group skills by area so an ATS finds them.", needsInfoFromUser: false },
  ],
  cut: [],
  reorder: "",
};
const factcheck: SquintResult = {
  flags: [
    { severity: "high", claim: "Own the pipelines… including on-call", issue: "Original says 'responsible for' and 'on the on-call rota': 'own' is a stretch.", fix: "Use 'Maintain' and keep on-call as a separate fact." },
  ],
  verdict: "Mostly faithful; one ownership stretch.",
};
const recruiter: PipResult = {
  sixSecondImpression: "Data engineer, 6 years, the right stack. I'd keep reading.",
  verdict: "interview",
  reasons: ["Kafka + Airflow + dbt + Snowflake match the core stack", "Logistics-adjacent domain"],
  strongest: "Hands-on streaming + warehouse experience",
  weakest: "No numbers on scale or impact",
};
const final: QuillResult = {
  resume: {
    ...edited,
    sections: [
      {
        ...edited.sections[0],
        entries: [
          {
            ...edited.sections[0].entries[0],
            bullets: ["Maintain the pipelines feeding delivery-tracking dashboards; on the data-platform on-call rota", ...edited.sections[0].entries[0].bullets.slice(1)],
          },
        ],
      },
      edited.sections[1],
    ],
  },
  changes: [{ section: "Experience", before: changes[0].after, after: "Maintain the pipelines feeding delivery-tracking dashboards; on the data-platform on-call rota", why: "Squint flag: 'own' overstated the original" }],
  questions: ["Roughly how many GPS events per day do the Kafka consumers handle?", "How big was the team you mentored in, and did you lead any design reviews?"],
};

const report: Report = { original, atsBefore, edit, review, factcheck, recruiter, revisions: [final], atsAfter, final: final.resume, usage: [] };

/** [delay ms before the event, event] */
export const DEMO_SCRIPT: [number, CrewEvent][] = [
  [400, { type: "step", step: "parse", status: "working", agent: "parser", message: "Unfolding your CV into tidy sections…" }],
  [5000, { type: "step", step: "parse", status: "done", agent: "parser", message: "2 sections · 1 entry", data: original }],
  [200, { type: "step", step: "ats", status: "working", agent: "scout", message: "Reading your CV the way Workday would…" }],
  [9000, { type: "step", step: "ats", status: "done", agent: "scout", message: "61/100 · 6 keywords missing", data: atsBefore }],
  [200, { type: "step", step: "edit", status: "working", agent: "quill", message: "Sharpening bullets to match the JD's language…" }],
  [9000, { type: "step", step: "edit", status: "done", agent: "quill", message: "5 changes", data: edit }],
  [200, { type: "step", step: "review", status: "working", agent: "sprout", message: "Looking for gaps against the JD…" }],
  [50, { type: "step", step: "factcheck", status: "working", agent: "squint", message: "Comparing every claim against the original…" }],
  [50, { type: "step", step: "recruiter", status: "working", agent: "pip", message: "Giving it the six-second skim…" }],
  [12000, { type: "step", step: "review", status: "done", agent: "sprout", message: "2 suggestions · 1 high", data: review }],
  [1500, { type: "step", step: "recruiter", status: "done", agent: "pip", message: "Verdict: interview", data: recruiter }],
  [1500, { type: "step", step: "factcheck", status: "done", agent: "squint", message: "1 flag · 1 high", data: factcheck }],
  [300, { type: "step", step: "revise", status: "working", agent: "quill", message: "Folding in everyone's feedback…", loop: 1 }],
  [11000, { type: "step", step: "revise", status: "done", agent: "quill", message: "1 change · 2 questions for you", loop: 1, data: final }],
  [200, { type: "step", step: "rescore", status: "working", agent: "scout", message: "Re-scoring the final version…", loop: 1 }],
  [7000, { type: "step", step: "rescore", status: "done", agent: "scout", message: "61 → 74 · 3 still missing", loop: 1, data: atsAfter }],
  [300, { type: "complete", report }],
];

export const DEMO_BRIEF = { ...SEED, loops: 1 as const, mode: "tailor" as const };

export const DEMO_LETTER: LetterResult = {
  subject: "Senior Data Engineer, Platform team – Jordan Quillby",
  letter: `Dear [Hiring Manager's name],

Lumenfold's pricing and ETA models only work if the data underneath them arrives on time and can be trusted. That's the part of data engineering I've spent the last six years on, most recently at Parcelwise, where I maintain the pipelines behind our delivery-tracking dashboards and sit on the data-platform on-call rota.

Two pieces of that work map closely to your Platform team. I built the Python Kafka consumers that stream courier GPS events into our S3 data lake, so I know what it takes to keep a streaming feed healthy when the dashboards depend on it. And I moved roughly 60 batch jobs off cron scripts and onto Airflow, which taught me as much about migrating people's habits as about DAGs.

I also set up dbt for our analytics team and wrote many of the core Snowflake models. Your job description talks about data quality and lineage so analysts and ML engineers can trust the data. That's the problem I'd want to own next, and I'd bring the habit of writing tests before anyone asks for them.

I'd welcome the chance to talk about the platform you're building and where I could help.

Kind regards,
Jordan Quillby`,
  factsUsed: ["Kafka consumers into S3", "~60 Airflow DAGs", "dbt + Snowflake models", "on-call rota"],
  placeholders: ["[Hiring Manager's name]"],
};

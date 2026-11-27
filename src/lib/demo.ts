// A scripted crew run on the fictional example, for "Watch a demo". No AI calls.
import { computeAts } from "./ats/score";
import type { RequirementMap, LetterResult, CrewEvent, QuillResult, Report, Resume, ScoutResult, SproutResult, SquintResult, PipResult } from "./schema";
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
            "Mentored two junior engineers",
          ],
        },
        {
          title: "Junior Data Engineer",
          org: "Brightledger Finance (fictional)",
          meta: "Jul 2018 – Feb 2021",
          location: "Manchester",
          bullets: [
            "Maintained Python ETL scripts that loaded bank transaction files into Postgres",
            "Reduced nightly load time from 5 hours to 1.5 hours by rewriting the slowest scripts",
            "Set up basic data validation checks that caught bad files before loading",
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
            "Mentored two junior engineers",
          ],
        },
        {
          ...original.sections[0].entries[1],
          bullets: [
            "Cut the nightly load from 5 hours to 1.5 hours by rewriting the slowest Python ETL scripts into Postgres",
            "Built data quality checks that caught bad bank-transaction files before loading",
          ],
        },
      ],
    },
    { title: "Skills", entries: [], items: ["Data: Python, SQL, Kafka, Airflow, dbt, Snowflake, Postgres, data quality checks", "Cloud & infra: AWS (S3, Lambda), Docker, Terraform (basic), Git"] },
  ],
};

type Req = RequirementMap["requirements"][number];
const R = (
  text: string,
  category: Req["category"],
  importance: Req["importance"],
  keywords: string[],
  match: Req["match"],
  evidence: Req["evidence"] = [],
  note = "",
  yearsRequired: number | null = null,
): Req => ({ text, category, importance, keywords, yearsRequired, evidence, match, note });

const demoMap = (edited: boolean): RequirementMap => ({
  jobTitle: "Senior Data Engineer",
  seniority: "senior",
  requirements: [
    R("5+ years in data engineering", "experience_years", "must", ["data engineering"], "exact", [{ quote: "Data Engineer — Parcelwise", where: "current_role" }], "", 5),
    R("Strong Python", "hard_skill", "must", ["Python"], "exact", [{ quote: "Built Kafka consumers in Python", where: "current_role" }]),
    R("Strong SQL", "hard_skill", "must", ["SQL"], "exact", [{ quote: "Wrote SQL reports for the finance team", where: "past_role" }]),
    R("Production streaming (Kafka)", "tool", "must", ["Kafka", "streaming"], "exact", [{ quote: "Kafka consumers … courier GPS events", where: "current_role" }]),
    R("dbt + cloud data warehouse", "tool", "must", ["dbt", "Snowflake"], "exact", [{ quote: "set up dbt … core models in Snowflake", where: "current_role" }]),
    R("Terraform and AWS", "tool", "must", ["Terraform", "AWS"], "related", [{ quote: "Terraform (basic)", where: "skills" }], "Terraform listed as basic only."),
    R("Airflow orchestration", "tool", "must", ["Airflow"], "exact", [{ quote: "moving our batch jobs … to Airflow, about 60 DAGs", where: "current_role" }]),
    R("Spark", "tool", "must", ["Spark"], "none", [], "Not on the CV."),
    R("Data quality monitoring & lineage", "responsibility", "must", ["data quality", "lineage"], edited ? "equivalent" : "related", [{ quote: edited ? "Built data quality checks that caught bad … files" : "basic data validation checks", where: "past_role" }], "Lineage not shown."),
    R("Lead projects across teams / mentor", "soft_skill", "must", ["mentoring", "cross-functional collaboration"], "equivalent", [{ quote: "Mentored two junior engineers", where: "current_role" }]),
    R("Clear written communication", "soft_skill", "must", ["communication"], edited ? "equivalent" : "related", edited ? [{ quote: "Data engineer with 6 years building streaming and batch pipelines…", where: "summary" }] : [], "Shown through concise writing rather than stated."),
    R("Logistics / marketplace domain", "domain", "preferred", ["logistics"], edited ? "exact" : "equivalent", [{ quote: "delivery tracking dashboards", where: "current_role" }]),
    R("Great Expectations or similar", "tool", "preferred", ["Great Expectations"], "none"),
    R("Kubernetes", "tool", "preferred", ["Kubernetes"], "none"),
  ],
  titleMatch: { cvTitles: ["Data Engineer", "Junior Data Engineer"], verdict: "close", note: "Data Engineer vs Senior Data Engineer." },
  companyFit: { score: 75, note: "Delivery-tracking data maps to freight-tech." },
  fit: ["Six years of hands-on pipeline work with the JD's core stack: Kafka, Airflow, dbt, Snowflake.", "Delivery and logistics data is directly relevant to a freight marketplace."],
  gaps: ["No Spark or Kubernetes.", "Data quality and lineage only hinted at (basic validation checks).", "Terraform listed as basic; senior-level ownership is implied rather than shown."],
  summary: edited
    ? "Clearer ownership, the JD's wording and grouped skills; remaining gaps are skills the CV doesn't show."
    : "Strong stack overlap, but the bullets undersell ownership and the JD's data-quality focus is barely visible.",
});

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
          edited.sections[0].entries[1],
        ],
      },
      edited.sections[1],
    ],
  },
  changes: [{ section: "Experience", before: changes[0].after, after: "Maintain the pipelines feeding delivery-tracking dashboards; on the data-platform on-call rota", why: "Squint flag: 'own' overstated the original" }],
  questions: ["Roughly how many GPS events per day do the Kafka consumers handle?", "How big was the team you mentored in, and did you lead any design reviews?"],
};

const atsBefore: ScoutResult = computeAts(demoMap(false), original);
const atsAfter: ScoutResult = computeAts(demoMap(true), final.resume);

const report: Report = { original, atsBefore, edit, review, factcheck, recruiter, revisions: [final], atsAfter, final: final.resume, usage: [] };

/** [delay ms before the event, event] */
export const DEMO_SCRIPT: [number, CrewEvent][] = [
  [400, { type: "step", step: "parse", status: "working", agent: "parser", message: "Unfolding your CV into tidy sections…" }],
  [5000, { type: "step", step: "parse", status: "done", agent: "parser", message: "2 sections · 1 entry", data: original }],
  [200, { type: "step", step: "ats", status: "working", agent: "scout", message: "Reading your CV the way Workday would…" }],
  [9000, { type: "step", step: "ats", status: "done", agent: "scout", message: `${atsBefore.score}/100 · ${atsBefore.missingKeywords.length} keywords missing`, data: atsBefore }],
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
  [7000, { type: "step", step: "rescore", status: "done", agent: "scout", message: `${atsBefore.score} → ${atsAfter.score} · ${atsAfter.missingKeywords.length} still missing`, loop: 1, data: atsAfter }],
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

/**
 * Demo stand-in for Mike working your answers in: puts each answer into the bullet it's about,
 * then re-scores with the same requisition. Real runs do this with the model.
 */
export function demoApplyAnswers(report: Report, answers: { question: string; answer: string }[]) {
  const resume: Resume = JSON.parse(JSON.stringify(report.final));
  const changes: QuillResult["changes"] = [];
  const clean = (a: string) => a.trim().replace(/[.!]+$/, "").replace(/^(about|around|roughly)\s+/i, "about ");
  for (const { question, answer } of answers) {
    const a = clean(answer);
    if (!a) continue;
    const want = /kafka|event|gps/i.test(question) ? /kafka/i : /team|mentor|design/i.test(question) ? /mentor/i : null;
    if (!want) continue;
    for (const s of resume.sections)
      for (const e of s.entries)
        e.bullets = e.bullets.map((b) => {
          if (!want.test(b) || changes.some((c) => c.before === b)) return b;
          const after = want.source === "kafka" ? `${b}, handling ${a.charAt(0).toLowerCase()}${a.slice(1)}` : `${b} (${a})`;
          changes.push({ section: s.title, before: b, after, why: `Your answer: “${answer.trim()}”` });
          return after;
        });
  }
  const atsAfter = computeAts(demoMap(true), resume);
  const updated: Report = {
    ...report,
    answers: [...(report.answers ?? []), ...answers],
    revisions: [...report.revisions, { resume, changes, questions: [] }],
    atsAfter,
    final: resume,
  };
  return { updated, changes, atsAfter };
}

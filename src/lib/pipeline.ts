import "server-only";
import { callAgent, describeError } from "./llm";
import { computeAts, pinRequisition, requisitionOf, type Requisition } from "./ats/score";
import { inspectTex } from "./ats/fileCheck";
import { resumeToPlainText } from "./render";
import {
  PipSchema,
  QuillSchema,
  ResumeSchema,
  ScoutSchema,
  SproutSchema,
  SquintSchema,
  LetterSchema,
  ScreeningSchema,
  type ScreeningResult,
  type Brief,
  type LetterResult,
  type RequirementMap,
  type CrewEvent,
  type QuillResult,
  type Report,
  type Resume,
  type ScoutResult,
  type StepId,
  type Usage,
} from "./schema";

type Emit = (e: CrewEvent) => void;

const tag = (name: string, body: string) => `<${name}>\n${body.trim() || "(not provided)"}\n</${name}>`;

function briefBlock(b: Brief) {
  return [
    tag("role", [b.role, b.company && `at ${b.company}`].filter(Boolean).join(" ")),
    tag("company_profile", b.companyProfile),
    tag("job_description", b.jd),
  ].join("\n\n");
}
const json = (v: unknown) => JSON.stringify(v, null, 2);

function scoutLine(s: ScoutResult) {
  return `${Math.round(s.score)}/100 · ${s.missingKeywords.length} keyword${s.missingKeywords.length === 1 ? "" : "s"} missing`;
}

/**
 * Rachel's scan. Without a requisition she extracts one from the JD; with one she only
 * re-maps evidence for that exact list (pinned in code as well, in case the model drifts).
 */
async function rachel(
  brief: Brief,
  resume: Resume,
  label: string,
  requisition: Requisition | null,
  signal: AbortSignal,
  onUsage: (u: Usage) => void,
  previous: RequirementMap | null = null,
): Promise<{ map: RequirementMap; requisition: Requisition }> {
  const parts = [briefBlock(brief), tag("cv_as_ats_text", resumeToPlainText(resume))];
  if (previous)
    parts.push(
      tag(
        "previous_scan",
        "Your scan of the previous version of this CV. Start from these matches. Upgrade one only if the new CV shows stronger evidence; downgrade only if that evidence was removed or weakened. Otherwise keep the same match, with the new CV's wording as the quote.\n" +
          json(previous.requirements.map((r) => ({ text: r.text, match: r.match, evidence: r.evidence.map((e) => e.quote) }))),
      ),
    );
  if (requisition)
    parts.push(
      tag(
        "fixed_requisition",
        `Re-score against exactly these requirements: keep every item's text, category, importance, keywords and yearsRequired unchanged, in this order. Only redo evidence, match and note, plus titleMatch, companyFit, fit, gaps and summary.\n${json(requisition)}`,
      ),
    );
  const raw = await callAgent({
    agent: "scout",
    label,
    prompt: "scout",
    schema: ScoutSchema,
    content: parts.join("\n\n"),
    signal,
    provider: brief.provider,
    prefs: brief.prefs,
    onUsage,
  });
  const map = requisition ? pinRequisition(raw, requisition) : raw;
  return { map, requisition: requisition ?? requisitionOf(map) };
}

export type LetterOptions = { notes: string; tone: "warm" | "direct" | "formal"; length: "short" | "standard" | "detailed" };

/** Harvey writes the motivation letter from the tailored CV, your answers and your own notes. */
export async function writeLetter(
  brief: Brief,
  report: Report,
  opts: LetterOptions,
  signal: AbortSignal,
): Promise<{ letter: LetterResult; usage: Usage[] }> {
  const usage: Usage[] = [];
  const letter = await callAgent({
    agent: "harvey",
    label: "Harvey (letter)",
    prompt: "harvey",
    schema: LetterSchema,
    content: [
      briefBlock(brief),
      tag("tailored_cv_json", json(report.final)),
      tag("candidate_answers", (report.answers ?? []).map((a) => `Q: ${a.question}\nA: ${a.answer}`).join("\n\n")),
      tag("candidate_notes_on_why_this_role", opts.notes),
      tag("preferences", `tone: ${opts.tone}\nlength: ${opts.length}`),
    ].join("\n\n"),
    signal,
    provider: brief.provider,
    prefs: brief.prefs,
    onUsage: (u) => usage.push(u),
  });
  return { letter, usage };
}

/** Gretchen drafts answers to the application form's usual screening questions. */
export async function screeningAnswers(brief: Brief, report: Report, signal: AbortSignal): Promise<{ result: ScreeningResult; usage: Usage[] }> {
  const usage: Usage[] = [];
  const knockouts = (report.atsAfter ?? report.atsBefore)?.knockouts ?? [];
  const result = await callAgent({
    agent: "gretchen",
    label: "Gretchen (form answers)",
    prompt: "gretchen",
    schema: ScreeningSchema,
    content: [
      briefBlock(brief),
      tag("tailored_cv_json", json(report.final)),
      tag("candidate_answers", (report.answers ?? []).map((a) => `Q: ${a.question}\nA: ${a.answer}`).join("\n\n")),
      tag("likely_knockout_questions", knockouts.map((k) => `${k.requirement} (${k.status}): ${k.note}`).join("\n")),
      tag("motivation_letter", report.letter?.letter ?? ""),
    ].join("\n\n"),
    signal,
    provider: brief.provider,
    prefs: brief.prefs,
    onUsage: (u) => usage.push(u),
  });
  return { result, usage };
}

/**
 * The candidate answered Quill's questions: Quill folds the answers in (they count as facts),
 * then Scout re-scores. Returns the report with a new revision appended.
 */
export async function runAnswers(
  brief: Brief,
  report: Report,
  answers: { question: string; answer: string }[],
  emit: Emit,
  signal: AbortSignal,
): Promise<Report> {
  const usage: Usage[] = [...report.usage];
  const onUsage = (u: Usage) => {
    usage.push(u);
    emit({ type: "usage", usage: u });
  };
  const loop = report.revisions.length + 1;
  const given = answers.filter((a) => a.answer.trim());

  emit({ type: "step", step: "revise", status: "working", agent: "quill", message: "Working your answers into the CV…", loop, source: "you" });
  let rev: QuillResult;
  try {
    rev = await callAgent({
      agent: "quill",
      label: "Mike (your answers)",
      prompt: "quill-answers",
      schema: QuillSchema,
      content: [
        briefBlock(brief),
        tag("original_cv_json", json(report.original)),
        tag("current_cv_json", json(report.final)),
        tag("candidate_answers", given.map((a, i) => `Q${i + 1}: ${a.question}\nA${i + 1}: ${a.answer}`).join("\n\n")),
      ].join("\n\n"),
      signal,
      provider: brief.provider,
      prefs: brief.prefs,
      onUsage,
    });
  } catch (e) {
    emit({ type: "step", step: "revise", status: "error", agent: "quill", message: describeError(e), loop });
    throw e;
  }
  emit({ type: "step", step: "revise", status: "done", agent: "quill", message: `${rev.changes.length} changes from your answers`, loop, data: rev });

  emit({ type: "step", step: "rescore", status: "working", agent: "scout", message: "Re-scoring with your answers in…", loop });
  let atsAfter: ScoutResult;
  try {
    const first = report.atsBefore;
    const fixed = first?.requirements ? requisitionOf({ jobTitle: first.jobTitle, seniority: "unspecified", requirements: first.requirements }) : null;
    const prevMap = first?.requirements
      ? ({ ...first, seniority: "unspecified", titleMatch: { cvTitles: [], verdict: "close", note: "" }, companyFit: { score: 0, note: "" }, fit: [], gaps: [] } as RequirementMap)
      : null;
    const { map } = await rachel(brief, rev.resume, "Rachel (re-score)", fixed, signal, onUsage, prevMap);
    atsAfter = computeAts(map, rev.resume, null);
  } catch (e) {
    emit({ type: "step", step: "rescore", status: "error", agent: "scout", message: describeError(e), loop });
    throw e;
  }
  const before = report.atsBefore?.score ?? 0;
  emit({
    type: "step",
    step: "rescore",
    status: "done",
    agent: "scout",
    message: `${Math.round(before)} → ${Math.round(atsAfter.score)} · ${atsAfter.missingKeywords.length} still missing`,
    loop,
    data: atsAfter,
  });

  return {
    ...report,
    revisions: [...report.revisions, rev],
    atsAfter,
    final: rev.resume,
    answers: [...(report.answers ?? []), ...given],
    usage,
  };
}

export async function runCrew(brief: Brief, emit: Emit, signal: AbortSignal): Promise<Report> {
  const usage: Usage[] = [];
  const onUsage = (u: Usage) => {
    usage.push(u);
    emit({ type: "usage", usage: u });
  };

  async function step<T>(
    stepId: StepId,
    agent: string,
    working: string,
    run: () => Promise<T>,
    done: (r: T) => string,
    loop?: number,
  ): Promise<T> {
    emit({ type: "step", step: stepId, status: "working", agent, message: working, loop });
    try {
      const r = await run();
      emit({ type: "step", step: stepId, status: "done", agent, message: done(r), loop, data: r });
      return r;
    } catch (e) {
      emit({ type: "step", step: stepId, status: "error", agent, message: describeError(e), loop });
      throw e;
    }
  }

  // 0. Parse
  const original: Resume = await step(
    "parse",
    "parser",
    "Unfolding your CV into tidy sections…",
    () =>
      callAgent({
        agent: "parser",
        label: "Parser",
        prompt: "parser",
        schema: ResumeSchema,
        content: tag("raw_cv", brief.cvText),
        signal,
        provider: brief.provider,
        prefs: brief.prefs,
        onUsage,
      }),
    (r) => `${r.sections.length} sections · ${r.sections.reduce((n, s) => n + s.entries.length, 0)} entries`,
  );

  // Pasted LaTeX gets the same layout checks as an uploaded .tex.
  const fileDiag = brief.fileDiagnostics ?? (/\\documentclass/.test(brief.cvText) ? inspectTex(brief.cvText) : null);
  // Only the first scan sees your original file; later scans are of the crew's single-column rewrite.
  // The first scan fixes the requisition; re-scores are measured against exactly the same list.
  let requisition: Requisition | null = null;
  let previous: RequirementMap | null = null;
  const scout = async (resume: Resume, label: string, withFile = true): Promise<ScoutResult> => {
    const result = await rachel(brief, resume, label, requisition, signal, onUsage, previous);
    requisition ??= result.requisition;
    previous = result.map;
    return computeAts(result.map, resume, withFile ? fileDiag : null);
  };

  const pip = (resume: Resume) =>
    callAgent({
      agent: "pip",
      label: "Donna",
      prompt: "pip",
      schema: PipSchema,
      content: [briefBlock(brief), tag("cv", resumeToPlainText(resume))].join("\n\n"),
      signal,
      provider: brief.provider,
      prefs: brief.prefs,
      onUsage,
    });

  // 1. ATS score
  const atsBefore = await step(
    "ats",
    "scout",
    "Reading your CV the way Workday would…",
    () => scout(original, "Rachel"),
    scoutLine,
  );

  // Score-only mode: ATS + recruiter read on the CV as-is.
  if (brief.mode === "score") {
    const recruiter = await step(
      "recruiter",
      "pip",
      "Giving it the six-second skim…",
      () => pip(original),
      (r) => `Verdict: ${r.verdict}`,
    );
    return { original, atsBefore, recruiter, revisions: [], final: original, usage };
  }

  // 2. Edit
  const edit = await step(
    "edit",
    "quill",
    "Sharpening bullets to match the JD's language…",
    () =>
      callAgent({
        agent: "quill",
        label: "Mike",
        prompt: "quill",
        schema: QuillSchema,
        content: [
          briefBlock(brief),
          tag("original_cv_json", json(original)),
          tag("ats_report", json(atsBefore)),
        ].join("\n\n"),
        signal,
        provider: brief.provider,
        prefs: brief.prefs,
        onUsage,
      }),
    (r) => `${r.changes.length} changes`,
  );

  // 3–5. Review, fact-check and recruiter read are independent: run them in parallel.
  const editedText = resumeToPlainText(edit.resume);
  const [review, factcheck, recruiter] = await together(brief, [
    () => step(
      "review",
      "sprout",
      "Looking for gaps against the JD…",
      () =>
        callAgent({
          agent: "sprout",
          label: "Jessica",
          prompt: "sprout",
          schema: SproutSchema,
          content: [briefBlock(brief), tag("edited_cv", editedText), tag("ats_report", json(atsBefore))].join("\n\n"),
          signal,
          provider: brief.provider,
          prefs: brief.prefs,
          onUsage,
        }),
      (r) => `${r.suggestions.length} suggestions · ${r.suggestions.filter((s) => s.priority === "high").length} high`,
    ),
    () => step(
      "factcheck",
      "squint",
      "Comparing every claim against the original…",
      () =>
        callAgent({
          agent: "squint",
          label: "Louis",
          prompt: "squint",
          schema: SquintSchema,
          content: [
            briefBlock(brief),
            tag("original_cv", resumeToPlainText(original)),
            tag("edited_cv", editedText),
          ].join("\n\n"),
          signal,
          provider: brief.provider,
          prefs: brief.prefs,
          onUsage,
        }),
      (r) => {
        const high = r.flags.filter((f) => f.severity === "high").length;
        return `${r.flags.length} flags${high ? ` · ${high} high` : ""}`;
      },
    ),
    () => step(
      "recruiter",
      "pip",
      "Giving it the six-second skim…",
      () => pip(edit.resume),
      (r) => `Verdict: ${r.verdict}`,
    ),
  ] as const);

  // 6–7. Revise + re-score loops
  const revisions: QuillResult[] = [];
  let current = edit.resume;
  let atsAfter: ScoutResult | undefined;
  for (let loop = 1; loop <= brief.loops; loop++) {
    const feedback = [
      tag("ats_report", json(atsAfter ?? atsBefore)),
      tag("reviewer_suggestions", json(review)),
      tag("scrutinizer_flags", json(factcheck)),
      tag("recruiter_notes", json(recruiter)),
    ].join("\n\n");
    const rev = await step(
      "revise",
      "quill",
      loop === 1 ? "Folding in everyone's feedback…" : "One more polish pass…",
      () =>
        callAgent({
          agent: "quill",
          label: `Mike (revise ${loop})`,
          prompt: "quill-revise",
          schema: QuillSchema,
          content: [
            briefBlock(brief),
            tag("original_cv_json", json(original)),
            tag("current_cv_json", json(current)),
            feedback,
          ].join("\n\n"),
          signal,
          provider: brief.provider,
          prefs: brief.prefs,
          onUsage,
        }),
      (r) => `${r.changes.length} changes · ${r.questions.length} questions for you`,
      loop,
    );
    revisions.push(rev);
    current = rev.resume;

    atsAfter = await step(
      "rescore",
      "scout",
      "Re-scoring the final version…",
      () => scout(current, `Rachel (re-score ${loop})`, false),
      (r) => `${Math.round(atsBefore.score)} → ${Math.round(r.score)} · ${r.missingKeywords.length} still missing`,
      loop,
    );
  }

  return { original, atsBefore, edit, review, factcheck, recruiter, revisions, atsAfter, final: current, usage };
}

/**
 * Runs independent steps in parallel on cloud providers. A local model on a laptop is
 * faster (and lighter on memory) one at a time.
 */
async function together<T extends readonly (() => Promise<unknown>)[]>(
  brief: Brief,
  tasks: T,
): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  if (brief.provider !== "ollama") {
    return Promise.all(tasks.map((t) => t())) as Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }>;
  }
  const out: unknown[] = [];
  for (const t of tasks) out.push(await t());
  return out as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}

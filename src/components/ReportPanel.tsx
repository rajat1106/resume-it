"use client";

import { useState } from "react";
import { M } from "./Mode";
import type { Report, ScoutResult, Usage } from "@/lib/schema";

const sevColor = { high: "text-bad", medium: "text-warn", low: "text-muted" } as const;
const verdictColor = { interview: "bg-good", maybe: "bg-warn", reject: "bg-bad" } as const;

function Meter({ label, score }: { label: string; score: number }) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  return (
    <div>
      <div className="flex justify-between text-xs text-muted">
        <span>{label}</span>
        <span className="font-mono">{s}/100</span>
      </div>
      <div className="mt-1 h-2 rounded bg-line">
        <div className="h-2 rounded bg-accent" style={{ width: `${s}%` }} />
      </div>
    </div>
  );
}

function Scorecard({ ats }: { ats: ScoutResult }) {
  return (
    <div className="space-y-2">
      {ats.breakdown.map((b) => (
        <div key={b.category}>
          <Meter label={`${b.category} · ${b.weight}%`} score={b.score} />
          <p className="mt-0.5 text-xs text-muted">{b.note}</p>
        </div>
      ))}
    </div>
  );
}

const MATCH_STYLE = {
  exact: "bg-good text-white",
  equivalent: "bg-good/70 text-white",
  related: "bg-warn text-white",
  none: "bg-bad text-white",
} as const;
const WHERE_LABEL: Record<string, string> = {
  current_role: "current role",
  past_role: "past role",
  summary: "summary",
  projects: "projects",
  skills: "skills list",
  education: "education",
  other: "elsewhere",
};

/** How the big ATS platforms would see this CV, plus the requirement-by-requirement evidence. */
function AtsDetails({ ats }: { ats: ScoutResult }) {
  if (!ats.platforms) {
    // Reports saved before the ATS simulator existed
    return (
      <>
        <p>{ats.summary}</p>
        <Scorecard ats={ats} />
      </>
    );
  }
  const { workday, greenhouse, icims, literal } = ats.platforms;
  const card = "rounded border-2 border-[#1d1a2f] bg-white p-2";
  return (
    <div className="space-y-4">
      <p>{ats.summary}</p>

      <div className="grid gap-2 sm:grid-cols-4">
        <div className={card} title="Workday + HiredScore grades candidates A–D with Fit/Gap notes">
          <p className="text-[11px] font-semibold uppercase text-muted">Workday-style grade</p>
          <p className="font-pixel text-2xl">{workday.grade}</p>
        </div>
        <div className={card} title="Greenhouse Talent Matching sorts applicants into tiers">
          <p className="text-[11px] font-semibold uppercase text-muted">Greenhouse-style tier</p>
          <p className="font-dialog text-xl">{greenhouse.tier}</p>
        </div>
        <div className={card} title="iCIMS dispositions candidates who fail a mandatory requirement before AI ranking">
          <p className="text-[11px] font-semibold uppercase text-muted">iCIMS-style screen</p>
          <p className={`font-dialog text-xl ${icims.qualified ? "text-good" : "text-bad"}`}>{icims.qualified ? "Qualified" : "Unqualified bin"}</p>
        </div>
        <div className={card} title="Exact-term matching: older ATS (Taleo) and recruiters' keyword searches">
          <p className="text-[11px] font-semibold uppercase text-muted">Keyword search hits</p>
          <p className="font-dialog text-xl">
            {literal.found}/{literal.total}
          </p>
        </div>
      </div>
      {!icims.qualified && <p className="text-xs text-bad">{icims.reason}</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold text-good">FIT</p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs">{workday.fit.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-bad">GAP</p>
          <ul className="list-disc space-y-0.5 pl-5 text-xs">{workday.gaps.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      </div>

      <Scorecard ats={ats} />

      {ats.knockouts.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">KNOCK-OUT CHECKS (screening questions you&apos;ll likely get)</p>
          <ul className="space-y-1 text-xs">
            {ats.knockouts.map((k) => (
              <li key={k.requirement}>
                <span className={`font-mono uppercase ${k.status === "met" ? "text-good" : k.status === "risk" ? "text-bad" : "text-warn"}`}>
                  {k.status === "met" ? "✔ met" : k.status === "risk" ? "✘ risk" : "? ask"}
                </span>{" "}
                <strong>{k.requirement}</strong> <span className="text-muted">{k.note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className={`text-xs ${ats.searchability.titleInCv ? "text-good" : "text-warn"}`}>Recruiter search: {ats.searchability.note}</p>

      <details>
        <summary className="cursor-pointer text-xs font-semibold text-muted">
          EVERY REQUIREMENT ({ats.requirements.length}) — what the ATS matched, and where
        </summary>
        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1">Requirement</th>
              <th>Need</th>
              <th>Match</th>
              <th>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {[...ats.requirements]
              .sort((a, b) => (a.importance === b.importance ? b.credit - a.credit : a.importance === "must" ? -1 : 1))
              .map((r, i) => (
                <tr key={i} className="border-t border-line align-top">
                  <td className="py-1 pr-2">
                    {r.text}
                    {r.literal && <span className="ml-1 font-mono text-[10px] text-good" title="Exact term found in the CV text">“{r.literal}”</span>}
                  </td>
                  <td className="pr-2">{r.importance === "must" ? "must" : "nice"}</td>
                  <td className="pr-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${MATCH_STYLE[r.match]}`}>{r.match}</span>
                  </td>
                  <td className="text-muted">
                    {r.evidence[0] ? (
                      <>
                        “{r.evidence[0].quote}” <em>({WHERE_LABEL[r.evidence[0].where]})</em>
                      </>
                    ) : (
                      r.note || "—"
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>

      <div>
        <p className="mb-1 text-xs font-semibold text-muted">Matched</p>
        <Chips items={ats.matchedKeywords} tone="good" />
      </div>
      {(ats.weakKeywords?.length ?? 0) > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Shown weakly (on the CV, but not convincingly)</p>
          <Chips items={ats.weakKeywords!} tone="warn" />
        </div>
      )}
      <div>
        <p className="mb-1 text-xs font-semibold text-muted">Missing</p>
        <Chips items={ats.missingKeywords} tone="bad" />
      </div>
      {[...ats.sectionIssues, ...ats.formatIssues].length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Parsing & format</p>
          <ul className="list-disc pl-5 text-xs text-muted">
            {[...ats.sectionIssues, ...ats.formatIssues].map((i) => <li key={i}>{i}</li>)}
          </ul>
        </div>
      )}
      <p className="text-[11px] text-muted">
        A simulation built from how these platforms are publicly documented to work (parse → knock-outs → keyword and semantic matching). Real
        employers configure them differently, so treat grades as a guide, not a guarantee.
      </p>
    </div>
  );
}

function Chips({ items, tone }: { items: string[]; tone: "good" | "bad" | "warn" }) {
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((k) => (
        <span
          key={k}
          className={`rounded-full border px-2 py-0.5 font-mono text-[11px] ${tone === "good" ? "border-good/40 text-good" : tone === "warn" ? "border-warn/50 text-warn" : "border-bad/40 text-bad"}`}
        >
          {k}
        </span>
      ))}
    </div>
  );
}

function Box({ title, children, open = false }: { title: React.ReactNode; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="rounded-md border border-line bg-panel p-3">
      <summary className="cursor-pointer font-display text-sm font-semibold">{title}</summary>
      <div className="mt-3 space-y-3 text-sm">{children}</div>
    </details>
  );
}

export function UsageFooter({ usage }: { usage: Usage[] }) {
  if (!usage.length) return null;
  const total = usage.reduce(
    (a, u) => ({ input: a.input + u.input + u.cacheRead + u.cacheWrite, output: a.output + u.output, cost: a.cost + u.cost }),
    { input: 0, output: 0, cost: 0 },
  );
  return (
    <details className="text-xs text-muted">
      <summary className="cursor-pointer font-mono">
        {usage.length} calls · {total.input.toLocaleString()} in / {total.output.toLocaleString()} out · ${total.cost.toFixed(3)}
      </summary>
      <table className="mt-2 w-full font-mono">
        <tbody>
          {usage.map((u, i) => (
            <tr key={i}>
              <td>{u.agent}</td>
              <td>{u.model}</td>
              <td className="text-right">{(u.input + u.cacheRead + u.cacheWrite).toLocaleString()}</td>
              <td className="text-right">{u.output.toLocaleString()}</td>
              <td className="text-right">${u.cost.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Mike's questions with answer boxes; sending them makes Mike rework the CV with your answers. */
function Questions({
  questions,
  running,
  onAnswer,
}: {
  questions: string[];
  running: boolean;
  onAnswer?: (a: { question: string; answer: string }[]) => void;
}) {
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const filled = answers.filter((a) => a.trim()).length;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">
        Only you know these. Your answers count as real facts: <M fun="Mike will work them into the CV and Rachel will re-score it." pro="They get worked into your CV and the ATS score is re-run." /> Leave any blank to
        skip.
      </p>
      {questions.map((q, i) => (
        <label key={q} className="block">
          <span className="text-sm font-semibold">
            {i + 1}. {q}
          </span>
          <textarea
            value={answers[i] ?? ""}
            onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
            className="mt-1 h-16 w-full rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm text-[#1d1a2f]"
            placeholder="Your answer (optional)"
          />
        </label>
      ))}
      {onAnswer && (
        <button
          type="button"
          disabled={!filled || running}
          onClick={() => onAnswer(questions.map((q, i) => ({ question: q, answer: answers[i] ?? "" })))}
          className="px-btn bg-[#e8b04a] text-[#1d1a2f]"
        >
          {running ? "Reworking your CV…" : `Send ${filled || ""} answer${filled === 1 ? "" : "s"}`}
        </button>
      )}
    </div>
  );
}

export function ReportPanel({
  report,
  running = false,
  onAnswer,
}: {
  report: Report;
  running?: boolean;
  onAnswer?: (a: { question: string; answer: string }[]) => void;
}) {
  const { atsBefore, atsAfter, recruiter, edit, review, factcheck, revisions } = report;
  const questions = revisions.at(-1)?.questions ?? [];
  const answered = report.answers ?? [];
  const allChanges = [...(edit?.changes ?? []), ...revisions.flatMap((r) => r.changes)];

  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-semibold">Report</h2>

      <div className="grid gap-3 rounded-md border border-line bg-panel p-3 sm:grid-cols-2">
        {atsBefore && <Meter label="ATS before" score={atsBefore.score} />}
        {atsAfter && (
          <div>
            <Meter label="ATS after" score={atsAfter.score} />
            <p className={`mt-1 font-mono text-xs ${atsAfter.score >= (atsBefore?.score ?? 0) ? "text-good" : "text-bad"}`}>
              {atsAfter.score - (atsBefore?.score ?? 0) >= 0 ? "+" : ""}
              {Math.round(atsAfter.score - (atsBefore?.score ?? 0))} points
            </p>
          </div>
        )}
        {recruiter && (
          <div className="sm:col-span-2">
            <span className={`rounded-full px-3 py-1 text-xs font-semibold uppercase text-white ${verdictColor[recruiter.verdict]}`}>
              Recruiter: {recruiter.verdict}
            </span>
            <p className="mt-2 text-sm italic">“{recruiter.sixSecondImpression}”</p>
          </div>
        )}
      </div>

      {questions.length > 0 && (
        <Box title={`Questions for you (${questions.length})`} open>
          <Questions key={questions.join("|")} questions={questions} running={running} onAnswer={onAnswer} />
        </Box>
      )}

      {answered.length > 0 && (
        <Box title={`Your answers (${answered.length}), now part of your facts`}>
          {answered.map((a, i) => (
            <div key={i}>
              <p className="text-xs font-semibold text-muted">{a.question}</p>
              <p>{a.answer}</p>
            </div>
          ))}
        </Box>
      )}

      {atsBefore && (
        <Box title={<M fun={`Rachel · ATS simulation${atsAfter ? " (final version)" : ""}`} pro={`ATS simulation${atsAfter ? " · final version" : ""}`} />} open>
          <AtsDetails ats={atsAfter ?? atsBefore} />
        </Box>
      )}

      {allChanges.length > 0 && (
        <Box title={<M fun={`Mike · ${allChanges.length} changes`} pro={`${allChanges.length} changes to your CV`} />}>
          {allChanges.map((c, i) => (
            <div key={i} className="border-l-2 border-line pl-3">
              <p className="text-xs font-semibold text-muted">{c.section}</p>
              <p className="text-bad line-through decoration-bad/40">{c.before || "(new)"}</p>
              <p className="text-good">{c.after}</p>
              <p className="text-xs text-muted">{c.why}</p>
            </div>
          ))}
        </Box>
      )}

      {review && (
        <Box title={<M fun={`Jessica · ${review.suggestions.length} suggestions`} pro={`${review.suggestions.length} suggestions`} />}>
          {(["high", "medium", "low"] as const).map((p) =>
            review.suggestions
              .filter((s) => s.priority === p)
              .map((s, i) => (
                <div key={p + i}>
                  <span className={`font-mono text-xs uppercase ${sevColor[p]}`}>{p}</span>{" "}
                  <span className="font-semibold">{s.area}:</span> {s.suggestion}
                  {s.needsInfoFromUser && <span className="ml-1 text-xs text-accent">(needs your input)</span>}
                </div>
              )),
          )}
          {review.reorder && <p className="text-muted">Reorder: {review.reorder}</p>}
        </Box>
      )}

      {factcheck && (
        <Box title={<M fun={`Louis · ${factcheck.flags.length} flags`} pro={`Fact-check · ${factcheck.flags.length} flag${factcheck.flags.length === 1 ? "" : "s"}`} />}>
          <p>{factcheck.verdict}</p>
          {factcheck.flags.map((f, i) => (
            <div key={i}>
              <span className={`font-mono text-xs uppercase ${sevColor[f.severity]}`}>{f.severity}</span> “{f.claim}”
              <p className="text-muted">{f.issue}</p>
              <p className="text-xs">Fix: {f.fix}</p>
            </div>
          ))}
        </Box>
      )}

      {recruiter && (
        <Box title={<M fun="Donna · recruiter notes" pro="Recruiter's read" />}>
          <ul className="list-disc pl-5">
            {recruiter.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <p><span className="font-semibold text-good">Strongest:</span> {recruiter.strongest}</p>
          <p><span className="font-semibold text-bad">Weakest:</span> {recruiter.weakest}</p>
        </Box>
      )}

      <UsageFooter usage={report.usage} />
    </section>
  );
}

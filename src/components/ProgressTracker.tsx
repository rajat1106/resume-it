"use client";

import { useEffect, useRef, useState } from "react";
import type { Brief, PipResult, QuillResult, Report, ScoutResult, SproutResult, SquintResult, StepId } from "@/lib/schema";
import { STEPS, type StepState } from "./useCrew";

// Professional mode's stand-in for the pixel office: a live view of what each step is doing and what it found.
const LABELS: Record<StepId, string> = {
  parse: "Read CV",
  ats: "ATS screen",
  edit: "Tailor",
  review: "Gap review",
  factcheck: "Fact-check",
  recruiter: "Recruiter read",
  revise: "Revise",
  rescore: "Re-score",
};

function Mark({ status }: { status: StepState["status"] }) {
  if (status === "done")
    return (
      <svg viewBox="0 0 16 16" className="pt-mark pt-done" aria-hidden>
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (status === "error")
    return (
      <svg viewBox="0 0 16 16" className="pt-mark pt-error" aria-hidden>
        <path d="M4.5 4.5l7 7m0-7l-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  if (status === "working") return <span className="pt-mark pt-working" aria-hidden />;
  return <span className="pt-mark pt-idle" aria-hidden />;
}

/** Counts up/down to `to` so score changes read as movement, not a swap. */
function useTween(to: number | null, ms = 1200) {
  const [v, setV] = useState(to ?? 0);
  const from = useRef(v);
  useEffect(() => {
    if (to == null) return;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const n = a + (to - a) * (1 - (1 - k) ** 3);
      from.current = n;
      setV(n);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

function Dial({ before, after }: { before: number | null; after: number | null }) {
  const target = after ?? before;
  const v = useTween(target);
  const C = 2 * Math.PI * 52;
  return (
    <div className="pt-dial">
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="52" className="pt-dial-bg" />
        <circle cx="60" cy="60" r="52" className="pt-dial-fg" strokeDasharray={C} strokeDashoffset={C * (1 - (target == null ? 0 : v) / 100)} />
      </svg>
      <div className="pt-dial-num">
        <strong>{target == null ? "–" : Math.round(v)}</strong>
        <small>ATS match</small>
        {after != null && before != null && <span className="pt-delta">+{Math.round(after - before)} from {Math.round(before)}</span>}
      </div>
    </div>
  );
}

const Chips = ({ items, kind }: { items: string[]; kind: "ok" | "miss" }) =>
  items.length ? (
    <div className="pt-chips">
      {items.slice(0, 8).map((k) => (
        <span key={k} className={`pt-chip pt-chip-${kind}`}>
          {k}
        </span>
      ))}
      {items.length > 8 && <span className="pt-more">+{items.length - 8}</span>}
    </div>
  ) : null;

/** What a finished step found, in a sentence or two of real output. */
function Finding({ id, st, before }: { id: StepId; st: StepState; before: ScoutResult | null }) {
  const d = st.data;
  if (!d) return <p>{st.message}</p>;
  switch (id) {
    case "ats": {
      const r = d as ScoutResult;
      return (
        <>
          <p>
            Workday grade <b>{r.platforms.workday.grade}</b> · Greenhouse <b>{r.platforms.greenhouse.tier}</b> · iCIMS{" "}
            <b>{r.platforms.icims.qualified ? "qualified" : "not qualified"}</b>
          </p>
          <Chips items={r.matchedKeywords} kind="ok" />
          <Chips items={r.missingKeywords} kind="miss" />
        </>
      );
    }
    case "rescore": {
      const r = d as ScoutResult;
      const gained = before ? r.matchedKeywords.filter((k) => !before.matchedKeywords.includes(k)) : [];
      return (
        <>
          <p>{st.message}</p>
          {gained.length > 0 && <p className="pt-sub">Now found:</p>}
          <Chips items={gained} kind="ok" />
        </>
      );
    }
    case "edit":
    case "revise": {
      const r = d as QuillResult;
      const c = r.changes[0];
      return (
        <>
          <p>{st.message}</p>
          {c && (
            <div className="pt-diff">
              <del>{c.before}</del>
              <ins>{c.after}</ins>
            </div>
          )}
        </>
      );
    }
    case "review": {
      const r = d as SproutResult;
      const s = r.suggestions[0];
      return (
        <>
          <p>{st.message}</p>
          {s && <p className="pt-quote">{s.suggestion}</p>}
        </>
      );
    }
    case "factcheck": {
      const r = d as SquintResult;
      return r.flags.length ? (
        <ul className="pt-flags">
          {r.flags.slice(0, 2).map((f) => (
            <li key={f.claim}>
              <span className={`pt-sev pt-sev-${f.severity}`}>{f.severity}</span> {f.issue}
            </li>
          ))}
        </ul>
      ) : (
        <p>No stretched claims found.</p>
      );
    }
    case "recruiter": {
      const r = d as PipResult;
      return (
        <>
          <p>
            <span className={`pt-verdict pt-verdict-${r.verdict}`}>{r.verdict}</span>
          </p>
          <p className="pt-quote">{r.sixSecondImpression}</p>
        </>
      );
    }
    default:
      return <p>{st.message}</p>;
  }
}

export function ProgressTracker({
  steps,
  mode,
  running,
  error,
  report,
  brief,
  onOpenReport,
}: {
  steps: Record<StepId, StepState>;
  mode: "tailor" | "score";
  running: boolean;
  error: string | null;
  report: Report | null;
  brief: Brief | null;
  onOpenReport: () => void;
}) {
  const started = Object.values(steps).some((s) => s.status !== "idle");
  if (!started && !error) return null;
  // Score-only runs never touch the editing steps; don't show them as pending.
  const shown = STEPS.filter((s) => mode === "tailor" || ["parse", "ats", "recruiter"].includes(s.id));
  const current = shown.find((s) => steps[s.id].status === "working");
  const questions = report?.revisions.at(-1)?.questions.length ?? 0;
  const before = (steps.ats.data as ScoutResult | undefined) ?? report?.atsBefore ?? null;
  const after = (steps.rescore.data as ScoutResult | undefined) ?? report?.atsAfter ?? null;
  const doneCount = shown.filter((s) => steps[s.id].status === "done").length;
  // Newest activity first, so what is happening now is always in view.
  const cards = shown.filter((s) => steps[s.id].status !== "idle" && s.id !== "parse").reverse();

  return (
    <section className="pro-only pt" aria-live="polite" aria-label="Progress">
      <div className="pt-head">
        <Dial before={before?.score ?? null} after={after?.score ?? null} />
        <div className="pt-head-main">
          {brief && (brief.role || brief.company) && (
            <p className="pt-title">
              {mode === "score" ? "Scoring" : "Tailoring"} your CV for <b>{brief.role || "this role"}</b>
              {brief.company ? ` at ${brief.company}` : ""}
            </p>
          )}
          <div className="pt-bar" aria-hidden>
            <span style={{ width: `${(doneCount / shown.length) * 100}%` }} />
          </div>
          <ol className="pt-steps">
            {shown.map((s) => {
              const st = steps[s.id];
              return (
                <li key={s.id} className={`pt-step pt-s-${st.status}`} title={st.message}>
                  <Mark status={st.status} />
                  <span>{LABELS[s.id]}</span>
                </li>
              );
            })}
          </ol>
          <p className="pt-status">
            {error ? (
              <span className="pt-error-text">{error}</span>
            ) : current ? (
              steps[current.id].message
            ) : running ? (
              "Working…"
            ) : report ? (
              <>
                Done. ATS {Math.round(report.atsBefore?.score ?? 0)}
                {report.atsAfter ? ` → ${Math.round(report.atsAfter.score)}` : ""}
                {report.recruiter ? `, recruiter verdict: ${report.recruiter.verdict}` : ""}.{" "}
                <button type="button" className="pt-link" onClick={onOpenReport}>
                  {questions > 0 ? `Open the report (${questions} question${questions === 1 ? "" : "s"} for you)` : "Open the report"}
                </button>
              </>
            ) : null}
          </p>
        </div>
      </div>

      {cards.length > 0 && (
        <div className="pt-feed">
          {cards.map((s) => {
            const st = steps[s.id];
            return (
              <article key={s.id} className={`pt-card pt-card-${st.status}`}>
                <header>
                  <Mark status={st.status} />
                  <h3>{LABELS[s.id]}</h3>
                </header>
                {st.status === "working" ? (
                  <>
                    <p>{st.message}</p>
                    <div className="pt-shimmer" aria-hidden>
                      <span />
                      <span />
                    </div>
                  </>
                ) : (
                  <Finding id={s.id} st={st} before={before} />
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

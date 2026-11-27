"use client";

import { useState } from "react";
import { M } from "./Mode";
import { isLatex } from "@/lib/exporters/texPatch";
import type { Brief, LetterResult, Report } from "@/lib/schema";
import { Avatar } from "./Avatar";

type Answer = { question: string; answer: string; needsYou: boolean };
export type ApplyTarget = { jobId: string; url: string; title: string; company: string };

/** Gretchen: your application kit, paste-ready form answers, and a form she fills for you to review and submit. */
export function ApplyPanel({
  target,
  brief,
  report,
  letter,
  onNeedLetter,
}: {
  target: ApplyTarget;
  brief: Brief | null;
  report: Report;
  letter: LetterResult | null;
  onNeedLetter: () => void;
}) {
  const [answers, setAnswers] = useState<Answer[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [filled, setFilled] = useState<string[] | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const sourceTex = brief && isLatex(brief.cvText) ? brief.cvText : undefined;

  const prepare = async () => {
    setBusy("answers");
    setMsg(null);
    try {
      const r = await fetch("/api/apply/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief, report: { ...report, letter: letter ?? undefined } }),
      }).then((r) => r.json());
      if (r.error) throw new Error(r.error);
      setAnswers(r.result.answers);
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(null);
    }
  };

  const open = async () => {
    setBusy("open");
    setMsg(null);
    try {
      const r = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: target.url,
          resume: report.final,
          sourceTex,
          original: sourceTex ? report.original : undefined,
          letter: letter?.letter,
          answers: (answers ?? []).filter((a) => !a.needsYou),
        }),
      }).then((r) => r.json());
      if (r.error) throw new Error(r.error);
      setFilled(r.filled);
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(null);
    }
  };

  const markApplied = async () => {
    await fetch(`/api/jobs/${encodeURIComponent(target.jobId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "applied", notes: `Applied ${new Date().toLocaleDateString()}` }),
    });
    setSubmitted(true);
  };

  const btn = "px-btn !text-[0.55rem] !px-2.5 !py-2";
  const step = "rounded border-2 border-[#1d1a2f] bg-white/70 p-3 space-y-2";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Avatar id="gretchen" size={56} />
        <div>
          <h2 className="font-dialog text-xl">
            <M fun="Gretchen's desk: applying to " pro="Apply: " />
            {target.title}
          </h2>
          <p className="text-sm text-muted">
            {target.company} ·{" "}
            <a href={target.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              job posting
            </a>
          </p>
        </div>
      </div>

      <div className={step}>
        <p className="font-semibold">1. Your kit</p>
        <p className="text-sm">
          ✔ Tailored CV ({sourceTex ? "your own LaTeX, edited" : "Jake's Resume format"}, from the final version) ·{" "}
          {letter ? (
            "✔ Motivation letter"
          ) : (
            <button type="button" onClick={onNeedLetter} className="text-accent hover:underline">
              ✘ No letter yet: write one
            </button>
          )}
        </p>
      </div>

      <div className={step}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">2. Answers for the form&apos;s questions</p>
          <button type="button" disabled={!!busy} onClick={prepare} className={`${btn} bg-white`}>
            {busy === "answers" ? "Writing answers…" : answers ? "Redo" : "Prepare answers"}
          </button>
        </div>
        {answers?.map((a, i) => (
          <label key={i} className="block">
            <span className="text-xs font-semibold">
              {a.question} {a.needsYou && <span className="text-warn">(only you know: fill this in)</span>}
            </span>
            <div className="flex gap-2">
              <textarea
                value={a.answer}
                onChange={(e) => setAnswers(answers.map((x, j) => (j === i ? { ...x, answer: e.target.value, needsYou: /^\[/.test(e.target.value) } : x)))}
                className="h-14 flex-1 rounded border border-line bg-white px-2 py-1 text-sm"
              />
              <button type="button" onClick={() => navigator.clipboard.writeText(a.answer)} className={`${btn} bg-white self-start`}>
                Copy
              </button>
            </div>
          </label>
        ))}
      </div>

      <div className={step}>
        <p className="font-semibold">3. Fill in the application</p>
        <p className="text-sm text-muted">
          <M fun="Gretchen opens" pro="This opens" /> the form in a separate Chrome window and fills in your name, email, phone, LinkedIn, CV, letter and the answers it&apos;s
          sure of. It never presses Submit: you check everything, complete any &quot;are you human&quot; check, and submit it yourself. Works best on
          Greenhouse, Lever and Ashby forms; on Workday, sign in yourself and use the answers above.
        </p>
        <button type="button" disabled={!!busy} onClick={open} className={`${btn} bg-[#e8b04a]`}>
          {busy === "open" ? "Opening…" : "Open & fill the form"}
        </button>
        {filled && (
          <p className="text-sm">
            {filled.length ? (
              <>
                Filled: {filled.join(", ")}. <strong>Now review the Chrome window and submit it yourself.</strong>
              </>
            ) : (
              "The form opened, but its fields weren't recognised (it may need a login first). Use the kit and answers above."
            )}
          </p>
        )}
      </div>

      <div className={step}>
        <p className="font-semibold">4. Done?</p>
        {submitted ? (
          <p className="text-sm text-good">Marked as applied. Track it under JOBS → APPLICATIONS.</p>
        ) : (
          <button type="button" onClick={markApplied} className={`${btn} bg-[#79c25a]`}>
            I submitted it
          </button>
        )}
      </div>
      {msg && <p className={`text-sm ${msg.bad ? "text-bad" : "text-good"}`}>{msg.text}</p>}
    </div>
  );
}

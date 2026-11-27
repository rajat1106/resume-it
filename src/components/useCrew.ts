"use client";

import { useCallback, useRef, useState } from "react";
import { DEMO_BRIEF, DEMO_LETTER, DEMO_SCRIPT, demoApplyAnswers } from "@/lib/demo";
import type { AgentPrefs } from "@/lib/modelPrefs";
import type { Brief, CrewEvent, LetterResult, Report, StepId, Usage } from "@/lib/schema";
import type { LetterState } from "./office/OfficeScene";

export type LetterOpts = { notes: string; tone: "warm" | "direct" | "formal"; length: "short" | "standard" | "detailed" };

export type StepState = {
  status: "idle" | "working" | "done" | "error";
  agent?: string;
  message?: string;
  loop?: number;
  data?: unknown;
  /** Who hands the CV over for this step when it isn't the usual buddy (e.g. "you"). */
  source?: string;
};

export const STEPS: { id: StepId; label: string; agent: string }[] = [
  { id: "parse", label: "Parse", agent: "scanner" },
  { id: "ats", label: "ATS", agent: "rachel" },
  { id: "edit", label: "Edit", agent: "mike" },
  { id: "review", label: "Review", agent: "jessica" },
  { id: "factcheck", label: "Fact-check", agent: "louis" },
  { id: "recruiter", label: "Recruiter", agent: "donna" },
  { id: "revise", label: "Revise", agent: "mike" },
  { id: "rescore", label: "Re-score", agent: "rachel" },
];

const emptySteps = () =>
  Object.fromEntries(STEPS.map((s) => [s.id, { status: "idle" } as StepState])) as Record<StepId, StepState>;

export function useCrew() {
  const [steps, setSteps] = useState(emptySteps);
  const [usage, setUsage] = useState<Usage[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<Brief["mode"]>("tailor");
  const [brief, setBrief] = useState<Brief | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const isDemo = useRef(false);
  const [letterState, setLetterState] = useState<LetterState>({ status: "idle", nonce: 0 });
  const [letter, setLetter] = useState<LetterResult | null>(null);

  const handle = useCallback((e: CrewEvent) => {
    switch (e.type) {
      case "step":
        setSteps((s) => ({
          ...s,
          [e.step]: {
            status: e.status,
            agent: e.agent,
            message: e.message,
            loop: e.loop,
            data: "data" in e ? e.data : undefined,
            source: "source" in e ? e.source : undefined,
          },
        }));
        break;
      case "usage":
        setUsage((u) => [...u, e.usage]);
        break;
      case "complete":
        setReport(e.report);
        break;
      case "error":
        setError(e.message);
        break;
    }
  }, []);

  /** POSTs to a crew endpoint and feeds its SSE events into state. */
  const stream = useCallback(
    async (url: string, body: unknown, fresh: boolean) => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      if (fresh) {
        setSteps(emptySteps());
        setUsage([]);
        setReport(null);
        setLetter(null);
      }
      setError(null);
      setRunning(true);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: ac.signal,
        });
        if (!res.ok || !res.body) {
          const b = await res.json().catch(() => ({}));
          throw new Error(b.error ?? `Request failed (${res.status})`);
        }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          let i;
          while ((i = buf.indexOf("\n\n")) >= 0) {
            const chunk = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const line = chunk.split("\n").find((l) => l.startsWith("data: "));
            if (line) handle(JSON.parse(line.slice(6)) as CrewEvent);
          }
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") {
          setError("Stopped.");
          setSteps((s) =>
            Object.fromEntries(
              Object.entries(s).map(([k, v]) => [k, v.status === "working" ? { status: "idle" } : v]),
            ) as Record<StepId, StepState>,
          );
        } else setError((e as Error).message);
      } finally {
        setRunning(false);
        if (abortRef.current === ac) abortRef.current = null;
      }
    },
    [handle],
  );

  const run = useCallback(
    (b: Brief) => {
      isDemo.current = false;
      setMode(b.mode);
      setBrief(b);
      return stream("/api/run", b, true);
    },
    [stream],
  );

  /** Send your answers to Mike's questions; Mike reworks the CV with them and Rachel re-scores. */
  const answer = useCallback(
    (answers: { question: string; answer: string }[], prefs?: AgentPrefs) => {
      if (!brief || !report) return;
      if (isDemo.current) return demoAnswer(answers);
      return stream("/api/answers", { brief: { ...brief, prefs: prefs ?? brief.prefs }, report, answers }, false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brief, report, stream],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  /** Harvey writes the motivation letter for the current report. */
  const writeLetter = useCallback(
    async (opts: LetterOpts, prefs?: AgentPrefs) => {
      if (!brief || !report) return;
      const nonce = Date.now();
      setLetterState({ status: "working", nonce });
      try {
        if (isDemo.current) {
          await new Promise((r) => setTimeout(r, 9000));
          setLetter(DEMO_LETTER);
        } else {
          const res = await fetch("/api/letter", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ brief: { ...brief, prefs: prefs ?? brief.prefs }, report, ...opts }),
          });
          const body = await res.json();
          if (!res.ok) throw new Error(body.error ?? "Letter failed");
          setLetter(body.letter);
          setUsage((u) => [...u, ...body.usage]);
        }
        setLetterState({ status: "done", nonce });
      } catch (e) {
        setLetterState({ status: "error", message: (e as Error).message, nonce });
      }
    },
    [brief, report],
  );

  /** Load a saved run from the archive back into the office. */
  const restore = useCallback((r: Report, b: Brief | null) => {
    abortRef.current?.abort();
    isDemo.current = false;
    setSteps(emptySteps());
    setUsage(r.usage);
    setError(null);
    setBrief(b);
    setMode(r.edit ? "tailor" : "score");
    setReport(r);
    setLetter(r.letter ?? null);
  }, []);

  /** Replays a scripted run on the fictional example: no AI calls, just the show. */
  const demo = useCallback(async () => {
    isDemo.current = true;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setSteps(emptySteps());
    setUsage([]);
    setReport(null);
    setError(null);
    setRunning(true);
    setMode("tailor");
    setBrief(DEMO_BRIEF);
    setLetter(null);
    await play(DEMO_SCRIPT, ac);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

  /** Demo stand-in for answering: plays the hand-off without calling a model. */
  const demoAnswer = (answers: { question: string; answer: string }[]) => {
    if (!report) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setRunning(true);
    const given = answers.filter((a) => a.answer.trim());
    const loop = report.revisions.length + 1;
    const { updated, changes, atsAfter } = demoApplyAnswers(report, given);
    const before = report.atsBefore?.score ?? 0;
    play(
      [
        [300, { type: "step", step: "revise", status: "working", agent: "quill", message: "Working your answers into the CV…", loop, source: "you" }],
        [7000, { type: "step", step: "revise", status: "done", agent: "quill", message: `${changes.length} change${changes.length === 1 ? "" : "s"} from your answers`, loop, data: updated.revisions.at(-1) }],
        [200, { type: "step", step: "rescore", status: "working", agent: "scout", message: "Re-scoring with your answers in…", loop }],
        [5000, { type: "step", step: "rescore", status: "done", agent: "scout", message: `${before} → ${atsAfter.score} · ${atsAfter.missingKeywords.length} still missing`, loop, data: atsAfter }],
        [300, { type: "complete", report: updated }],
      ],
      ac,
    );
  };

  async function play(script: [number, CrewEvent][], ac: AbortController) {
    setRunning(true);
    try {
      for (const [delay, event] of script) {
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(resolve, delay);
          ac.signal.addEventListener("abort", () => {
            clearTimeout(t);
            reject(new DOMException("Stopped", "AbortError"));
          });
        });
        handle(event);
      }
    } catch {
      setError("Stopped.");
    } finally {
      setRunning(false);
      if (abortRef.current === ac) abortRef.current = null;
    }
  }

  return { steps, usage, report, error, running, mode, brief, run, stop, demo, answer, restore, letter, setLetter, letterState, writeLetter };
}

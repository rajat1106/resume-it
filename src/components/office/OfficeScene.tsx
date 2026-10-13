"use client";

import { useEffect, useRef, useState } from "react";
import type { Brief, Report, StepId, SquintResult } from "@/lib/schema";
import type { StepState } from "../useCrew";
import { DESKS, Office, YOU_HOME, homeOf, type Spot } from "./engine";
import { DESK_H, DESK_W, ROOM_H, ROOM_W, type BuddyId } from "./sprites";
import { letterThoughts, thoughtsFor } from "./thoughts";

const AGENT_OF: Record<StepId, Spot> = {
  parse: "parser",
  ats: "scout",
  edit: "quill",
  review: "sprout",
  factcheck: "squint",
  recruiter: "pip",
  revise: "quill",
  rescore: "scout",
};

const NAMES: Record<Spot, string> = {
  parser: "SCANNER",
  scout: "RACHEL",
  quill: "MIKE",
  sprout: "JESSICA",
  squint: "LOUIS",
  pip: "DONNA",
  harvey: "HARVEY",
  you: "YOU",
};

const ROLES: Record<Exclude<BuddyId, "you">, string> = {
  scout: "ATS screener",
  quill: "Editor",
  sprout: "Reviewer",
  squint: "Fact-checker",
  pip: "Recruiter",
  harvey: "Cover letters",
};

export type LetterState = { status: "idle" | "working" | "done" | "error"; message?: string; nonce: number };

/** Who hands the CV to a step's buddy. */
function inputsOf(step: StepId, mode: "tailor" | "score", loop?: number): Spot[] {
  switch (step) {
    case "parse":
      return ["you"];
    case "ats":
      return ["parser"];
    case "edit":
      return ["scout"];
    case "review":
    case "factcheck":
      return ["quill"];
    case "recruiter":
      return mode === "score" ? ["scout"] : ["quill"];
    case "revise":
      return loop && loop > 1 ? ["scout"] : ["sprout", "squint", "pip"];
    case "rescore":
      return ["quill"];
  }
}

const pct = (x: number, total: number) => `${(x / total) * 100}%`;

export type Narration = { who: string; text: string; tone?: "normal" | "alert" };

export function OfficeScene({
  steps,
  mode,
  brief,
  report,
  error,
  letter,
  onNarrate,
  onOpenQuestions,
}: {
  steps: Record<StepId, StepState>;
  mode: "tailor" | "score";
  brief: Brief | null;
  report: Report | null;
  error: string | null;
  letter: LetterState;
  onNarrate: (n: Narration) => void;
  onOpenQuestions: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const officeRef = useRef<Office | null>(null);
  const prevSteps = useRef<Record<StepId, StepState> | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 2200);
    return () => clearInterval(t);
  }, []);
  // Bubbles follow their buddy around the room.
  const [pos, setPos] = useState<Partial<Record<BuddyId, { x: number; y: number }>>>({});
  useEffect(() => {
    const t = setInterval(() => officeRef.current && setPos(officeRef.current.positions()), 100);
    return () => clearInterval(t);
  }, []);
  const [visitorState, setVisitor] = useState<{ id: BuddyId; count: number; report: Report } | null>(null);
  // Only valid for the current report (a new run clears it implicitly).
  const visitor = visitorState && visitorState.report === report ? visitorState : null;
  const factFlags = (steps.factcheck.data as SquintResult | undefined)?.flags ?? [];
  const alert = new Set<Spot>(
    steps.factcheck.status === "done" && factFlags.some((f) => f.severity === "high") ? ["squint"] : [],
  );

  useEffect(() => {
    const office = new Office(canvasRef.current!);
    officeRef.current = office;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __office?: Office }).__office = office;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    office.reduced = mq.matches;
    const onChange = () => (office.reduced = mq.matches);
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
      office.dispose();
      officeRef.current = null;
    };
  }, []);

  // Turn step transitions into hand-offs.
  useEffect(() => {
    const office = officeRef.current;
    if (!office) return;
    const prev = prevSteps.current;
    prevSteps.current = steps;

    const allIdle = Object.values(steps).every((s) => s.status === "idle");
    if (allIdle) {
      if (prev && Object.values(prev).some((s) => s.status !== "idle")) {
        office.reset();
      }
      return;
    }

    for (const [id, st] of Object.entries(steps) as [StepId, StepState][]) {
      const before = prev?.[id];
      if (before?.status === st.status && before?.loop === st.loop) continue;
      const agent = AGENT_OF[id];
      if (st.status === "working") {
        const froms = st.source ? [st.source as Spot] : inputsOf(id, mode, st.loop);
        const parallel = id === "review" || id === "factcheck" || (id === "recruiter" && mode === "tailor");
        for (const from of froms) office.deliver(from, agent, parallel);
        office.setWorking(agent, true);
        onNarrate({ who: NAMES[agent], text: st.message ?? "" });
      } else if (st.status === "done") {
        office.setWorking(agent, false);
        onNarrate({ who: NAMES[agent], text: st.message ?? "Done!" });
      } else if (st.status === "error") {
        office.setWorking(agent, false);
        onNarrate({ who: NAMES[agent], text: st.message ?? "Something went wrong.", tone: "alert" });
      }
    }
  }, [steps, mode, onNarrate]);

  // Final hand-off and questions.
  const reportRef = useRef<Report | null>(null);
  useEffect(() => {
    const office = officeRef.current;
    if (!office || !report || reportRef.current === report) return;
    reportRef.current = report;
    const holder: Spot = report.revisions.length ? "scout" : report.recruiter && !report.edit ? "pip" : "scout";
    const questions = report.revisions.at(-1)?.questions ?? [];
    office.deliver(holder, "you", false, () => {
      onNarrate({ who: NAMES[holder], text: "Here's your CV! All done." });
      if (questions.length) {
        office.visitYou("quill", () => {
          setVisitor({ id: "quill", count: questions.length, report });
          onNarrate({
            who: "MIKE",
            text: `I've got ${questions.length} question${questions.length === 1 ? "" : "s"} only you can answer. Tap here to see them!`,
          });
        });
      }
    });
  }, [report, onNarrate]);

  useEffect(() => {
    if (error) onNarrate({ who: "!!", text: error, tone: "alert" });
  }, [error, onNarrate]);

  // Harvey's letter: you hand him the CV; he walks the letter back when it's done.
  const letterRef = useRef<LetterState | null>(null);
  useEffect(() => {
    const office = officeRef.current;
    const prev = letterRef.current;
    letterRef.current = letter;
    if (!office || (prev?.status === letter.status && prev?.nonce === letter.nonce)) return;
    if (letter.status === "working") {
      office.deliver("you", "harvey", true);
      office.setWorking("harvey", true);
      onNarrate({ who: "HARVEY", text: "Give me the CV. I'll write you a letter that closes." });
    } else if (letter.status === "done") {
      office.setWorking("harvey", false);
      office.deliver("harvey", "you", false, () =>
        onNarrate({ who: "HARVEY", text: "Your letter's ready. Read it, make it yours, then send it." }),
      );
    } else if (letter.status === "error") {
      office.setWorking("harvey", false);
      onNarrate({ who: "HARVEY", text: letter.message ?? "Something went wrong with the letter.", tone: "alert" });
    }
  }, [letter, onNarrate]);

  const dismissVisitor = () => {
    if (visitor) officeRef.current?.sendHome(visitor.id);
    setVisitor(null);
    onOpenQuestions();
  };

  return (
    <div className="office relative w-full select-none" style={{ aspectRatio: `${ROOM_W} / ${ROOM_H}` }}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" style={{ imageRendering: "pixelated" }} />

      {/* Wall banner */}
      <div
        className="pointer-events-none absolute flex items-center justify-center font-pixel text-[#f2d27a]"
        style={{ left: pct(91, ROOM_W), top: pct(8, ROOM_H), width: pct(74, ROOM_W), height: pct(18, ROOM_H), fontSize: "1.7cqw" }}
      >
        RESUME IT HQ
      </div>

      {/* Nameplates + status under each desk */}
      {(Object.keys(DESKS) as Exclude<BuddyId, "you">[]).map((id) => {
        const d = DESKS[id];
        const mine = (Object.entries(steps) as [StepId, StepState][]).filter(([s]) => AGENT_OF[s] === id);
        const st = mine.map(([, v]) => v);
        const workingStep = mine.find(([, v]) => v.status === "working");
        const harveyBusy = id === "harvey" && letter.status === "working";
        const working = !!workingStep || harveyBusy;
        const thoughts = harveyBusy ? letterThoughts(brief, report) : workingStep ? thoughtsFor(workingStep[0], brief, steps) : [];
        const thought = thoughts.length ? thoughts[tick % thoughts.length] : workingStep?.[1].message;
        const last = [...st].reverse().find((s) => s.status === "done" || s.status === "error");
        const seat = pos[id] ?? homeOf(id);
        return (
          <div key={id}>
            {working && (
              <div
                className="thought absolute -translate-x-1/2 -translate-y-full"
                style={{ left: pct(seat.x + 11, ROOM_W), top: pct(seat.y - 2, ROOM_H) }}
              >
                <span key={thought} className="thought-text">
                  {thought}
                </span>
                <span className="dots">
                  <i>.</i>
                  <i>.</i>
                  <i>.</i>
                </span>
              </div>
            )}
            {alert.has(id) && !working && (
              <div
                className="bubble bubble-alert absolute -translate-x-1/2 -translate-y-full"
                style={{ left: pct(seat.x + 11, ROOM_W), top: pct(seat.y - 1, ROOM_H) }}
              >
                !
              </div>
            )}
            <div
              className="absolute -translate-x-1/2 text-center"
              style={{ left: pct(d.x + DESK_W / 2, ROOM_W), top: pct(d.y + DESK_H + 1, ROOM_H), width: pct(68, ROOM_W) }}
            >
              <div className="plate font-pixel">
                {last?.status === "done" && <span className="text-[#2f8f4e]">✔ </span>}
                {NAMES[id]}
              </div>
              <div className="plate-sub">{working ? ROLES[id] : (last?.message ?? ROLES[id])}</div>
            </div>
          </div>
        );
      })}

      {/* You */}
      <div
        className="absolute -translate-x-1/2 text-center"
        style={{ left: pct(YOU_HOME.x + 11, ROOM_W), top: pct(YOU_HOME.y + 23, ROOM_H) }}
      >
        <div className="plate font-pixel">YOU</div>
      </div>
      <div
        className="absolute -translate-x-1/2 text-center"
        style={{ left: pct(21, ROOM_W), top: pct(83, ROOM_H) }}
      >
        <div className="plate font-pixel">SCANNER</div>
      </div>

      {visitor && (
        <button
          type="button"
          onClick={dismissVisitor}
          className="bubble bubble-q absolute -translate-x-1/2 -translate-y-full"
          style={{ left: pct(YOU_HOME.x + 33, ROOM_W), top: pct(YOU_HOME.y - 2, ROOM_H) }}
        >
          ? ×{visitor.count}
        </button>
      )}
    </div>
  );
}

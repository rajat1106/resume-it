"use client";

import { useCallback, useEffect, useState } from "react";
import { BriefPanel } from "@/components/BriefPanel";
import { DialogBox } from "@/components/office/DialogBox";
import { OfficeScene, type Narration } from "@/components/office/OfficeScene";
import { CvStudio } from "@/components/CvStudio";
import { LetterDesk } from "@/components/LetterDesk";
import { loadPrefs } from "@/components/ModelPicker";
import { PRESETS, type AgentPrefs } from "@/lib/modelPrefs";
import { Library } from "@/components/Library";
import type { LibraryEntry } from "@/lib/library";
import { BriefSchema } from "@/lib/schema";
import { ReportPanel, UsageFooter } from "@/components/ReportPanel";
import { STEPS, useCrew } from "@/components/useCrew";

type Tab = "brief" | "report" | "cv" | "letter" | "archive";

export default function Home() {
  const crew = useCrew();
  const [tab, setTab] = useState<Tab>("brief");
  const [line, setLine] = useState<Narration | null>(null);
  const narrate = useCallback((n: Narration) => setLine(n), []);
  const [libKey, setLibKey] = useState(0);
  // Model/effort choices: Balanced on the server render, then the saved choice once in the browser.
  const [prefs, setPrefs] = useState<AgentPrefs>(PRESETS.balanced.prefs);
  useEffect(() => {
    // localStorage only exists in the browser, so read the saved choice after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefs(loadPrefs());
  }, []);
  const [preset, setPreset] = useState<{ cvText: string; label: string; nonce: number } | null>(null);
  // The archive entry the current report came from / was saved to, so saving again updates it.
  const [entryId, setEntryId] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const saveToArchive = async () => {
    if (!crew.report) return;
    const b = crew.brief;
    const body = {
      title: [b?.role, b?.company].filter(Boolean).join(" @ ") || crew.report.final.headline || "Tailored CV",
      role: b?.role ?? "",
      company: b?.company ?? "",
      sourceText: b?.cvText ?? "",
      brief: b ?? undefined,
      report: { ...crew.report, letter: crew.letter ?? undefined },
      tags: [b?.company, b?.role?.split(" ").at(-1)].filter(Boolean).map((t) => t!.toLowerCase()),
    };
    const res = entryId
      ? await fetch(`/api/library/${entryId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report: { ...crew.report, letter: crew.letter ?? undefined }, brief: b }) })
      : await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const saved = await res.json();
    if (res.ok) {
      setEntryId(saved.id);
      setLibKey((k) => k + 1);
      setSaveMsg(entryId ? "Archive updated." : "Filed on the shelf! Find it under ARCHIVE.");
    } else setSaveMsg(saved.error ?? "Couldn't save.");
  };

  const openEntry = (e: LibraryEntry) => {
    if (!e.report) return;
    const b = BriefSchema.safeParse({ ...e.brief, cvText: e.brief?.cvText || e.sourceText || "-", jd: e.brief?.jd || "-" });
    crew.restore(e.report, b.success ? b.data : null);
    setEntryId(e.id);
    setSaveMsg(null);
    setTab("report");
  };
  const useForNewRole = (e: LibraryEntry) => {
    const text = e.sourceText || e.brief?.cvText || "";
    setPreset({ cvText: text, label: e.title, nonce: Date.now() });
    setEntryId(null);
    setTab("brief");
  };

  // Jump to the report when a new one arrives (state-during-render pattern, no effect needed).
  const [seenReport, setSeenReport] = useState(crew.report);
  if (crew.report !== seenReport) {
    setSeenReport(crew.report);
    if (crew.report) setTab("report");
    setSaveMsg(null);
  }

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-pixel text-base text-[#f2d27a] sm:text-xl">RESUME IT</h1>
        <p className="font-dialog text-base text-[#a9b4d6]">Five buddies tailor your resume. Facts stay yours.</p>
      </header>

      <OfficeScene
        steps={crew.steps}
        mode={crew.mode}
        brief={crew.brief}
        report={crew.report}
        error={crew.error}
        letter={crew.letterState}
        onNarrate={narrate}
        onOpenQuestions={() => setTab("report")}
      />

      <DialogBox key={line ? `${line.who}:${line.text}` : "welcome"} line={line} onClick={() => crew.report && setTab("report")} />

      {/* Step timeline */}
      <ol className="flex flex-wrap gap-1.5">
        {STEPS.map((s, i) => {
          const st = crew.steps[s.id];
          const color =
            st.status === "done" ? "bg-[#2f8f4e] text-white" : st.status === "working" ? "bg-[#f2d27a] text-[#1d1a2f] animate-pulse" : st.status === "error" ? "bg-[#c2413b] text-white" : "bg-[#2b3150] text-[#8a93b8]";
          return (
            <li key={s.id} className={`font-pixel rounded px-2 py-1.5 text-[0.55rem] ${color}`}>
              {i + 1}. {s.label.toUpperCase()}
            </li>
          );
        })}
      </ol>

      <section className="px-window p-3 sm:p-5">
        <div role="tablist" className="mb-4 flex gap-4 border-b-2 border-[#d3c9ad] pb-1">
          {(["brief", "report", "cv", "letter", "archive"] as Tab[]).map((t) => (
            <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)} className="px-tab">
              {t === "cv" ? "MY CV" : t.toUpperCase()}
            </button>
          ))}
        </div>

        {tab === "brief" && (
          <BriefPanel
            running={crew.running}
            onRun={(b) => {
              setEntryId(null);
              crew.run(b);
            }}
            onStop={crew.stop}
            onDemo={crew.demo}
            preset={preset}
            onSaved={() => setLibKey((k) => k + 1)}
            prefs={prefs}
            onPrefs={setPrefs}
            archiveKey={libKey}
          />
        )}

        {crew.report && (tab === "report" || tab === "cv" || tab === "letter") && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={saveToArchive} disabled={crew.running} className="px-btn bg-[#79c25a] text-[#1d1a2f]">
              {entryId ? "UPDATE IN ARCHIVE" : "SAVE TO ARCHIVE"}
            </button>
            {saveMsg && <span className="font-dialog text-base">{saveMsg}</span>}
          </div>
        )}

        {tab === "letter" &&
          (crew.report ? (
            <LetterDesk
              resume={crew.report.final}
              letter={crew.letter}
              working={crew.letterState.status === "working"}
              onWrite={(o) => crew.writeLetter(o, prefs)}
              onEdit={crew.setLetter}
            />
          ) : (
            <p className="font-dialog text-lg text-muted">Run the crew first; Harvey writes the letter from your tailored CV.</p>
          ))}

        {tab === "archive" && <Library refreshKey={libKey} onOpen={openEntry} onUseForNewRole={useForNewRole} />}

        {tab === "report" &&
          (crew.report ? (
            <ReportPanel report={crew.report} running={crew.running} onAnswer={(a) => crew.answer(a, prefs)} />
          ) : (
            <div className="space-y-3">
              <p className="font-dialog text-lg text-muted">No report yet. The crew is {crew.running ? "on it…" : "waiting for a brief."}</p>
              <UsageFooter usage={crew.usage} />
            </div>
          ))}

        {tab === "cv" &&
          (crew.report ? (
            <CvStudio report={crew.report} brief={crew.brief} />
          ) : (
            <p className="font-dialog text-lg text-muted">Your tailored CV will appear here once the crew finishes.</p>
          ))}
      </section>
    </main>
  );
}

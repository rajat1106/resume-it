"use client";

import { useCallback, useEffect, useState } from "react";
import { ApplyPanel, type ApplyTarget } from "@/components/ApplyPanel";
import { BriefPanel, ENGINE_KEY, type BriefPreset } from "@/components/BriefPanel";
import { JobsPanel } from "@/components/JobsPanel";
import type { Job } from "@/lib/jobs";
import type { Provider } from "@/lib/config";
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
import Link from "next/link";
import { ModeToggle } from "@/components/Mode";
import { ProgressTracker } from "@/components/ProgressTracker";
import { STEPS, useCrew } from "@/components/useCrew";

type Tab = "jobs" | "brief" | "report" | "cv" | "letter" | "apply" | "archive";
const TAB_LABELS: Record<Tab, string> = { jobs: "Jobs", brief: "Brief", report: "Report", cv: "My CV", letter: "Letter", apply: "Apply", archive: "Archive" };

export default function Workspace() {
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
  // Landing links arrive as /workspace?tab=jobs or ?demo=1.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab") as Tab | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (t && t in TAB_LABELS) setTab(t);
    if (q.get("demo")) crew.demo();
    if (q.size) window.history.replaceState(null, "", "/workspace");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [preset, setPreset] = useState<BriefPreset | null>(null);
  // The job Gretchen is applying to (from Benjamin's list or a pasted link).
  const [applyTarget, setApplyTarget] = useState<ApplyTarget | null>(null);
  const [pickMsg, setPickMsg] = useState<string | null>(null);

  /** You picked a job: read the posting, load your master CV, and set the crew to work. */
  const pickJob = async (job: Job) => {
    setPickMsg(`Reading "${job.title}"…`);
    const posting = await fetch("/api/posting", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: job.url, track: false }) })
      .then((r) => r.json())
      .then((r) => r.posting ?? null)
      .catch(() => null);
    const fields = {
      role: posting?.role || job.title,
      company: posting?.company || job.company,
      companyProfile: posting?.companyProfile ?? "",
      jd: posting?.jd || job.description,
    };
    await fetch(`/api/jobs/${encodeURIComponent(job.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "picked" }) });
    setApplyTarget({ jobId: job.id, url: job.url, title: fields.role, company: fields.company });
    const { items } = await fetch("/api/library").then((r) => r.json());
    const masterId = items.find((i: { isMaster: boolean }) => i.isMaster)?.id;
    const master = masterId ? await fetch(`/api/library/${masterId}`).then((r) => r.json()) : null;
    const cvText = master?.sourceText || crew.brief?.cvText || "";
    setPreset((p) => ({ ...fields, ...(cvText ? { cvText } : {}), label: fields.role, nonce: (p?.nonce ?? 0) + 1 }));
    if (!cvText) {
      setPickMsg("Add your CV in the Brief (or set a ★ master CV in the archive), then press RUN THE CREW.");
      setTab("brief");
      return;
    }
    setPickMsg(null);
    let provider: Provider | undefined;
    try {
      provider = (localStorage.getItem(ENGINE_KEY) as Provider) ?? undefined;
    } catch {}
    setEntryId(null);
    setTab("brief");
    crew.run({ ...fields, cvText, loops: 1, mode: "tailor", provider, prefs });
  };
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
    <main className="app-main mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-5 sm:px-6">
      <header className="pro-only lp-nav ws-nav">
        <Link href="/" className="lp-logo">
          <svg viewBox="0 0 24 24" aria-hidden>
            <rect x="4" y="2.5" width="16" height="19" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Resume it
        </Link>
        <span className="ws-crumb">Workspace</span>
        <div className="lp-nav-end">
          <ModeToggle />
          <button type="button" className="lp-cta lp-cta-sm" onClick={crew.demo} disabled={crew.running}>
            Run the demo
          </button>
        </div>
      </header>

      <div className="fun-only space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-2">
          <h1 className="font-pixel text-base text-[#f2d27a] sm:text-xl">RESUME IT</h1>
          <div className="flex items-center gap-3">
            <p className="font-dialog text-base text-[#a9b4d6]">Seven buddies tailor your resume. Facts stay yours.</p>
            <ModeToggle />
          </div>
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
      </div>

      <ProgressTracker steps={crew.steps} mode={crew.mode} running={crew.running} error={crew.error} report={crew.report} brief={crew.brief} onOpenReport={() => setTab("report")} />

      <section className="px-window p-3 sm:p-5">
        <div role="tablist" className="mb-4 flex gap-4 border-b-2 border-[#d3c9ad] pb-1">
          {(["jobs", "brief", "report", "cv", "letter", "apply", "archive"] as Tab[]).map((t) => (
            <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)} className="px-tab">
              {TAB_LABELS[t]}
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
            onJob={setApplyTarget}
          />
        )}
        {pickMsg && tab === "brief" && <p className="mt-3 font-dialog text-base">{pickMsg}</p>}

        {tab === "jobs" && <JobsPanel onPick={pickJob} cvText={crew.brief?.cvText ?? ""} />}

        {tab === "apply" &&
          (crew.report && applyTarget ? (
            <ApplyPanel target={applyTarget} brief={crew.brief} report={crew.report} letter={crew.letter} onNeedLetter={() => setTab("letter")} />
          ) : (
            <p className="font-dialog text-lg text-muted">
              {applyTarget ? "The crew is still tailoring your CV for this job." : "Pick a job under Jobs, or paste a job link in the Brief. Once your CV is tailored, apply from here."}
            </p>
          ))}

        {crew.report && (tab === "report" || tab === "cv" || tab === "letter" || tab === "apply") && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <button type="button" onClick={saveToArchive} disabled={crew.running} className="px-btn bg-[#79c25a] text-[#1d1a2f]">
              {entryId ? "Update in archive" : "Save to archive"}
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
            <p className="font-dialog text-lg text-muted">Tailor your CV first; the letter is written from it.</p>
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

"use client";

import { useCallback, useEffect, useState } from "react";
import type { Provider } from "@/lib/config";
import type { AgentPrefs } from "@/lib/modelPrefs";
import type { ApplyTarget } from "./ApplyPanel";
import { LocalEngineSetup, type LocalCfg } from "./LocalEngineSetup";
import { M } from "./Mode";
import { ModelPicker } from "./ModelPicker";
import type { Brief } from "@/lib/schema";
import { SEED } from "@/lib/seed";

const field =
  "w-full rounded-md border border-line bg-paper/90 px-3 py-2 text-sm text-[#1b2330] outline-none focus:border-accent focus:ring-2 focus:ring-accent/25";
const label = "mb-1 block text-xs font-semibold uppercase tracking-wide text-muted";

/** Fields pushed into the Brief from the archive or from a job Benjamin/Gretchen found. */
export type BriefPreset = { label: string; nonce: number; cvText?: string; role?: string; company?: string; companyProfile?: string; jd?: string };
export const ENGINE_KEY = "resume-it.engine";

type EngineInfo = { id: Provider; label: string; ok: boolean; detail: string; needsLogin?: boolean; models?: string[] };

export function BriefPanel({
  running,
  onRun,
  onStop,
  onDemo,
  preset,
  onSaved,
  prefs,
  onPrefs,
  archiveKey = 0,
  onJob,
}: {
  running: boolean;
  onRun: (b: Brief) => void;
  onStop: () => void;
  onDemo: () => void;
  /** A CV pulled from the archive; `nonce` changes each time so the same CV can be re-applied. */
  preset?: BriefPreset | null;
  onSaved?: () => void;
  prefs: AgentPrefs;
  onPrefs: (p: AgentPrefs) => void;
  /** Bumped when the archive changes, to refresh the "From archive" list. */
  archiveKey?: number;
  /** A job link was read: the APPLY tab targets it. */
  onJob?: (t: ApplyTarget) => void;
}) {
  const [role, setRole] = useState("");
  const [company, setCompany] = useState("");
  const [companyProfile, setCompanyProfile] = useState("");
  const [jd, setJd] = useState("");
  const [cvText, setCvText] = useState("");
  const [loops, setLoops] = useState<1 | 2>(1);
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [localCfg, setLocalCfg] = useState<LocalCfg | null>(null);
  const [upload, setUpload] = useState<{ busy: boolean; msg?: string; err?: boolean }>({ busy: false });
  // Layout diagnostics for the uploaded file; only valid while the text is still what was uploaded.
  const [fileDiag, setFileDiag] = useState<{ text: string; diag: NonNullable<Brief["fileDiagnostics"]> } | null>(null);
  const diagnostics = fileDiag && fileDiag.text === cvText ? fileDiag.diag : null;

  // Apply a CV pulled from the archive (state-during-render; no effect needed).
  const [appliedNonce, setAppliedNonce] = useState<number | null>(null);
  if (preset && preset.nonce !== appliedNonce) {
    setAppliedNonce(preset.nonce);
    if (preset.cvText !== undefined) setCvText(preset.cvText);
    if (preset.role !== undefined) setRole(preset.role);
    if (preset.company !== undefined) setCompany(preset.company);
    if (preset.companyProfile !== undefined) setCompanyProfile(preset.companyProfile);
    if (preset.jd !== undefined) setJd(preset.jd);
    setUpload({ busy: false, msg: `Loaded "${preset.label}"` });
  }

  const [jobLink, setJobLink] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const readLink = async () => {
    setLinkBusy(true);
    try {
      const r = await fetch("/api/posting", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: jobLink }) }).then((r) => r.json());
      if (r.error) throw new Error(r.error);
      setRole(r.posting.role);
      setCompany(r.posting.company);
      setCompanyProfile(r.posting.companyProfile);
      setJd(r.posting.jd);
      onJob?.({ jobId: r.job.id, url: r.posting.url, title: r.posting.role, company: r.posting.company });
      setUpload({ busy: false, msg: `Read "${r.posting.role}" at ${r.posting.company}.` });
    } catch (e) {
      setUpload({ busy: false, msg: (e as Error).message, err: true });
    } finally {
      setLinkBusy(false);
    }
  };

  const [archive, setArchive] = useState<{ id: string; title: string; isMaster: boolean; updatedAt: string }[] | null>(null);
  const loadArchiveList = useCallback(async () => {
    const { items } = await fetch("/api/library").then((r) => r.json());
    setArchive(items);
  }, []);
  // Ready before you open the dropdown (native menus don't refresh while open).
  useEffect(() => {
    let alive = true;
    fetch("/api/library")
      .then((r) => r.json())
      .then((b) => alive && setArchive(b.items))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [archiveKey]);
  const pickFromArchive = async (id: string) => {
    if (!id) return;
    const e = await fetch(`/api/library/${id}`).then((r) => r.json());
    const text = e.sourceText || e.brief?.cvText || "";
    if (!text) return setUpload({ busy: false, msg: `"${e.title}" has no CV text saved.`, err: true });
    setCvText(text);
    setUpload({ busy: false, msg: `Loaded "${e.title}" from the archive` });
  };

  const startFromMaster = async () => {
    const { items } = await fetch("/api/library").then((r) => r.json());
    const master = items.find((i: { isMaster: boolean }) => i.isMaster);
    if (!master) return setUpload({ busy: false, msg: "No master CV yet: save one to the archive and press ★ SET AS MASTER.", err: true });
    const e = await fetch(`/api/library/${master.id}`).then((r) => r.json());
    setCvText(e.sourceText);
    setUpload({ busy: false, msg: `Loaded your master CV "${e.title}"` });
  };

  const saveCvToArchive = async () => {
    if (!cvText.trim()) return;
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: role || company ? `CV · ${[role, company].filter(Boolean).join(" @ ")}` : "My CV", role, company, sourceText: cvText, tags: ["base"] }),
    });
    setUpload(res.ok ? { busy: false, msg: "Filed in the archive." } : { busy: false, msg: "Couldn't save.", err: true });
    if (res.ok) {
      onSaved?.();
      loadArchiveList();
    }
  };

  const refreshEngines = () =>
    fetch("/api/providers")
      .then((r) => r.json())
      .then((b: { default: Provider; providers: EngineInfo[]; local: LocalCfg }) => {
        setEngines(b.providers);
        setLocalCfg(b.local);
        setProvider((p) => {
          if (p) return p;
          let saved: string | null = null;
          try {
            saved = localStorage.getItem(ENGINE_KEY);
          } catch {}
          return b.providers.some((e) => e.id === saved) ? (saved as Provider) : b.default;
        });
      })
      .catch(() => {});
  useEffect(() => {
    refreshEngines();
  }, []);
  const engine = engines.find((e) => e.id === provider);

  const loadSeed = () => {
    setRole(SEED.role);
    setCompany(SEED.company);
    setCompanyProfile(SEED.companyProfile);
    setJd(SEED.jd);
    setCvText(SEED.cvText);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setUpload({ busy: true, msg: `Reading ${f.name}…` });
    const fd = new FormData();
    fd.append("file", f);
    try {
      const res = await fetch("/api/extract", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setCvText(body.text);
      setFileDiag(body.diagnostics ? { text: body.text, diag: body.diagnostics } : null);
      setUpload({ busy: false, msg: `Loaded ${f.name} (${body.text.length.toLocaleString()} chars)` });
    } catch (e) {
      setUpload({ busy: false, msg: (e as Error).message, err: true });
    }
  };

  const ready = jd.trim() && cvText.trim();
  const submit = (mode: Brief["mode"]) =>
    onRun({ role, company, companyProfile, jd, cvText, loops, mode, provider: provider ?? undefined, prefs, fileDiagnostics: diagnostics });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-dialog text-xl">Who are we applying to?</h2>
        <button onClick={loadSeed} className="text-xs font-medium text-accent hover:underline" type="button">
          Load fictional example
        </button>
      </div>

      <div>
        <label className={label} htmlFor="joblink">
          Job link
        </label>
        <div className="flex gap-2">
          <input
            id="joblink"
            className={field}
            value={jobLink}
            onChange={(e) => setJobLink(e.target.value)}
            placeholder="https://… (Greenhouse, Lever, Ashby or most careers pages)"
          />
          <button type="button" disabled={!/^https?:\/\//.test(jobLink) || linkBusy} onClick={readLink} className="px-btn bg-white !text-[0.55rem] !px-3">
            {linkBusy ? "Reading…" : "Read"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor="role">Role</label>
          <input id="role" className={field} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Senior Data Engineer" />
        </div>
        <div>
          <label className={label} htmlFor="company">Company</label>
          <input id="company" className={field} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme" />
        </div>
      </div>

      <div>
        <label className={label} htmlFor="cp">Company profile</label>
        <textarea id="cp" className={`${field} h-24`} value={companyProfile} onChange={(e) => setCompanyProfile(e.target.value)} placeholder="What the company does, size, values…" />
      </div>

      <div>
        <label className={label} htmlFor="jd">Job description / project requirements</label>
        <textarea id="jd" className={`${field} h-40`} value={jd} onChange={(e) => setJd(e.target.value)} placeholder="Paste the JD here" />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className={label + " mb-0"} htmlFor="cv">Your CV</label>
          <span className="flex flex-wrap items-center gap-3">
          <select
            value=""
            onChange={(e) => pickFromArchive(e.target.value)}
            className="max-w-48 rounded border border-[#1d1a2f] bg-white px-1.5 py-0.5 text-xs text-[#1d1a2f]"
            aria-label="Pick a CV from the archive"
          >
            <option value="">From archive…</option>
            {archive === null && <option disabled>Loading…</option>}
            {archive?.length === 0 && <option disabled>Archive is empty</option>}
            {archive?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.isMaster ? "★ " : ""}
                {a.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={startFromMaster} className="text-xs font-medium text-accent hover:underline">
            ★ Master CV
          </button>
          <button type="button" onClick={saveCvToArchive} disabled={!cvText.trim()} className="text-xs font-medium text-accent hover:underline disabled:opacity-40">
            Save CV to archive
          </button>
          <label className="cursor-pointer text-xs font-medium text-accent hover:underline">
            Upload .pdf / .docx / .txt / .md / .tex
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,.markdown,.tex"
              className="sr-only"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          </span>
        </div>
        <textarea id="cv" className={`${field} h-48 font-mono text-xs`} value={cvText} onChange={(e) => setCvText(e.target.value)} placeholder="Paste your CV text, or upload a file" />
        {upload.msg && (
          <p className={`mt-1 text-xs ${upload.err ? "text-bad" : "text-muted"}`}>{upload.msg}</p>
        )}
        {diagnostics && (
          <div className="mt-2 rounded border-2 border-[#1d1a2f] bg-white/70 p-2 text-xs">
            <p className="font-semibold">
              Parser check on your {diagnostics.kind.toUpperCase()}:{" "}
              {diagnostics.issues.length ? `${diagnostics.issues.length} thing${diagnostics.issues.length > 1 ? "s" : ""} ATS parsers may trip on` : "no layout problems found ✔"}
            </p>
            <ul className="mt-1 space-y-1">
              {diagnostics.issues.map((i) => (
                <li key={i.issue}>
                  <span className={`font-mono uppercase ${i.severity === "high" ? "text-bad" : i.severity === "medium" ? "text-warn" : "text-muted"}`}>{i.severity}</span> {i.issue}{" "}
                  <span className="text-muted">Fix: {i.fix}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div>
        <label className={label} htmlFor="engine">Engine</label>
        <div className="flex gap-2">
          <select
            id="engine"
            className={field}
            value={provider ?? ""}
            onChange={(e) => {
              setProvider(e.target.value as Provider);
              try {
                localStorage.setItem(ENGINE_KEY, e.target.value);
              } catch {}
            }}
            onFocus={refreshEngines}
          >
            {engines.map((e) => (
              <option key={e.id} value={e.id}>
                {e.ok ? "● " : "○ "}
                {e.label}
              </option>
            ))}
          </select>
        </div>
        {engine && (
          <p className={`mt-1 text-xs ${engine.ok ? "text-muted" : "text-warn"}`}>{engine.detail}</p>
        )}
        {engine?.needsLogin && <ClaudeConnect onConnected={refreshEngines} />}
        {(provider === "ollama" || provider === "local") && localCfg && (
          <LocalEngineSetup key={provider} engine={provider} models={engine?.models ?? []} cfg={localCfg} onSaved={refreshEngines} />
        )}
        <ModelPicker value={prefs} onChange={onPrefs} engine={provider} />
      </div>

      <div className="flex items-center gap-3 text-sm">
        <span className={label + " mb-0"}>Revise loops</span>
        {[1, 2].map((n) => (
          <label key={n} className="flex items-center gap-1">
            <input type="radio" name="loops" checked={loops === n} onChange={() => setLoops(n as 1 | 2)} />
            {n}
          </label>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {running ? (
          <button onClick={onStop} type="button" className="px-btn bg-[#ffe1dc] text-bad">
            Stop
          </button>
        ) : (
          <>
            <button
              disabled={!ready}
              onClick={() => submit("tailor")}
              type="button"
              className="px-btn bg-[#e8b04a] text-[#1d1a2f]"
            >
              <M fun="Run the crew" pro="Tailor my CV" />
            </button>
            <button
              disabled={!ready}
              onClick={() => submit("score")}
              type="button"
              className="px-btn bg-white text-[#1d1a2f]"
              title="Score your existing CV against this company and JD, without editing it"
            >
              Score my CV only
            </button>
            <button
              onClick={onDemo}
              type="button"
              className="px-btn bg-[#c7e9ff] text-[#1d1a2f]"
              title="Watch a scripted run on the fictional example (free, no AI calls)"
            >
              Watch a demo
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/** One-click sign-in for the Claude Code engine (runs `claude auth login` on the server). */
function ClaudeConnect({ onConnected }: { onConnected: () => void }) {
  const [phase, setPhase] = useState<"idle" | "waiting" | "done">("idle");
  const [url, setUrl] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (phase !== "waiting") return;
    const t = setInterval(async () => {
      const s = await fetch("/api/claude-login").then((r) => r.json()).catch(() => null);
      if (s?.loggedIn) {
        setPhase("done");
        setMsg(s.detail);
        onConnected();
      }
    }, 2000);
    return () => clearInterval(t);
  }, [phase, onConnected]);

  const start = async () => {
    setMsg(null);
    const r = await fetch("/api/claude-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "start" }),
    }).then((r) => r.json());
    setUrl(r.url);
    setPhase("waiting");
  };

  const send = async () => {
    const r = await fetch("/api/claude-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "code", code }),
    }).then((r) => r.json());
    setMsg(r.message);
    if (r.ok) {
      setPhase("done");
      onConnected();
    }
  };

  if (phase === "done") return <p className="mt-2 text-xs text-good">{msg ?? "Connected."}</p>;
  return (
    <div className="mt-2 space-y-2 rounded-md border border-line p-2 text-xs">
      {phase === "idle" ? (
        <button type="button" onClick={start} className="rounded-md bg-accent px-3 py-1.5 font-semibold text-accent-ink">
          Connect my Claude Pro
        </button>
      ) : (
        <>
          <p className="text-muted">
            A Claude sign-in tab opened in your browser. Approve it there.
            {url && (
              <>
                {" "}Didn&apos;t open?{" "}
                <a href={url} target="_blank" rel="noreferrer" className="text-accent underline">
                  Open sign-in
                </a>
                .
              </>
            )}
          </p>
          <p className="text-muted">If the page shows a code, paste it here:</p>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="min-w-0 flex-1 rounded border border-line bg-paper/90 px-2 py-1 font-mono text-[#1b2330]"
              placeholder="code from the sign-in page"
            />
            <button type="button" onClick={send} disabled={!code.trim()} className="rounded bg-accent px-3 py-1 font-semibold text-accent-ink disabled:opacity-40">
              Finish
            </button>
          </div>
        </>
      )}
      {msg && <p className="text-bad">{msg}</p>}
    </div>
  );
}

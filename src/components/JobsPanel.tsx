"use client";

import { useCallback, useEffect, useState } from "react";
import type { Job, SearchProfile } from "@/lib/jobs";
import { Avatar } from "./Avatar";
import { M } from "./Mode";

const TRACKED = ["picked", "applied", "interview", "offer", "rejected"];
const lines = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
const ago = (iso: string | null) => {
  if (!iso) return "";
  const d = (Date.now() - new Date(iso).getTime()) / 86400000;
  return d < 1 ? "today" : d < 2 ? "yesterday" : `${Math.floor(d)}d ago`;
};
const STALE_MS = 12 * 3600 * 1000; // Benjamin re-checks the boards if the last search is older than this

/** Benjamin: searches the job boards with your profile and brings you a list; you pick, the crew works. */
export function JobsPanel({ onPick, cvText }: { onPick: (job: Job) => void; cvText: string }) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [profile, setProfile] = useState<SearchProfile | null>(null);
  const [lastSearch, setLastSearch] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [view, setView] = useState<"finds" | "tracker">("finds");
  const [starter, setStarter] = useState<string[]>([]);
  const [f, setF] = useState({ role: "", company: "", country: "", language: "" });

  const load = useCallback(async () => {
    const d = await fetch("/api/jobs").then((r) => r.json());
    setJobs(d.jobs);
    setProfile(d.profile);
    setLastSearch(d.lastSearch);
    return d as { jobs: Job[]; profile: SearchProfile; lastSearch: string | null };
  }, []);

  const search = useCallback(
    async (p: SearchProfile) => {
      setBusy(true);
      setMsg(null);
      try {
        const r = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "search", profile: { ...p, cvText: p.cvText || cvText } }),
        }).then((r) => r.json());
        if (r.error) throw new Error(r.error);
        const down = Object.entries(r.sources).filter(([, v]) => v === "unavailable").map(([k]) => k);
        setMsg(`${r.added} new job${r.added === 1 ? "" : "s"} found.${down.length ? ` Couldn't reach: ${down.join(", ")}.` : ""}`);
        await load();
      } catch (e) {
        setMsg((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [cvText, load],
  );

  // Every visit: show the list; if it's stale and you've set up a search, Benjamin goes looking again.
  useEffect(() => {
    let alive = true;
    fetch("/api/jobs")
      .then((r) => r.json())
      .then((d: { jobs: Job[]; profile: SearchProfile; lastSearch: string | null; starter: string[] }) => {
      if (!alive) return;
      setStarter(d.starter);
      setJobs(d.jobs);
      setProfile(d.profile);
      setLastSearch(d.lastSearch);
      const stale = !d.lastSearch || Date.now() - new Date(d.lastSearch).getTime() > STALE_MS;
      if (stale && d.profile.keywords.length) search(d.profile);
      if (!d.profile.keywords.length) setShowSettings(true);
    });
    return () => {
      alive = false;
      // Leaving the tab clears the NEW badges for next time.
      fetch("/api/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "seen" }) });
    };
  }, [search]);

  const patch = async (id: string, body: object) => {
    await fetch(`/api/jobs/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    load();
  };

  const allFinds = (jobs ?? []).filter((j) => j.status === "new" || j.status === "seen");
  const has = (v: string, q: string) => v.toLowerCase().includes(q.trim().toLowerCase());
  const finds = allFinds.filter(
    (j) =>
      has(j.title, f.role) &&
      has(j.company, f.company) &&
      (!f.country || j.country === f.country) &&
      (!f.language || (f.language === "english" ? !j.languages?.length : j.languages?.includes(f.language))),
  );
  const countries = [...new Set(allFinds.map((j) => j.country ?? "Other"))].sort();
  const langs = [...new Set(allFinds.flatMap((j) => j.languages ?? []))].sort();
  const filtering = Object.values(f).some(Boolean);
  const tracked = (jobs ?? []).filter((j) => TRACKED.includes(j.status));
  const btn = "px-btn !text-[0.55rem] !px-2.5 !py-2";
  const field = "mt-1 w-full rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm text-[#1d1a2f]";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Avatar id="benjamin" size={56} />
        <div className="flex-1">
          <h2 className="font-dialog text-xl">
            <M fun="Benjamin's job board" pro="Job search" />
          </h2>
          <p className="text-sm text-muted">
            <M fun="He checks" pro="Checks" /> official job feeds (watchlist companies on Greenhouse, Lever, Ashby, Recruitee and SmartRecruiters; Arbeitnow for
            Europe; Remotive, Himalayas and Jobicy for remote; Adzuna if you add a free key) and ranks what <M fun="he finds" pro="it finds" /> by how well your CV fits. Pick one and the crew gets to work.
            {lastSearch && <> Last search: {ago(lastSearch)}.</>}
          </p>
        </div>
        <button type="button" disabled={busy || !profile} onClick={() => profile && search(profile)} className={`${btn} bg-[#e8b04a]`}>
          {busy ? "Searching…" : "Search now"}
        </button>
      </div>

      <button type="button" onClick={() => setShowSettings(!showSettings)} className="text-xs font-medium text-accent hover:underline">
        {showSettings ? "Hide search settings" : "Search settings…"}
      </button>
      {showSettings && profile && (
        <div className="grid gap-3 rounded border-2 border-[#1d1a2f] bg-white/60 p-3 sm:grid-cols-2">
          {(
            [
              ["keywords", "Job titles (one per line)", "data engineer\nanalytics engineer"],
              ["locations", "Locations (empty = anywhere)", "Netherlands\nAmsterdam"],
              ["companies", "Watchlist companies (their careers board name)", "adyen\nspotify\nbooking"],
              ["exclude", "Skip titles containing", "intern\nprincipal"],
            ] as const
          ).map(([key, label, ph]) => (
            <label key={key} className="text-xs font-semibold uppercase tracking-wide text-muted">
              {label}
              <textarea
                key={profile[key].join("|")}
                className={`${field} h-20 normal-case`}
                placeholder={ph}
                defaultValue={profile[key].join("\n")}
                onBlur={(e) => setProfile({ ...profile, [key]: lines(e.target.value) })}
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => setProfile({ ...profile, companies: [...new Set([...profile.companies, ...starter])] })}
            className="text-left text-xs font-medium text-accent hover:underline"
          >
            + Add the Netherlands starter watchlist ({starter.length} companies with public job boards: Adyen, Mollie, Miro, Elastic, Databricks…)
          </button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={profile.remote} onChange={(e) => setProfile({ ...profile, remote: e.target.checked })} />
            Include remote roles
          </label>
          <div className="flex items-end justify-end">
            <button type="button" disabled={busy || !profile.keywords.length} onClick={() => search(profile)} className={`${btn} bg-[#e8b04a]`}>
              Save & search
            </button>
          </div>
          <p className="text-xs text-muted sm:col-span-2">
            Fit % uses your ★ master CV from the archive (or the CV in the Brief). Leave the watchlist empty when searching the Netherlands and the starter list is
            used. For far more results, get a free Adzuna key at developer.adzuna.com and put ADZUNA_APP_ID and ADZUNA_APP_KEY in .env.local.
          </p>
        </div>
      )}
      {msg && <p className="font-dialog text-base">{msg}</p>}

      <div role="tablist" className="flex gap-4 border-b-2 border-[#d3c9ad] pb-1">
        <button role="tab" aria-selected={view === "finds"} className="px-tab" type="button" onClick={() => setView("finds")}>
          Finds ({finds.length})
        </button>
        <button role="tab" aria-selected={view === "tracker"} className="px-tab" type="button" onClick={() => setView("tracker")}>
          Applications ({tracked.length})
        </button>
      </div>

      {view === "finds" && allFinds.length > 0 && (
        <div className="jf flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted">
            Role
            <input className={`${field} normal-case`} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} placeholder="e.g. research" />
          </label>
          <label className="text-xs font-semibold uppercase tracking-wide text-muted">
            Company
            <input className={`${field} normal-case`} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} placeholder="Any" />
          </label>
          <label className="text-xs font-semibold uppercase tracking-wide text-muted">
            Country
            <select className={`${field} normal-case`} value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}>
              <option value="">Any</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c} ({allFinds.filter((j) => j.country === c).length})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold uppercase tracking-wide text-muted">
            Language needed
            <select className={`${field} normal-case`} value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}>
              <option value="">Any</option>
              <option value="english">English only</option>
              {langs.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {filtering && (
            <button type="button" className="mb-2 text-xs font-medium text-accent hover:underline" onClick={() => setF({ role: "", company: "", country: "", language: "" })}>
              Clear ({finds.length} of {allFinds.length})
            </button>
          )}
        </div>
      )}
      {view === "finds" && (
        <ul className="space-y-2">
          {jobs === null && <li className="text-sm text-muted">Loading…</li>}
          {jobs && !allFinds.length && <li className="font-dialog text-lg text-muted">Nothing new yet. Set what to look for under Search settings, then SEARCH NOW.</li>}
          {jobs && allFinds.length > 0 && !finds.length && <li className="font-dialog text-lg text-muted">No finds match these filters.</li>}
          {finds.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center gap-3 rounded border-2 border-[#1d1a2f] bg-white p-3">
              <div
                className={`font-pixel w-14 shrink-0 text-center text-xs ${j.fit == null ? "text-muted" : j.fit >= 60 ? "text-good" : j.fit >= 35 ? "text-warn" : "text-bad"}`}
                title="Share of the posting's recognised skills your CV shows"
              >
                {j.fit == null ? "–" : `${j.fit}%`}
                <div className="font-dialog text-[10px] text-muted">fit</div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {j.status === "new" && <span className="mr-2 rounded bg-[#e8b04a] px-1.5 py-0.5 text-[10px] font-bold">NEW</span>}
                  {j.title}
                </p>
                <p className="line-clamp-2 text-sm text-muted">
                  {j.company} · {j.location || "Location not stated"} · {ago(j.posted_at)} · via {j.source}
                </p>
                {j.languages && j.languages.length > 0 && <p className="mt-1 text-xs font-medium text-warn">Needs {j.languages.join(" and ")}</p>}
              </div>
              <div className="flex gap-2">
                <a href={j.url} target="_blank" rel="noreferrer" className={`${btn} bg-white`}>
                  View
                </a>
                <button type="button" onClick={() => patch(j.id, { status: "dismissed" })} className={`${btn} bg-white`}>
                  Skip
                </button>
                <button type="button" onClick={() => onPick(j)} className={`${btn} bg-[#79c25a]`}>
                  Tailor & apply
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {view === "tracker" && (
        <ul className="space-y-2">
          {!tracked.length && <li className="font-dialog text-lg text-muted">No applications yet. Pick a job and it will be tracked here.</li>}
          {tracked.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center gap-3 rounded border-2 border-[#1d1a2f] bg-white p-3">
              <div className="min-w-0 flex-1">
                <a href={j.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
                  {j.title}
                </a>
                <p className="text-sm text-muted">
                  {j.company} · updated {ago(j.updated_at)}
                </p>
              </div>
              <select
                value={j.status}
                onChange={(e) => patch(j.id, { status: e.target.value })}
                className="rounded border-2 border-[#1d1a2f] bg-white px-2 py-1 text-sm"
                aria-label={`Status for ${j.title}`}
              >
                {TRACKED.map((s) => (
                  <option key={s} value={s}>
                    {s === "picked" ? "preparing" : s}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

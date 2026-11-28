"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CV_FORMATS, CV_FORMAT_LABELS, resumeToHtml, type CvFormat } from "@/lib/cvHtml";
import { isLatex } from "@/lib/exporters/texPatch";
import type { Brief, Report, Resume } from "@/lib/schema";
import { openInOverleaf } from "@/lib/texEdits";
import { LatexEditor } from "./LatexEditor";

type Look = CvFormat | "mine";
type ExportType = "pdf" | "docx" | "tex" | "md" | "txt" | "mytex" | "mypdf";

const A4_W = 794; // 210mm at 96dpi
const A4_H = 1123;

export function versionsOf(report: Report): { label: string; resume: Resume }[] {
  const v = [{ label: "Original", resume: report.original }];
  if (report.edit) v.push({ label: "Crew v1 (first edit)", resume: report.edit.resume });
  const crewLoops = report.revisions.length - (report.answers?.length ? 1 : 0);
  report.revisions.forEach((r, i) =>
    v.push({ label: i < crewLoops ? `Revision ${i + 1}` : `With your answers${i > crewLoops ? ` (${i - crewLoops + 1})` : ""}`, resume: r.resume }),
  );
  if (v.length > 1) v[v.length - 1] = { ...v[v.length - 1], label: `${v[v.length - 1].label} · Final` };
  return v;
}

async function download(body: object, fallbackName: string) {
  const res = await fetch("/api/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Export failed (${res.status})`);
  const blob = await res.blob();
  const name = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function CvStudio({ report, brief }: { report: Report; brief: Brief | null }) {
  const versions = useMemo(() => versionsOf(report), [report]);
  const [vi, setVi] = useState(versions.length - 1);
  const v = versions[Math.min(vi, versions.length - 1)];
  const sourceTex = brief && isLatex(brief.cvText) ? brief.cvText : null;
  const [look, setLook] = useState<Look>(sourceTex ? "mine" : "jake");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  // Scale the A4 preview to the available width.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / A4_W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [pages, setPages] = useState(1);

  // "Your LaTeX": compile the patched .tex to a PDF for the preview.
  const [pdfUrl, setPdfUrl] = useState<{ key: string; url: string } | null>(null);
  const [pdfErr, setPdfErr] = useState<{ key: string; text: string } | null>(null);
  const pdfKey = `${vi}:${JSON.stringify(v.resume).length}`;
  useEffect(() => {
    if (look !== "mine" || !sourceTex || pdfUrl?.key === pdfKey) return;
    let cancelled = false;
    fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resume: v.resume, original: report.original, sourceTex, type: "mypdf", inline: true }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Compile failed");
        return res.blob();
      })
      .then((b) => !cancelled && setPdfUrl({ key: pdfKey, url: URL.createObjectURL(b) }))
      .catch((e) => !cancelled && setPdfErr({ key: pdfKey, text: (e as Error).message }));
    return () => {
      cancelled = true;
    };
  }, [look, sourceTex, pdfKey, pdfUrl?.key, v.resume, report.original]);

  const doExport = async (type: ExportType) => {
    setBusy(type);
    setMsg(null);
    try {
      const style = look === "mine" ? "jake" : look;
      await download({ resume: v.resume, style, type, sourceTex: sourceTex ?? undefined, original: report.original }, `cv.${type}`);
      setMsg({ text: "Downloaded." });
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(null);
    }
  };

  // The .tex behind the current version and format: your own source patched, or the chosen template.
  const getTex = async () => {
    const style = look === "mine" ? "jake" : look;
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resume: v.resume, style, type: look === "mine" ? "mytex" : "tex", sourceTex: sourceTex ?? undefined, original: report.original }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't build the LaTeX");
    return res.text();
  };
  const [editorTex, setEditorTex] = useState<string | null>(null);
  const withTex = async (key: string, then: (tex: string) => void) => {
    setBusy(key);
    setMsg(null);
    try {
      then(await getTex());
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(null);
    }
  };

  const btn = "px-btn bg-white text-[#1d1a2f] !text-[0.55rem] !px-2.5 !py-2";
  const looks: Look[] = sourceTex ? ["mine", ...CV_FORMATS] : [...CV_FORMATS];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted">
          Version
          <select value={vi} onChange={(e) => setVi(Number(e.target.value))} className="mt-1 block rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm normal-case text-[#1d1a2f]">
            {versions.map((x, i) => (
              <option key={i} value={i}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-wide text-muted">
          Format
          <select value={look} onChange={(e) => setLook(e.target.value as Look)} className="mt-1 block rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm normal-case text-[#1d1a2f]">
            {looks.map((l) => (
              <option key={l} value={l}>
                {l === "mine" ? "Your LaTeX (exact, edited in place)" : CV_FORMAT_LABELS[l]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {look === "mine" ? (
          <>
            <button type="button" className={btn} disabled={!!busy} onClick={() => doExport("mypdf")}>
              {busy === "mypdf" ? "…" : "⬇ PDF (your LaTeX)"}
            </button>
            <button type="button" className={btn} disabled={!!busy} onClick={() => doExport("mytex")}>
              {busy === "mytex" ? "…" : "⬇ main.tex (Overleaf)"}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={btn} disabled={!!busy} onClick={() => doExport("pdf")}>
              {busy === "pdf" ? "…" : "⬇ PDF"}
            </button>
            <button type="button" className={btn} disabled={!!busy} onClick={() => doExport("tex")}>
              {busy === "tex" ? "…" : "⬇ LaTeX"}
            </button>
          </>
        )}
        <button type="button" className={btn} disabled={!!busy} onClick={() => doExport("docx")}>
          {busy === "docx" ? "…" : "⬇ Word"}
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => doExport("md")}>
          {busy === "md" ? "…" : "⬇ Markdown"}
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => doExport("txt")}>
          {busy === "txt" ? "…" : "⬇ Text"}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="px-btn bg-[#e8b04a] text-[#1d1a2f] !text-[0.55rem] !px-2.5 !py-2" disabled={!!busy} onClick={() => withTex("edit", setEditorTex)}>
          {busy === "edit" ? "…" : "Edit LaTeX with AI"}
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => withTex("overleaf", openInOverleaf)}>
          {busy === "overleaf" ? "…" : "Open in Overleaf"}
        </button>
      </div>
      {editorTex != null && <LatexEditor initialTex={editorTex} brief={brief} onClose={() => setEditorTex(null)} />}
      {msg && <p className={`text-xs ${msg.bad ? "text-bad" : "text-good"}`}>{msg.text}</p>}
      {look === "mine" && (
        <p className="text-xs text-muted">
          Your own .tex with only the wording changed: same preamble, macros, icons and spacing. Word/Markdown/Text use the crew&apos;s structured
          version.
        </p>
      )}

      <div ref={wrapRef} className="w-full overflow-hidden rounded border-2 border-[#1d1a2f] bg-[#cfd6e0] p-2">
        {look === "mine" ? (
          pdfUrl?.key === pdfKey ? (
            <iframe title="Your LaTeX preview" src={pdfUrl.url} className="h-[80vh] w-full bg-white" />
          ) : pdfErr?.key === pdfKey ? (
            <p className="p-6 text-sm text-bad">{pdfErr.text}</p>
          ) : (
            <p className="font-dialog p-6 text-lg">Typesetting your LaTeX… (the first time takes a minute while it fetches packages)</p>
          )
        ) : (
          <div style={{ width: A4_W * scale, height: A4_H * pages * scale }} className="mx-auto">
            <iframe
              title="CV preview"
              srcDoc={resumeToHtml(v.resume, look)}
              style={{ width: A4_W, height: A4_H * pages, transform: `scale(${scale})`, transformOrigin: "top left" }}
              className="block bg-white shadow-lg"
              onLoad={(e) => {
                const h = e.currentTarget.contentDocument?.documentElement.scrollHeight ?? A4_H;
                setPages(Math.max(1, Math.ceil((h - 4) / A4_H)));
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

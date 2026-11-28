"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Provider } from "@/lib/config";
import type { Brief } from "@/lib/schema";
import { applyTexEdits, openInOverleaf, type TexEdit } from "@/lib/texEdits";
import { ENGINE_KEY } from "./BriefPanel";
import { M } from "./Mode";
import { loadPrefs } from "./ModelPicker";

type Msg = { role: "user" | "assistant"; content: string; before?: string; note?: string };

const SUGGESTIONS = ["Make it fit on one page", "Add a Certifications section", "Tighten the summary to two lines", "Fix any compile errors"];

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Full-screen LaTeX editor: source left, live PDF right, AI assistant alongside. */
export function LatexEditor({ initialTex, brief, onClose }: { initialTex: string; brief: Brief | null; onClose: () => void }) {
  const [tex, setTex] = useState(initialTex);
  const [savedTex, setSavedTex] = useState(initialTex);
  const [pdf, setPdf] = useState<string | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [compileErr, setCompileErr] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const compileId = useRef(0);
  const pdfRef = useRef<string | null>(null);

  const compile = useCallback(async (source: string) => {
    const id = ++compileId.current;
    setCompiling(true);
    try {
      const res = await fetch("/api/latex", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tex: source }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Compile failed");
      const url = URL.createObjectURL(await res.blob());
      if (id !== compileId.current) return URL.revokeObjectURL(url); // a newer compile is on its way
      if (pdfRef.current) URL.revokeObjectURL(pdfRef.current);
      pdfRef.current = url;
      setPdf(url);
      setCompileErr(null);
    } catch (e) {
      if (id === compileId.current) setCompileErr((e as Error).message);
    } finally {
      if (id === compileId.current) setCompiling(false);
    }
  }, []);

  // Recompile shortly after typing stops; keep the last good PDF on screen meanwhile.
  useEffect(() => {
    const t = setTimeout(() => compile(tex), 1500);
    return () => clearTimeout(t);
  }, [tex, compile]);

  // Behave like a page of its own: no scrolling the app underneath.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      if (pdfRef.current) URL.revokeObjectURL(pdfRef.current);
    };
  }, []);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "end" });
  }, [msgs, thinking]);

  const dirty = tex !== savedTex;
  const close = () => {
    if (dirty && !confirm("You have unsaved changes. Leave the editor anyway?")) return;
    onClose();
  };

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || thinking) return;
    const el = area.current;
    const selection = el && el.selectionEnd > el.selectionStart ? tex.slice(el.selectionStart, el.selectionEnd) : "";
    const history = msgs.slice(-8).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setThinking(true);
    try {
      let provider: Provider | undefined;
      try {
        provider = (localStorage.getItem(ENGINE_KEY) as Provider) ?? undefined;
      } catch {}
      const res = await fetch("/api/latex/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tex, request: q, selection, history, provider, prefs: loadPrefs() }),
      });
      const out = (await res.json()) as { reply?: string; edits?: TexEdit[]; error?: string };
      if (!res.ok) throw new Error(out.error ?? "The assistant failed");
      const edits = out.edits ?? [];
      const { tex: next, missed } = applyTexEdits(tex, edits);
      const applied = edits.length - missed.length;
      const note =
        edits.length === 0
          ? undefined
          : missed.length
            ? `Applied ${applied} of ${edits.length} changes; ${missed.length} no longer matched the source.`
            : `Applied ${applied} change${applied === 1 ? "" : "s"}.`;
      setMsgs((m) => [...m, { role: "assistant", content: out.reply ?? "", note, before: applied ? tex : undefined }]);
      if (applied) setTex(next);
    } catch (e) {
      setMsgs((m) => [...m, { role: "assistant", content: (e as Error).message, note: "Error" }]);
    } finally {
      setThinking(false);
    }
  };

  const saveToArchive = async () => {
    setStatus("Saving…");
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: [brief?.role, brief?.company].filter(Boolean).join(" · ") || "Edited LaTeX CV",
        role: brief?.role ?? "",
        company: brief?.company ?? "",
        tags: ["latex"],
        format: "latex",
        sourceText: tex,
        notes: "Edited in the LaTeX editor.",
      }),
    });
    if (!res.ok) return setStatus((await res.json().catch(() => ({}))).error ?? "Save failed");
    setSavedTex(tex);
    setStatus("Saved to your archive");
  };

  const lines = tex.split("\n").length;

  return (
    <div className="le" role="dialog" aria-modal="true" aria-label="LaTeX editor">
      <header className="le-bar">
        <button type="button" className="le-btn le-ghost" onClick={close}>
          ← Back
        </button>
        <h2>
          main.tex {dirty && <span className="le-dot" title="Unsaved changes" />}
        </h2>
        <span className="le-state">{compiling ? "Compiling…" : compileErr ? "Compile error" : pdf ? "Up to date" : ""}</span>
        <div className="le-actions">
          {status && <span className="le-status">{status}</span>}
          <button type="button" className="le-btn" onClick={() => save(new Blob([tex], { type: "application/x-tex" }), "main.tex")}>
            Download .tex
          </button>
          <button type="button" className="le-btn" disabled={!pdf} onClick={() => pdf && fetch(pdf).then((r) => r.blob()).then((b) => save(b, "CV.pdf"))}>
            Download PDF
          </button>
          <button type="button" className="le-btn" onClick={() => openInOverleaf(tex)}>
            Open in Overleaf
          </button>
          <button type="button" className="le-btn le-primary" onClick={saveToArchive}>
            Save to archive
          </button>
        </div>
      </header>

      <div className="le-body">
        <section className="le-pane le-source" aria-label="LaTeX source">
          <div className="le-code">
            <div ref={gutter} className="le-gutter" aria-hidden>
              {Array.from({ length: lines }, (_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
            <textarea
              ref={area}
              value={tex}
              spellCheck={false}
              aria-label="LaTeX source"
              onChange={(e) => setTex(e.target.value)}
              onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
              onKeyDown={(e) => {
                if (e.key === "Tab") {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const s = el.selectionStart;
                  setTex(tex.slice(0, s) + "  " + tex.slice(el.selectionEnd));
                  requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
                }
                if ((e.metaKey || e.ctrlKey) && e.key === "s") {
                  e.preventDefault();
                  compile(tex);
                }
              }}
            />
          </div>
          {compileErr && <p className="le-err">{compileErr}</p>}
        </section>

        <section className="le-pane le-preview" aria-label="PDF preview">
          {pdf ? (
            <iframe title="Compiled CV" src={`${pdf}#toolbar=0&view=FitH`} />
          ) : (
            <p className="le-wait">{compileErr ? "Fix the error on the left to see the PDF." : "Typesetting… the first compile can take a minute while packages download."}</p>
          )}
        </section>

        <aside className="le-pane le-chat" aria-label="Assistant">
          <h3>
            <M fun="Mike · LaTeX help" pro="Assistant" />
          </h3>
          <div className="le-msgs">
            {msgs.length === 0 && (
              <div className="le-hint">
                <p>Ask for a change in plain words. Select text in the editor first to point at a specific part.</p>
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" className="le-chip" onClick={() => ask(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`le-msg le-${m.role}`}>
                <p>{m.content}</p>
                {m.note && <small>{m.note}</small>}
                {m.before != null && (
                  <button type="button" className="le-undo" onClick={() => setTex(m.before!)}>
                    Undo this change
                  </button>
                )}
              </div>
            ))}
            {thinking && <div className="le-msg le-assistant le-typing">Editing…</div>}
            <div ref={chatEnd} />
          </div>
          <form
            className="le-input"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Add a Projects section after Experience"
              rows={3}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(input);
                }
              }}
            />
            <button type="submit" className="le-btn le-primary" disabled={thinking || !input.trim()}>
              Send
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}

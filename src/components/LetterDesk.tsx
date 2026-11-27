"use client";

import { useState } from "react";
import { M } from "./Mode";
import type { LetterResult, Resume } from "@/lib/schema";
import type { LetterOpts } from "./useCrew";

const PHRASES = /\b(passionate|delve|leverage|synergy|thrilled|fast-paced|proven track record|furthermore|moreover|in conclusion)\b|—|!/gi;

export function LetterDesk({
  resume,
  letter,
  working,
  onWrite,
  onEdit,
}: {
  resume: Resume;
  letter: LetterResult | null;
  working: boolean;
  onWrite: (o: LetterOpts) => void;
  onEdit: (l: LetterResult) => void;
}) {
  const [notes, setNotes] = useState("");
  const [tone, setTone] = useState<LetterOpts["tone"]>("warm");
  const [length, setLength] = useState<LetterOpts["length"]>("standard");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const words = letter ? letter.letter.trim().split(/\s+/).length : 0;
  const tells = letter ? [...new Set((letter.letter.match(PHRASES) ?? []).map((m) => m.toLowerCase()))] : [];

  const download = async (type: "letter-pdf" | "letter-docx" | "letter-txt") => {
    if (!letter) return;
    setMsg(null);
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resume, type, letter: letter.letter }),
    });
    if (!res.ok) return setMsg({ text: (await res.json().catch(() => ({}))).error ?? "Export failed", bad: true });
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "letter";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const sel = "mt-1 block rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm normal-case text-[#1d1a2f]";
  const btn = "px-btn bg-white text-[#1d1a2f] !text-[0.55rem] !px-2.5 !py-2";

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-dialog text-xl">
          <M fun="Harvey's desk: your motivation letter" pro="Motivation letter" />
        </h2>
        <p className="text-sm text-muted">
          <M fun="Harvey writes" pro="Written" /> from your tailored CV and your answers, in a plain human voice without the usual AI tells. Nothing is invented. The
          more of your own reasons you give him below, the more it sounds like you, and that matters more than any detector.
        </p>
      </div>

      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Why this role / company, in your own words (optional but powerful)</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. I used their app when I lived in Rotterdam; I want to move from pure data work to shaping how the business uses it…"
          className="mt-1 h-24 w-full rounded border-2 border-[#1d1a2f] bg-white px-2 py-1.5 text-sm text-[#1d1a2f]"
        />
      </label>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted">
          Tone
          <select value={tone} onChange={(e) => setTone(e.target.value as LetterOpts["tone"])} className={sel}>
            <option value="warm">Warm</option>
            <option value="direct">Direct</option>
            <option value="formal">Formal</option>
          </select>
        </label>
        <label className="text-xs font-semibold uppercase tracking-wide text-muted">
          Length
          <select value={length} onChange={(e) => setLength(e.target.value as LetterOpts["length"])} className={sel}>
            <option value="short">Short (~200 words)</option>
            <option value="standard">Standard (~300)</option>
            <option value="detailed">Detailed (~400)</option>
          </select>
        </label>
        <button type="button" disabled={working} onClick={() => onWrite({ notes, tone, length })} className="px-btn bg-[#e8b04a] text-[#1d1a2f]">
          {working ? "Writing…" : letter ? "Rewrite" : "Write letter"}
        </button>
      </div>

      {letter && (
        <div className="space-y-2">
          <p className="text-sm">
            <span className="font-semibold">Subject:</span> {letter.subject}
          </p>
          <textarea
            value={letter.letter}
            onChange={(e) => onEdit({ ...letter, letter: e.target.value })}
            className="h-[28rem] w-full rounded border-2 border-[#1d1a2f] bg-white p-4 font-serif text-[15px] leading-relaxed text-[#1b2330]"
            aria-label="Motivation letter (editable)"
          />
          <p className="text-xs text-muted">
            {words} words
            {letter.placeholders.length > 0 && (
              <>
                {" "}
                · <span className="font-semibold text-warn">fill in: {letter.placeholders.join(", ")}</span>
              </>
            )}
            {tells.length > 0 ? (
              <span className="ml-1 text-warn"> · AI-ish phrasing spotted: {tells.join(", ")}; consider rewording</span>
            ) : (
              <span className="ml-1 text-good"> · no stock AI phrases found</span>
            )}
          </p>
          {letter.factsUsed.length > 0 && <p className="text-xs text-muted">Built on: {letter.factsUsed.join(" · ")}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => download("letter-pdf")}>
              ⬇ PDF
            </button>
            <button type="button" className={btn} onClick={() => download("letter-docx")}>
              ⬇ Word
            </button>
            <button type="button" className={btn} onClick={() => download("letter-txt")}>
              ⬇ Text
            </button>
            <button
              type="button"
              className={btn}
              onClick={async () => {
                await navigator.clipboard.writeText(letter.letter);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          {msg && <p className={`text-xs ${msg.bad ? "text-bad" : "text-good"}`}>{msg.text}</p>}
        </div>
      )}
    </div>
  );
}

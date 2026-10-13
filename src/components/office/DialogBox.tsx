"use client";

import { useEffect, useState } from "react";
import type { Narration } from "./OfficeScene";

/** Pokémon-style text box with a typewriter effect. */
export function DialogBox({ line, onClick }: { line: Narration | null; onClick?: () => void }) {
  const full = line ? line.text : "Welcome to Resume it HQ! Fill in the brief below, then press RUN THE CREW.";
  // The parent re-keys this component per line, so the typewriter restarts from scratch.
  const [shown, setShown] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? full : "",
  );

  useEffect(() => {
    let i = shown.length;
    if (i >= full.length) return;
    const t = setInterval(() => {
      i += 2;
      setShown(full.slice(0, i));
      if (i >= full.length) clearInterval(t);
    }, 22);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-dialog w-full text-left ${line?.tone === "alert" ? "px-dialog-alert" : ""}`}
      aria-live="polite"
    >
      {line && <span className="font-pixel mr-2 text-[0.7rem]">{line.who}:</span>}
      <span className="font-dialog">{shown}</span>
      {shown.length >= full.length && <span className="caret">▼</span>}
    </button>
  );
}

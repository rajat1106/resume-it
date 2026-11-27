"use client";

import { useSyncExternalStore } from "react";

// Two looks, one app: "pro" (default, market-ready) and "fun" (the pixel buddy office).
// The choice lives on <html data-mode>, set before first paint by the script in layout.tsx.
export const MODE_KEY = "resume-it.mode";
export type Mode = "pro" | "fun";

const subscribe = (cb: () => void) => {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  return () => obs.disconnect();
};
const read = (): Mode => (document.documentElement.dataset.mode === "fun" ? "fun" : "pro");

export function useMode(): Mode {
  return useSyncExternalStore(subscribe, read, () => "pro");
}

export function setMode(m: Mode) {
  document.documentElement.dataset.mode = m;
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {}
}

/** Text that differs by mode. Both render; CSS shows the right one, so there's no hydration flicker. */
export function M({ fun, pro }: { fun: React.ReactNode; pro: React.ReactNode }) {
  return (
    <>
      <span className="fun-only">{fun}</span>
      <span className="pro-only">{pro}</span>
    </>
  );
}

export function ModeToggle() {
  const mode = useMode();
  return (
    <button
      type="button"
      onClick={() => setMode(mode === "pro" ? "fun" : "pro")}
      className="mode-toggle"
      aria-label={mode === "pro" ? "Switch to Crew mode (pixel buddies)" : "Switch to Professional mode"}
    >
      {mode === "pro" ? "Crew mode" : "Professional mode"}
    </button>
  );
}

/** The no-flash snippet for <head>. */
export const MODE_SCRIPT = `try{document.documentElement.dataset.mode=localStorage.getItem("${MODE_KEY}")==="fun"?"fun":"pro"}catch(e){document.documentElement.dataset.mode="pro"}`;

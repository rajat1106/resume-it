"use client";

import { useState } from "react";
import { M } from "./Mode";
import {
  EFFORTS,
  MODEL_CHOICES,
  MODEL_LABELS,
  PREF_AGENTS,
  PREF_AGENT_LABELS,
  PRESETS,
  RELATIVE_COST,
  type AgentPrefs,
} from "@/lib/modelPrefs";

const KEY = "resume-it.model-prefs";

/** Loads the saved choice (per browser); falls back to Balanced. */
export function loadPrefs(): AgentPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...PRESETS.balanced.prefs, ...JSON.parse(raw) };
  } catch {}
  return PRESETS.balanced.prefs;
}
function savePrefs(p: AgentPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}

export function ModelPicker({
  value,
  onChange,
  engine,
}: {
  value: AgentPrefs;
  onChange: (p: AgentPrefs) => void;
  engine: string | null;
}) {
  const [open, setOpen] = useState(false);
  const set = (p: AgentPrefs) => {
    onChange(p);
    savePrefs(p);
  };
  const activePreset = (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find(
    (k) => JSON.stringify(PRESETS[k].prefs) === JSON.stringify(value),
  );

  if (engine === "ollama" || engine === "local")
    return <p className="mt-1 text-xs text-muted">Local engine: every buddy uses your local model, so there are no model or effort choices here.</p>;

  const sel = "rounded border border-[#1d1a2f] bg-white px-1.5 py-1 text-xs text-[#1d1a2f]";
  return (
    <div className="mt-2 rounded-md border-2 border-[#1d1a2f] bg-white/60 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Models & effort</span>
        {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => set(PRESETS[k].prefs)}
            className={`px-btn !text-[0.5rem] !px-2 !py-1.5 ${activePreset === k ? "bg-[#e8b04a]" : "bg-white"}`}
            title={PRESETS[k].hint}
          >
            {PRESETS[k].label}
          </button>
        ))}
        {!activePreset && <span className="text-xs text-muted">(custom)</span>}
        <button type="button" onClick={() => setOpen(!open)} className="ml-auto text-xs font-medium text-accent hover:underline">
          {open ? "Hide details" : "Per buddy…"}
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">
        {activePreset ? PRESETS[activePreset].hint : "Your own mix."}{" "}
        {engine === "claude-code" ? "Counts against your Claude plan's usage limits." : "Billed per token on your API key."}
      </p>
      {open && (
        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="py-1 font-semibold">Buddy</th>
              <th className="font-semibold">Model</th>
              <th className="font-semibold">Effort</th>
            </tr>
          </thead>
          <tbody>
            {PREF_AGENTS.map((a) => (
              <tr key={a}>
                <td className="py-0.5 pr-2">
                  <M fun={PREF_AGENT_LABELS[a]} pro={PREF_AGENT_LABELS[a].split(" · ")[1]} />
                </td>
                <td className="pr-2">
                  <select
                    value={value[a].model}
                    onChange={(e) => set({ ...value, [a]: { ...value[a], model: e.target.value } })}
                    className={sel}
                    aria-label={`${PREF_AGENT_LABELS[a]} model`}
                  >
                    {MODEL_CHOICES.map((m) => (
                      <option key={m} value={m}>
                        {MODEL_LABELS[m]} ({RELATIVE_COST[m]})
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    value={value[a].effort}
                    onChange={(e) => set({ ...value, [a]: { ...value[a], effort: e.target.value } })}
                    className={sel}
                    aria-label={`${PREF_AGENT_LABELS[a]} effort`}
                  >
                    {EFFORTS.map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open && (
        <p className="mt-2 text-[11px] text-muted">
          Cost per token relative to Sonnet, from API list prices. Higher effort means more thinking tokens. Low or medium is plenty for
          parsing and screening; save high effort for editing and fact-checking.
        </p>
      )}
    </div>
  );
}

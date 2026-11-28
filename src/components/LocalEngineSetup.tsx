"use client";

import { useState } from "react";

export type LocalCfg = { ollamaModel: string; url: string; model: string; hasKey: boolean };

const PRESETS: [string, string][] = [
  ["LM Studio", "http://127.0.0.1:1234/v1"],
  ["llama.cpp", "http://127.0.0.1:8080/v1"],
  ["Jan", "http://127.0.0.1:1337/v1"],
  ["vLLM", "http://127.0.0.1:8000/v1"],
  ["LocalAI", "http://127.0.0.1:8080/v1"],
  ["Ollama (OpenAI API)", "http://127.0.0.1:11434/v1"],
];

const save = async (patch: Partial<LocalCfg> & { apiKey?: string }) => {
  const res = await fetch("/api/providers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't save");
};

const Code = ({ children }: { children: string }) => <code className="rounded bg-[#1d1a2f]/10 px-1 py-0.5 font-mono text-[11px]">{children}</code>;

/** Model choice for Ollama, and address + model for any other OpenAI-compatible local server, with setup steps. */
export function LocalEngineSetup({ engine, models, cfg, onSaved }: { engine: "ollama" | "local"; models: string[]; cfg: LocalCfg; onSaved: () => void }) {
  const [url, setUrl] = useState(cfg.url || PRESETS[0][1]);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (patch: Parameters<typeof save>[0]) => {
    setBusy(true);
    setErr(null);
    try {
      await save(patch);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const box = "mt-2 space-y-2 rounded-md border-2 border-[#1d1a2f] bg-white/60 p-2 text-xs";
  const input = "w-full rounded border border-[#1d1a2f] bg-white px-2 py-1.5 text-xs text-[#1d1a2f]";

  if (engine === "ollama")
    return (
      <div className={box}>
        <label className="block font-semibold">
          Model
          <select className={`${input} mt-1`} value={cfg.ollamaModel} disabled={busy} onChange={(e) => run({ ollamaModel: e.target.value })}>
            <option value="">Default from .env.local</option>
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        {err && <p className="text-bad">{err}</p>}
        <details>
          <summary className="cursor-pointer font-medium text-accent">How to set up Ollama</summary>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
            <li>Install Ollama from ollama.com and open it (or run <Code>ollama serve</Code>).</li>
            <li>
              Download a model, e.g. <Code>ollama pull qwen3.5:9b</Code>. Bigger models write better but need more memory; 8–14B is a good start on a 16 GB Mac.
            </li>
            <li>Pick it in the Model list above. New downloads appear when you reopen the Engine list.</li>
          </ol>
        </details>
      </div>
    );

  return (
    <div className={box}>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map(([name, u]) => (
          <button key={name} type="button" onClick={() => setUrl(u)} className={`rounded border px-2 py-1 ${url === u ? "border-[#1d1a2f] bg-white font-semibold" : "border-[#1d1a2f]/30"}`}>
            {name}
          </button>
        ))}
      </div>
      <label className="block font-semibold">
        Server address (OpenAI-compatible, ends in /v1)
        <input className={`${input} mt-1 font-mono`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:1234/v1" />
      </label>
      <label className="block font-semibold">
        API key <span className="font-normal text-muted">(only if your server asks for one{cfg.hasKey ? "; one is saved" : ""})</span>
        <input className={`${input} mt-1`} type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
      </label>
      <button type="button" disabled={busy || !url.trim()} onClick={() => run({ url: url.trim(), ...(key ? { apiKey: key } : {}) })} className="px-btn bg-white !px-2.5 !py-1.5 !text-[0.55rem]">
        {busy ? "Checking…" : "Save & check connection"}
      </button>
      {models.length > 0 && (
        <label className="block font-semibold">
          Model
          <select className={`${input} mt-1`} value={cfg.model} disabled={busy} onChange={(e) => run({ model: e.target.value })}>
            <option value="">Choose…</option>
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      )}
      {err && <p className="text-bad">{err}</p>}
      <details>
        <summary className="cursor-pointer font-medium text-accent">How to connect a local LLM</summary>
        <div className="mt-1 space-y-2 text-muted">
          <p>Any app that serves the OpenAI chat API works. Start its server, pick its preset above, press Save & check connection, then choose the model.</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>LM Studio:</b> download a model, open the Developer tab and switch on Start server (port 1234).
            </li>
            <li>
              <b>llama.cpp:</b> run <Code>llama-server -m your-model.gguf --port 8080 -c 16384</Code>.
            </li>
            <li>
              <b>Jan:</b> Settings → Local API Server → Start server (port 1337).
            </li>
            <li>
              <b>vLLM:</b> run <Code>vllm serve your/model --port 8000</Code>.
            </li>
            <li>
              <b>LocalAI:</b> start it with Docker (port 8080) and load a model.
            </li>
            <li>
              <b>Anything else</b> (text-generation-webui with --api, KoboldCpp, a machine on your network): use its /v1 address.
            </li>
          </ul>
          <p>Give it a context window of at least 16k tokens; CVs and job posts are long. Instruction-tuned models of 8B and up work best.</p>
        </div>
      </details>
    </div>
  );
}

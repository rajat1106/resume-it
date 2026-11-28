import "server-only";
import { z } from "zod";
import { localLlm } from "../settings";
import { AgentError, type ProviderImpl } from "./types";

// Any local server that speaks the OpenAI chat API: LM Studio, llama.cpp (llama-server), Jan, vLLM, LocalAI, Ollama's /v1…
const base = () => (localLlm().url || "http://127.0.0.1:1234/v1").replace(/\/+$/, "");
const headers = () => {
  const key = localLlm().apiKey;
  return { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) };
};

// Servers that reject json_schema response_format; remember and fall back to prompt-only JSON.
const noSchema = new Set<string>();

export const completeLocal: ProviderImpl = async (req) => {
  const model = localLlm().model;
  if (!model) throw new AgentError("Pick a model for your local LLM in the Brief (Engine → Other local LLM → Check connection).");
  const schema = req.schema ? z.toJSONSchema(req.schema) : undefined;
  const system = schema
    ? `${req.system}\n\nRespond with ONLY a single JSON object (no prose, no code fences) that matches this JSON Schema exactly:\n${JSON.stringify(schema)}`
    : req.system;
  const url = `${base()}/chat/completions`;
  const send = (withSchema: boolean) =>
    fetch(url, {
      method: "POST",
      headers: headers(),
      signal: req.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [{ role: "system", content: system }, ...req.messages],
        ...(schema && withSchema ? { response_format: { type: "json_schema", json_schema: { name: "output", schema } } } : {}),
      }),
    });

  let res: Response;
  try {
    res = await send(!noSchema.has(url));
    if (!res.ok && schema && [400, 422, 500, 501].includes(res.status)) {
      noSchema.add(url);
      res = await send(false);
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new AgentError(`Can't reach your local LLM at ${base()}. Start its server, then try again.`);
  }
  if (!res.ok) throw new AgentError(`Local LLM error ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
  const d = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  const choice = d.choices?.[0];
  if (choice?.finish_reason === "length") throw new AgentError(`${req.label} hit your local model's length limit. Raise its context length in the server's settings.`);
  const text = choice?.message?.content ?? "";
  req.onText?.(text);
  return {
    text,
    usage: { agent: req.label, model: `local:${model}`, input: d.usage?.prompt_tokens ?? 0, output: d.usage?.completion_tokens ?? 0, cacheRead: 0, cacheWrite: 0, cost: 0 },
  };
};

export async function localStatus(): Promise<{ ok: boolean; detail: string; models: string[] }> {
  try {
    const res = await fetch(`${base()}/models`, { headers: headers(), signal: AbortSignal.timeout(2000) });
    if (!res.ok) return { ok: false, detail: `${base()} answered ${res.status}`, models: [] };
    const models = (((await res.json()) as { data?: { id: string }[] }).data ?? []).map((m) => m.id);
    const picked = localLlm().model;
    if (!picked) return { ok: false, detail: models.length ? "Connected. Pick a model below." : "Connected, but the server has no model loaded.", models };
    return { ok: true, detail: `${picked} at ${base()}`, models };
  } catch {
    return { ok: false, detail: `Nothing answering at ${base()}. Start your local LLM's server, or set the address below.`, models: [] };
  }
}

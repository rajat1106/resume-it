import "server-only";
import { z } from "zod";
import { OLLAMA_CONTEXT, OLLAMA_EDITOR_MODEL, OLLAMA_MODEL, OLLAMA_URL } from "../config";
import { localLlm } from "../settings";
import { AgentError, type ProviderImpl } from "./types";

// Some models (or Ollama builds) reject the `format` option; remember and fall back to prompt-only JSON.
const noFormat = new Set<string>();

// A model picked in the app wins over the .env defaults.
const modelFor = (agent: string) => localLlm().ollamaModel || (agent === "quill" || agent === "harvey" || agent === "chat" ? OLLAMA_EDITOR_MODEL : OLLAMA_MODEL);

/** Local model via Ollama's /api/chat, streamed as NDJSON, with JSON-schema constrained output. */
export const completeOllama: ProviderImpl = async (req) => {
  const model = modelFor(req.agent);
  const schema = req.schema ? z.toJSONSchema(req.schema) : undefined;
  // Small models follow the schema better when they also see it in the prompt.
  const system = schema
    ? `${req.system}\n\nRespond with ONLY a single JSON object (no prose, no code fences) that matches this JSON Schema exactly:\n${JSON.stringify(schema)}`
    : req.system;

  const send = (withFormat: boolean) =>
    fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: req.signal,
      body: JSON.stringify({
        model,
        stream: true,
        think: false,
        messages: [{ role: "system", content: system }, ...req.messages],
        ...(schema && withFormat ? { format: schema } : {}),
        options: { temperature: 0.2, num_ctx: OLLAMA_CONTEXT },
      }),
    });

  let res: Response;
  try {
    res = await send(!noFormat.has(model));
    if (res.status === 501 && schema) {
      noFormat.add(model);
      res = await send(false);
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new AgentError(
      `Can't reach Ollama at ${OLLAMA_URL}. Start it with \`ollama serve\` (or open the Ollama app), then try again.`,
    );
  }
  if (!res.ok || !res.body) {
    const body = await res.text().catch(() => "");
    if (res.status === 404 || /not found/i.test(body))
      throw new AgentError(`Ollama model "${model}" isn't downloaded. Run \`ollama pull ${model}\`.`);
    throw new AgentError(`Ollama error ${res.status}: ${body.slice(0, 300)}`);
  }

  let text = "";
  let input = 0;
  let output = 0;
  let buf = "";
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const chunk = JSON.parse(line);
      if (chunk.error) throw new AgentError(`Ollama: ${chunk.error}`);
      const delta: string = chunk.message?.content ?? "";
      if (delta) {
        text += delta;
        req.onText?.(delta);
      }
      if (chunk.done) {
        input = chunk.prompt_eval_count ?? 0;
        output = chunk.eval_count ?? 0;
        if (chunk.done_reason === "length")
          throw new AgentError(`${req.label} hit the local model's length limit. Raise OLLAMA_CONTEXT in .env.local.`);
      }
    }
  }
  return {
    text,
    usage: { agent: req.label, model: `ollama:${model}`, input, output, cacheRead: 0, cacheWrite: 0, cost: 0 },
  };
};

export async function ollamaStatus(): Promise<{ ok: boolean; detail: string; models: string[] }> {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(1500) });
    const body = (await res.json()) as { models?: { name: string }[] };
    const models = (body.models ?? []).map((m) => m.name);
    const picked = localLlm().ollamaModel;
    if (picked) {
      const has = models.some((n) => n === picked || n === `${picked}:latest`);
      return has ? { ok: true, detail: picked, models } : { ok: false, detail: `Run: ollama pull ${picked}`, models };
    }
    if (!models.length) return { ok: false, detail: "No models yet. Run: ollama pull qwen3.5:9b", models };
    const missing = [...new Set([OLLAMA_MODEL, OLLAMA_EDITOR_MODEL])].filter(
      (m) => !models.some((n) => n === m || n === `${m}:latest`),
    );
    if (missing.length) return { ok: false, detail: `Run: ollama pull ${missing.join(" ")}`, models };
    return { ok: true, detail: OLLAMA_MODEL === OLLAMA_EDITOR_MODEL ? OLLAMA_MODEL : `${OLLAMA_MODEL} + ${OLLAMA_EDITOR_MODEL}`, models };
  } catch {
    return { ok: false, detail: "Ollama isn't running (start the Ollama app or `ollama serve`)", models: [] };
  }
}

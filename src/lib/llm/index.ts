import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { defaultProvider, type AgentId, type Provider } from "../config";
import { MODEL_IDS, PREF_AGENTS, type AgentPrefs, type PrefAgent } from "../modelPrefs";
import type { Usage } from "../schema";
import { completeAnthropic, describeAnthropicError } from "./anthropic";
import { completeClaudeCode } from "./claudeCode";
import { completeLocal } from "./local";
import { completeOllama } from "./ollama";
import { AgentError, type ProviderImpl, type Turn } from "./types";

export { AgentError };

const IMPLS: Record<Provider, ProviderImpl> = {
  anthropic: completeAnthropic,
  ollama: completeOllama,
  local: completeLocal,
  "claude-code": completeClaudeCode,
};

const promptCache = new Map<string, string>();
/** Loads /prompts/<name>.md. Re-read on every call in dev so you can tune prompts live. */
export function loadPrompt(name: string): string {
  const file = path.join(process.cwd(), "prompts", `${name}.md`);
  if (process.env.NODE_ENV === "production" && promptCache.has(file)) return promptCache.get(file)!;
  const text = fs.readFileSync(file, "utf8");
  promptCache.set(file, text);
  return text;
}

/** Local models sometimes wrap JSON in fences or add a preamble; pull out the object. */
function extractJson(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenced) return JSON.parse(fenced[1]);
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error("no JSON object found");
  }
}

type CallOpts<S extends z.ZodType> = {
  agent: AgentId;
  label: string;
  prompt: string;
  schema: S;
  content: string;
  provider?: Provider;
  prefs?: AgentPrefs;
  signal?: AbortSignal;
  onUsage?: (u: Usage) => void;
};

/** The user's model/effort choice for this agent, if any. */
export function choiceFor(agent: AgentId, prefs?: AgentPrefs): { model?: string; effort?: AgentPrefs[PrefAgent]["effort"] } {
  if (!prefs || !(PREF_AGENTS as readonly string[]).includes(agent)) return {};
  const c = prefs[agent as PrefAgent];
  return { model: MODEL_IDS[c.model], effort: c.effort };
}

/** One structured agent call on the chosen provider. Validates with Zod and retries once with the error. */
export async function callAgent<S extends z.ZodType>(opts: CallOpts<S>): Promise<z.infer<S>> {
  const impl = IMPLS[opts.provider ?? defaultProvider()];
  const system = loadPrompt(opts.prompt);
  const messages: Turn[] = [{ role: "user", content: opts.content }];

  for (let attempt = 0; attempt < 2; attempt++) {
    const { text, usage } = await impl({
      agent: opts.agent,
      label: attempt ? `${opts.label} (retry)` : opts.label,
      system,
      messages,
      schema: opts.schema,
      signal: opts.signal,
      ...choiceFor(opts.agent, opts.prefs),
    });
    opts.onUsage?.(usage);

    let problem: string;
    try {
      const parsed = opts.schema.safeParse(extractJson(text));
      if (parsed.success) return parsed.data;
      problem = parsed.error.issues
        .slice(0, 10)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("\n");
    } catch (e) {
      problem = `Invalid JSON: ${(e as Error).message}`;
    }

    if (attempt === 1) throw new AgentError(`${opts.label} returned invalid output:\n${problem}`);
    messages.push(
      { role: "assistant", content: text || "(empty)" },
      { role: "user", content: `Your output failed validation:\n${problem}\n\nReturn the complete corrected JSON only.` },
    );
  }
  throw new AgentError("unreachable");
}

export function describeError(e: unknown): string {
  if (e instanceof AgentError) return e.message;
  if (e instanceof Error && e.name === "AbortError") return "Stopped.";
  return describeAnthropicError(e) ?? (e instanceof Error ? e.message : String(e));
}

// Single place to configure providers, models, effort and pricing.

export type AgentId = "parser" | "scout" | "quill" | "sprout" | "squint" | "pip" | "harvey" | "gretchen" | "chat";
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * Where the crew's thinking happens:
 * - "ollama":      a local open model via Ollama. Free, private, weaker than Claude.
 * - "claude-code": the Claude Code CLI on this machine, using your Claude Pro/Max login.
 * - "anthropic":   the Claude API with ANTHROPIC_API_KEY (pay as you go).
 * - "local":       any other local model server that speaks the OpenAI API (LM Studio, llama.cpp, Jan, vLLM…).
 */
export const PROVIDERS = ["ollama", "local", "claude-code", "anthropic"] as const;
export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_LABELS: Record<Provider, string> = {
  ollama: "Local (Ollama)",
  local: "Other local LLM (LM Studio, llama.cpp, Jan…)",
  "claude-code": "Claude Code (your Pro plan)",
  anthropic: "Claude API (key)",
};

/** True only for a real-looking key (the README placeholder `sk-ant-...` doesn't count). */
export function hasApiKey() {
  const k = process.env.ANTHROPIC_API_KEY ?? "";
  return k.startsWith("sk-ant-") && !k.includes("...") && k.length > 30;
}

export function defaultProvider(): Provider {
  const p = process.env.LLM_PROVIDER as Provider | undefined;
  if (p && PROVIDERS.includes(p)) return p;
  return hasApiKey() ? "anthropic" : "ollama";
}

// ---- Claude API ----
export const DEFAULT_MODEL = process.env.CREW_MODEL ?? "claude-sonnet-5-5";
export const EDITOR_MODEL = process.env.CREW_EDITOR_MODEL ?? "claude-opus-5-5";

export const AGENTS: Record<AgentId, { model: string; effort: Effort; maxTokens: number }> = {
  parser: { model: DEFAULT_MODEL, effort: "low", maxTokens: 32000 },
  scout: { model: DEFAULT_MODEL, effort: "medium", maxTokens: 16000 },
  quill: { model: EDITOR_MODEL, effort: "high", maxTokens: 64000 },
  sprout: { model: DEFAULT_MODEL, effort: "medium", maxTokens: 16000 },
  squint: { model: DEFAULT_MODEL, effort: "high", maxTokens: 16000 },
  pip: { model: DEFAULT_MODEL, effort: "medium", maxTokens: 16000 },
  harvey: { model: EDITOR_MODEL, effort: "high", maxTokens: 16000 },
  gretchen: { model: DEFAULT_MODEL, effort: "low", maxTokens: 8000 },
  chat: { model: EDITOR_MODEL, effort: "medium", maxTokens: 64000 },
};

// Server-side refusal fallback (Claude API only). Set CREW_REFUSAL_FALLBACK=off to disable.
export const USE_REFUSAL_FALLBACK = process.env.CREW_REFUSAL_FALLBACK !== "off";

// ---- Claude Code CLI (uses your Claude subscription login) ----
export const CLAUDE_CODE_MODELS: Record<AgentId, string> = {
  parser: process.env.CLAUDE_CODE_MODEL ?? "claude-sonnet-5-5",
  scout: process.env.CLAUDE_CODE_MODEL ?? "claude-sonnet-5-5",
  quill: process.env.CLAUDE_CODE_EDITOR_MODEL ?? "claude-opus-5-5",
  sprout: process.env.CLAUDE_CODE_MODEL ?? "claude-sonnet-5-5",
  squint: process.env.CLAUDE_CODE_MODEL ?? "claude-sonnet-5-5",
  pip: process.env.CLAUDE_CODE_MODEL ?? "claude-sonnet-5-5",
  harvey: process.env.CLAUDE_CODE_EDITOR_MODEL ?? "claude-opus-5-5",
  gretchen: process.env.CLAUDE_CODE_MODEL ?? "claude-sonnet-5-5",
  chat: process.env.CLAUDE_CODE_EDITOR_MODEL ?? "claude-opus-5-5",
};

// ---- Ollama (local) ----
export const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://127.0.0.1:11434";
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "qwen3.5:9b";
export const OLLAMA_EDITOR_MODEL = process.env.OLLAMA_EDITOR_MODEL ?? OLLAMA_MODEL;
export const OLLAMA_CONTEXT = Number(process.env.OLLAMA_CONTEXT ?? 16384);

// USD per million tokens (Claude API only; local and Claude Code runs cost $0 here).
export const PRICING: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.2 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  "claude-fable-5-1": { input: 10, output: 50, cacheRead: 0.25 },
};

export function costOf(
  model: string,
  u: { input: number; output: number; cacheRead: number; cacheWrite: number },
) {
  const p = PRICING[model];
  if (!p) return 0;
  return (
    (u.input * p.input + u.cacheWrite * p.input * 1.25 + u.cacheRead * p.cacheRead + u.output * p.output) /
    1_000_000
  );
}

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AGENTS, USE_REFUSAL_FALLBACK, costOf } from "../config";
import { AgentError, type ProviderImpl } from "./types";

let client: Anthropic | null = null;
function getClient() {
  // Reads ANTHROPIC_API_KEY from the server environment (.env.local). Never sent to the browser.
  client ??= new Anthropic();
  return client;
}

/** Claude API provider: streamed request, structured output via output_config.format. */
export const completeAnthropic: ProviderImpl = async (req) => {
  const cfg = { ...AGENTS[req.agent], ...(req.model ? { model: req.model } : {}), ...(req.effort ? { effort: req.effort } : {}) };
  const stream = getClient().beta.messages.stream(
    {
      model: cfg.model,
      max_tokens: cfg.maxTokens,
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages: req.messages,
      output_config: {
        effort: cfg.effort,
        ...(req.schema ? { format: zodOutputFormat(req.schema) } : {}),
      },
      ...(USE_REFUSAL_FALLBACK ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    },
    { signal: req.signal },
  );
  if (req.onText) stream.on("text", (t) => req.onText!(t));
  const msg = await stream.finalMessage();

  if (msg.stop_reason === "refusal") {
    throw new AgentError(`${req.label} declined this request (${msg.stop_details?.category ?? "policy"}).`);
  }
  if (msg.stop_reason === "max_tokens") {
    throw new AgentError(`${req.label} ran out of output tokens. Raise maxTokens in src/lib/config.ts.`);
  }

  const text = msg.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const u = msg.usage;
  const usage = {
    input: u.input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
  };
  const model = msg.model ?? cfg.model;
  return { text, usage: { agent: req.label, model, ...usage, cost: costOf(model, usage) } };
};

export function describeAnthropicError(e: unknown): string | null {
  if (e instanceof Anthropic.APIUserAbortError) return "Stopped.";
  if (e instanceof Anthropic.AuthenticationError)
    return "Anthropic API key missing or invalid. Set ANTHROPIC_API_KEY in .env.local and restart `npm run dev`.";
  if (e instanceof Anthropic.RateLimitError) return "Rate limited by the Claude API. Wait a moment and try again.";
  if (e instanceof Anthropic.BadRequestError) return `Claude API rejected the request: ${e.message}`;
  if (e instanceof Anthropic.APIError) return `Claude API error ${e.status ?? ""}: ${e.message}`;
  if (e instanceof Error && /Could not resolve authentication method/i.test(e.message))
    return "No Anthropic API key. Set ANTHROPIC_API_KEY in .env.local, or pick another engine (Local or Claude Code).";
  return null;
}

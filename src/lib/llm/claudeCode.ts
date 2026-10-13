import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { AGENTS, CLAUDE_CODE_MODELS } from "../config";
import { AgentError, type ProviderImpl, type Turn } from "./types";

/** The dev server's PATH often lacks ~/.local/bin, so look in the usual install spots too. */
export function claudeBin(): string {
  if (process.env.CLAUDE_CODE_BIN) return process.env.CLAUDE_CODE_BIN;
  const candidates = [
    path.join(os.homedir(), ".local/bin/claude"),
    path.join(os.homedir(), ".claude/local/claude"),
    "/opt/homebrew/bin/claude",
    "/usr/local/bin/claude",
  ];
  return candidates.find((c) => fs.existsSync(c)) ?? "claude";
}

/** Env without API keys, so the CLI uses your Claude subscription login rather than billing a key. */
export function subscriptionEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  return env;
}

/** Flattens a short multi-turn exchange (used for validation retries) into one prompt. */
function flatten(messages: Turn[]): string {
  if (messages.length === 1) return messages[0].content;
  return messages
    .map((m) => (m.role === "user" ? m.content : `<your_previous_answer>\n${m.content}\n</your_previous_answer>`))
    .join("\n\n");
}

type CliResult = {
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
  usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  modelUsage?: Record<string, { outputTokens?: number }>;
};

/**
 * Runs the official Claude Code CLI headless (`claude -p`), which uses the Claude login on this
 * machine (Pro/Max). No tools, no project settings, no saved session: just a single model turn.
 */
export const completeClaudeCode: ProviderImpl = async (req) => {
  const model = req.model ?? CLAUDE_CODE_MODELS[req.agent];
  const effort = req.effort ?? AGENTS[req.agent].effort;
  const args = [
    "-p",
    "--output-format",
    "json",
    "--model",
    model,
    "--effort",
    effort,
    "--system-prompt",
    req.system,
    "--tools",
    "",
    "--no-session-persistence",
    "--strict-mcp-config",
    "--setting-sources",
    "",
  ];
  if (req.schema) {
    const schema = z.toJSONSchema(req.schema) as Record<string, unknown>;
    delete schema.$schema;
    args.push("--json-schema", JSON.stringify(schema));
  }

  const stdout = await new Promise<string>((resolve, reject) => {
    const child = spawn(claudeBin(), args, { cwd: os.tmpdir(), env: subscriptionEnv(), stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    const onAbort = () => child.kill("SIGTERM");
    req.signal?.addEventListener("abort", onAbort, { once: true });
    child.on("error", (e: NodeJS.ErrnoException) => {
      reject(
        e.code === "ENOENT"
          ? new AgentError("Claude Code CLI not found. Install it (https://claude.com/claude-code) or set CLAUDE_CODE_BIN.")
          : e,
      );
    });
    child.on("close", (code) => {
      req.signal?.removeEventListener("abort", onAbort);
      if (req.signal?.aborted) return reject(Object.assign(new Error("Stopped."), { name: "AbortError" }));
      if (!out.trim()) return reject(new AgentError(`Claude Code exited (${code}): ${err.slice(0, 400) || "no output"}`));
      resolve(out);
    });
    child.stdin.end(flatten(req.messages));
  });

  let parsed: CliResult;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new AgentError(`Claude Code returned something unexpected: ${stdout.slice(0, 300)}`);
  }
  if (parsed.is_error) {
    const msg = parsed.result ?? "unknown error";
    if (/not logged in|\/login/i.test(msg))
      throw new AgentError("Claude Code isn't logged in. Open Terminal, run `claude`, type /login and sign in with your Claude Pro account.");
    if (/limit/i.test(msg)) throw new AgentError(`Claude Code: ${msg} (your plan's usage limit; try again later or switch to Local).`);
    throw new AgentError(`Claude Code: ${msg}`);
  }

  const text = parsed.structured_output !== undefined ? JSON.stringify(parsed.structured_output) : (parsed.result ?? "");
  req.onText?.(text);
  const u = parsed.usage ?? {};
  return {
    text,
    usage: {
      agent: req.label,
      // Claude Code also runs a small model for housekeeping; report the one that did the work.
      model: `claude-code:${
        Object.entries(parsed.modelUsage ?? {}).sort((a, b) => (b[1].outputTokens ?? 0) - (a[1].outputTokens ?? 0))[0]?.[0] ?? model
      }`,
      input: u.input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
      cost: 0, // covered by your subscription
    },
  };
};

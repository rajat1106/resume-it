import "server-only";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import os from "node:os";
import { claudeBin, subscriptionEnv } from "./claudeCode";

// One in-flight `claude auth login` at a time, kept across requests (dev server module state).
const g = globalThis as unknown as { __claudeLogin?: { child: ChildProcessWithoutNullStreams; out: string } };

export async function authStatus(): Promise<{ installed: boolean; loggedIn: boolean; detail: string }> {
  return new Promise((resolve) => {
    const child = spawn(claudeBin(), ["auth", "status"], { cwd: os.tmpdir(), env: subscriptionEnv(), stdio: ["ignore", "pipe", "ignore"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.on("error", () => resolve({ installed: false, loggedIn: false, detail: "Claude Code CLI not installed" }));
    child.on("close", () => {
      try {
        const s = JSON.parse(out) as { loggedIn?: boolean; authMethod?: string; email?: string; subscriptionType?: string };
        resolve({
          installed: true,
          loggedIn: !!s.loggedIn,
          detail: s.loggedIn
            ? `Signed in${s.email ? ` as ${s.email}` : ""}${s.subscriptionType ? ` (${s.subscriptionType})` : ""}`
            : "Not signed in. Click Connect to sign in with your Claude Pro account.",
        });
      } catch {
        resolve({ installed: true, loggedIn: false, detail: "Couldn't read Claude Code login status" });
      }
    });
  });
}

/** Starts `claude auth login`, which opens the sign-in page in the default browser. Returns the sign-in URL. */
export async function startLogin(): Promise<{ url: string | null }> {
  g.__claudeLogin?.child.kill();
  const child = spawn(claudeBin(), ["auth", "login", "--claudeai"], {
    cwd: os.tmpdir(),
    env: subscriptionEnv(),
    stdio: ["pipe", "pipe", "pipe"],
  });
  const state = { child, out: "" };
  g.__claudeLogin = state;
  child.stdout.on("data", (d) => (state.out += d));
  child.stderr.on("data", (d) => (state.out += d));
  child.on("close", () => {
    if (g.__claudeLogin === state) g.__claudeLogin = undefined;
  });

  // Wait briefly for the URL to be printed.
  for (let i = 0; i < 40; i++) {
    const m = state.out.match(/https:\/\/\S+/);
    if (m) return { url: m[0] };
    await new Promise((r) => setTimeout(r, 100));
  }
  return { url: null };
}

/** If the sign-in page shows a code instead of finishing by itself, pass it to the waiting CLI. */
export async function submitCode(code: string): Promise<{ ok: boolean; message: string }> {
  const state = g.__claudeLogin;
  if (!state) return { ok: false, message: "No sign-in in progress. Click Connect again." };
  state.child.stdin.write(code.trim() + "\n");
  for (let i = 0; i < 100; i++) {
    if (state.child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const s = await authStatus();
  return s.loggedIn ? { ok: true, message: s.detail } : { ok: false, message: "That code didn't work. Try Connect again." };
}

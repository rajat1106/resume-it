import { PROVIDER_LABELS, PROVIDERS, defaultProvider, hasApiKey } from "@/lib/config";
import { authStatus } from "@/lib/llm/claudeLogin";
import { ollamaStatus } from "@/lib/llm/ollama";

/** Which engines are usable right now, for the Brief panel's picker. */
export async function GET() {
  const [ollama, claudeCode] = await Promise.all([ollamaStatus(), authStatus()]);
  const status = {
    ollama,
    "claude-code": { ok: claudeCode.loggedIn, detail: claudeCode.detail, needsLogin: claudeCode.installed && !claudeCode.loggedIn },
    anthropic: hasApiKey()
      ? { ok: true, detail: "API key set" }
      : { ok: false, detail: "No ANTHROPIC_API_KEY in .env.local" },
  };
  return Response.json({
    default: defaultProvider(),
    providers: PROVIDERS.map((id) => ({ id, label: PROVIDER_LABELS[id], ...status[id] })),
  });
}

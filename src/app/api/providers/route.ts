import { z } from "zod";
import { PROVIDER_LABELS, PROVIDERS, defaultProvider, hasApiKey } from "@/lib/config";
import { authStatus } from "@/lib/llm/claudeLogin";
import { localStatus } from "@/lib/llm/local";
import { ollamaStatus } from "@/lib/llm/ollama";
import { localLlm, saveLocalLlm } from "@/lib/settings";

/** Which engines are usable right now, for the Brief panel's picker. */
export async function GET() {
  const [ollama, local, claudeCode] = await Promise.all([ollamaStatus(), localStatus(), authStatus()]);
  const status = {
    ollama,
    local,
    "claude-code": { ok: claudeCode.loggedIn, detail: claudeCode.detail, needsLogin: claudeCode.installed && !claudeCode.loggedIn },
    anthropic: hasApiKey()
      ? { ok: true, detail: "API key set" }
      : { ok: false, detail: "No ANTHROPIC_API_KEY in .env.local" },
  };
  const s = localLlm();
  return Response.json({
    default: defaultProvider(),
    providers: PROVIDERS.map((id) => ({ id, label: PROVIDER_LABELS[id], ...status[id] })),
    // The key itself never goes back to the browser.
    local: { ollamaModel: s.ollamaModel ?? "", url: s.url ?? "", model: s.model ?? "", hasKey: !!s.apiKey },
  });
}

const Patch = z.object({
  ollamaModel: z.string().max(200).optional(),
  url: z.union([z.literal(""), z.string().url().max(500)]).optional(),
  model: z.string().max(300).optional(),
  apiKey: z.string().max(500).optional(),
});

/** POST { ollamaModel?, url?, model?, apiKey? } → saves the local engine settings. */
export async function POST(request: Request) {
  const parsed = Patch.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "That address doesn't look like a URL (e.g. http://127.0.0.1:1234/v1)." }, { status: 400 });
  saveLocalLlm(parsed.data);
  return Response.json({ ok: true });
}

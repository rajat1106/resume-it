import { z } from "zod";
import { PROVIDERS, defaultProvider } from "@/lib/config";
import { callAgent, describeError } from "@/lib/llm";
import { AgentPrefsSchema } from "@/lib/modelPrefs";

export const maxDuration = 300;

const Body = z.object({
  tex: z.string().min(1).max(500_000),
  request: z.string().min(1).max(4000),
  selection: z.string().max(20_000).default(""),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(12).default([]),
  provider: z.enum(PROVIDERS).optional(),
  prefs: AgentPrefsSchema.optional(),
});

const Out = z.object({
  reply: z.string(),
  edits: z.array(z.object({ find: z.string(), replace: z.string() })),
});

/** POST { tex, request, selection?, history? } → { reply, edits } (find/replace pairs to apply in order). */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { tex, selection, history, provider, prefs } = parsed.data;
  const convo = history.map((t) => `${t.role === "user" ? "Candidate" : "You"}: ${t.content}`).join("\n");
  const content = [
    `Current main.tex:\n<<<TEX\n${tex}\nTEX>>>`,
    selection ? `Selected in the editor:\n<<<SEL\n${selection}\nSEL>>>` : "",
    convo ? `Conversation so far:\n${convo}` : "",
    `Request: ${parsed.data.request}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  try {
    // Runs as Mike (the editor), so it follows the model/effort chosen for him.
    const out = await callAgent({ agent: "quill", label: "LaTeX assistant", prompt: "latex", schema: Out, content, provider: provider ?? defaultProvider(), prefs, signal: request.signal });
    return Response.json(out);
  } catch (e) {
    return Response.json({ error: describeError(e) }, { status: 500 });
  }
}

import { z } from "zod";
import { defaultProvider } from "@/lib/config";
import { describeError } from "@/lib/llm";
import { writeLetter } from "@/lib/pipeline";
import { AnswersSchema } from "@/lib/schema";

export const maxDuration = 300;

const Body = z.object({
  brief: AnswersSchema.shape.brief,
  report: AnswersSchema.shape.report,
  notes: z.string().max(4000).default(""),
  tone: z.enum(["warm", "direct", "formal"]).default("warm"),
  length: z.enum(["short", "standard", "detailed"]).default("standard"),
});

/** POST { brief, report, notes, tone, length } → { letter, usage } from Harvey. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { brief, report, ...opts } = parsed.data;
  brief.provider ??= defaultProvider();
  try {
    return Response.json(await writeLetter(brief, report, opts, request.signal));
  } catch (e) {
    return Response.json({ error: describeError(e) }, { status: 500 });
  }
}

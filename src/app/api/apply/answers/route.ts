import { z } from "zod";
import { defaultProvider } from "@/lib/config";
import { describeError } from "@/lib/llm";
import { screeningAnswers } from "@/lib/pipeline";
import { AnswersSchema } from "@/lib/schema";

export const maxDuration = 300;

/** POST { brief, report } → Gretchen's paste-ready answers for the application form. */
export async function POST(request: Request) {
  const parsed = z.object({ brief: AnswersSchema.shape.brief, report: AnswersSchema.shape.report }).safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { brief, report } = parsed.data;
  brief.provider ??= defaultProvider();
  try {
    return Response.json(await screeningAnswers(brief, report, request.signal));
  } catch (e) {
    return Response.json({ error: describeError(e) }, { status: 500 });
  }
}

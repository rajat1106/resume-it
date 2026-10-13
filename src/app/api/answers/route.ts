import { defaultProvider } from "@/lib/config";
import { runAnswers } from "@/lib/pipeline";
import { AnswersSchema } from "@/lib/schema";
import { crewStream } from "@/lib/sse";

export const maxDuration = 800;

/** POST { brief, report, answers } → SSE: Mike folds your answers in, Rachel re-scores. */
export async function POST(request: Request) {
  const parsed = AnswersSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { brief, report, answers } = parsed.data;
  if (!answers.some((a) => a.answer.trim())) return Response.json({ error: "Answer at least one question." }, { status: 400 });
  brief.provider ??= defaultProvider();
  return crewStream(request, (emit, signal) => runAnswers(brief, report, answers, emit, signal));
}

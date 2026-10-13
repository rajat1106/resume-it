import { defaultProvider } from "@/lib/config";
import { runCrew } from "@/lib/pipeline";
import { BriefSchema } from "@/lib/schema";
import { crewStream } from "@/lib/sse";

export const maxDuration = 800;

/** POST a brief → Server-Sent Events stream of CrewEvents. */
export async function POST(request: Request) {
  const parsed = BriefSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  }
  parsed.data.provider ??= defaultProvider();
  return crewStream(request, (emit, signal) => runCrew(parsed.data, emit, signal));
}

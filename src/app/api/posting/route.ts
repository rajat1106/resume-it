import { z } from "zod";
import { readPosting, trackPosting } from "@/lib/jobs";

/** POST { url } → the posting as brief fields (Gretchen reads a job link). Also adds it to the tracker. */
export async function POST(request: Request) {
  // track=false when the job is already on Benjamin's list (it's tracked there).
  const parsed = z.object({ url: z.string().url(), track: z.boolean().default(true) }).safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "That doesn't look like a link." }, { status: 400 });
  try {
    const posting = await readPosting(parsed.data.url);
    if (!posting.jd.trim()) throw new Error("Found the page but no job description. Paste it instead.");
    return Response.json({ posting, job: parsed.data.track ? trackPosting(posting) : null });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 422 });
  }
}

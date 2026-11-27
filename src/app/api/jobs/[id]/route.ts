import { z } from "zod";
import { JOB_STATUSES, updateJob } from "@/lib/jobs";

const Patch = z.object({ status: z.enum(JOB_STATUSES).optional(), notes: z.string().max(5000).optional() });

/** PATCH { status?, notes? } — dismiss a find, or track an application (applied / interview / offer / rejected). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  const parsed = Patch.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const job = updateJob(decodeURIComponent((await ctx.params).id), parsed.data);
  return job ? Response.json(job) : Response.json({ error: "Not found" }, { status: 404 });
}

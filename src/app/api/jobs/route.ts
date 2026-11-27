import { z } from "zod";
import { NL_STARTER_WATCHLIST, SearchProfile, getSetting, listJobs, markAllSeen, relevant, runSearch, setSetting } from "@/lib/jobs";

export const maxDuration = 120;

/** GET → { jobs, profile, lastSearch } */
export async function GET() {
  const profile = getSetting("jobs.profile", SearchProfile.parse({}));
  // Finds follow your current search settings; tracked applications always show.
  const jobs = listJobs().filter((j) => !["new", "seen"].includes(j.status) || relevant(j, profile));
  return Response.json({ jobs, profile, lastSearch: getSetting<string | null>("jobs.lastSearch", null), starter: NL_STARTER_WATCHLIST });
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("search"), profile: SearchProfile }),
  z.object({ action: z.literal("seen") }),
]);

/** POST { action: "search", profile } runs Benjamin; { action: "seen" } clears the NEW badges. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  if (parsed.data.action === "seen") {
    markAllSeen();
    return Response.json({ ok: true });
  }
  setSetting("jobs.profile", parsed.data.profile);
  return Response.json(await runSearch(parsed.data.profile));
}

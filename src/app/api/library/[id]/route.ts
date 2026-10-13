import { LibraryPatch, deleteCv, duplicateCv, getCv, updateCv } from "@/lib/library";

type Ctx = RouteContext<"/api/library/[id]">;

export async function GET(_req: Request, { params }: Ctx) {
  const entry = getCv((await params).id);
  return entry ? Response.json(entry) : Response.json({ error: "Not found" }, { status: 404 });
}

/** PATCH → update fields (tags, notes, master, report…). */
export async function PATCH(request: Request, { params }: Ctx) {
  const parsed = LibraryPatch.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const entry = updateCv((await params).id, parsed.data);
  return entry ? Response.json(entry) : Response.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return deleteCv((await params).id) ? Response.json({ ok: true }) : Response.json({ error: "Not found" }, { status: 404 });
}

/** POST → duplicate. */
export async function POST(_req: Request, { params }: Ctx) {
  const entry = duplicateCv((await params).id);
  return entry ? Response.json(entry) : Response.json({ error: "Not found" }, { status: 404 });
}

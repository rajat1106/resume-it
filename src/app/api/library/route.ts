import { LibraryInput, createCv, listCvs } from "@/lib/library";

/** GET ?q=search → summaries; POST → save a new CV to the library. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json({ items: listCvs(q) });
}

export async function POST(request: Request) {
  const parsed = LibraryInput.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues.map((i) => i.message).join("; ") }, { status: 400 });
  return Response.json(createCv(parsed.data));
}

import { z } from "zod";
import { compileLatex } from "@/lib/exporters/tectonic";

export const maxDuration = 300;

const Body = z.object({ tex: z.string().min(1).max(500_000) });

/** POST { tex } → the compiled PDF (Tectonic). */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Nothing to compile." }, { status: 400 });
  try {
    return new Response(new Uint8Array(await compileLatex(parsed.data.tex)), { headers: { "Content-Type": "application/pdf" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

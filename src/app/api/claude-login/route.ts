import { authStatus, startLogin, submitCode } from "@/lib/llm/claudeLogin";

export async function GET() {
  return Response.json(await authStatus());
}

/** { action: "start" } opens the Claude sign-in page; { action: "code", code } finishes it. */
export async function POST(request: Request) {
  const body = (await request.json()) as { action: "start" | "code"; code?: string };
  if (body.action === "start") return Response.json(await startLogin());
  if (body.action === "code" && body.code) return Response.json(await submitCode(body.code));
  return Response.json({ error: "Bad request" }, { status: 400 });
}

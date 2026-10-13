import "server-only";
import { describeError } from "./llm";
import type { CrewEvent, Report } from "./schema";

/** Runs a crew job and streams its CrewEvents as Server-Sent Events. Closing the request cancels it. */
export function crewStream(
  request: Request,
  job: (emit: (e: CrewEvent) => void, signal: AbortSignal) => Promise<Report>,
): Response {
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const emit = (e: CrewEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          closed = true;
        }
      };
      try {
        emit({ type: "complete", report: await job(emit, abort.signal) });
      } catch (e) {
        emit({ type: "error", message: describeError(e) });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {}
      }
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}

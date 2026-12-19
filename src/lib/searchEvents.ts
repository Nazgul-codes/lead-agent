import type { PlaceResult } from "./places";
import type { ResearchResult } from "./schema";

/** Events streamed (as newline-delimited JSON) by /api/search and /api/research. */
export type SearchEvent =
  | { type: "found"; places: PlaceResult[]; merged: number }
  | { type: "researching"; placeId: string }
  | { type: "step"; placeId: string; message: string }
  | { type: "no_website"; placeId: string }
  | { type: "done"; placeId: string; result: ResearchResult }
  | { type: "error"; placeId: string; error: string }
  | { type: "complete"; totalCostUsd: number };

/** Shared helper: a streaming NDJSON response whose writer is safe to call after the client leaves. */
export function ndjsonStream(run: (send: (event: SearchEvent) => void) => Promise<void>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: SearchEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          /* stream already closed because the user left */
        }
      };
      await run(send);
      try {
        controller.close();
      } catch {
        /* already closed */
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Client helper: read an NDJSON response and call onEvent for each line. */
export async function readNdjson(res: Response, onEvent: (event: SearchEvent) => void): Promise<void> {
  if (!res.body) throw new Error("Empty response");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line));
  }
}

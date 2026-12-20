import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { MAX_MESSAGE_LENGTH } from "@/lib/study/config";
import { storeFromRequest } from "@/lib/study/store.server";
import { runTurn, type TurnEvent } from "@/lib/study/turn.server";

const bodySchema = z.object({
  sessionId: z.string().uuid(),
  content: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH).optional(),
});

// Streams one teaching turn back to the teaching screen, one JSON event per line.
export const Route = createFileRoute("/api/teach")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const store = await storeFromRequest(request);
        if (!store) return new Response("Please sign in again.", { status: 401 });

        const body = bodySchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return new Response("That message could not be sent.", { status: 400 });
        const input = body.data.content
          ? { sessionId: body.data.sessionId, content: body.data.content }
          : { sessionId: body.data.sessionId };

        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const emit = (event: TurnEvent) => {
              try {
                controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
              } catch {
                // The browser went away; the turn still finishes and is saved.
              }
            };
            try {
              await runTurn(store, input, emit);
            } catch {
              // No transcript text is logged.
              emit({
                type: "error",
                message: "Something went wrong. Your message is saved. Please try again.",
                canRetry: true,
              });
            }
            try {
              controller.close();
            } catch {
              // already closed
            }
          },
        });
        return new Response(stream, {
          headers: {
            "content-type": "application/x-ndjson; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});

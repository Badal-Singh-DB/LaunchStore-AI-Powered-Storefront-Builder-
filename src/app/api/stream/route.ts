import { NextRequest } from "next/server";
import { bus } from "@/lib/events";

export const dynamic = "force-dynamic";

// Global SSE stream for the admin dashboard
export async function GET(_req: NextRequest) {
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (data: string) => {
        try {
          controller.enqueue(encoder.encode(`data: ${data}\n\n`));
        } catch {
          // closed
        }
      };
      send(JSON.stringify({ type: "connected", ts: Date.now() }));

      const unsubscribe = bus.subscribeAll((event) => {
        send(JSON.stringify(event));
      });

      const ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          clearInterval(ping);
        }
      }, 25000);

      process.on("SIGTERM", () => {
        clearInterval(ping);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

import { NextRequest } from "next/server";
import { bus } from "@/lib/events";

export const dynamic = "force-dynamic";

// Server-Sent Events stream for a single store
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ storeId: string }> }
) {
  const { storeId } = await params;

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (data: string) => {
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };

      // initial hello
      send(JSON.stringify({ type: "connected", storeId, ts: Date.now() }));

      // subscribe to bus
      const unsubscribe = bus.subscribe(storeId, (event) => {
        send(JSON.stringify(event));
      });

      // keep-alive ping every 25s
      const ping = setInterval(() => {
        controller.enqueue(encoder.encode(`: ping\n\n`));
      }, 25000);

      // cleanup on close
      const onClose = () => {
        clearInterval(ping);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      // listen for cancellation via the underlying signal
      // Note: in Next.js runtime we cannot directly attach to controller
      // so we rely on process exit / hot reload
      process.on("SIGTERM", onClose);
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

"use client";

import { useEffect, useRef, useState } from "react";

export interface StreamEvent {
  type: string;
  storeId?: string;
  payload?: Record<string, unknown>;
  ts: number;
}

export function useEventStream(
  url: string | null,
  onEvent?: (e: StreamEvent) => void
) {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!url) return;
    const es = new EventSource(url);
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data) as StreamEvent;
        onEventRef.current?.(data);
      } catch {
        // ignore non-JSON keep-alives
      }
    };
    return () => {
      es.close();
    };
  }, [url]);

  return { connected };
}

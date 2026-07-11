// ============================================================
// In-process event bus for real-time updates
// (Mirrors a Go channel + WebSocket hub pattern)
// Clients subscribe via /api/stream/[storeId]
// ============================================================

type Listener = (event: BusEvent) => void;

export interface BusEvent {
  type:
    | "order.created"
    | "order.updated"
    | "order.paid"
    | "product.created"
    | "product.updated"
    | "inventory.low"
    | "store.updated"
    | "ai.job"
    | "metric.tick";
  storeId: string;
  payload: Record<string, unknown>;
  ts: number;
}

class EventBus {
  private listeners = new Map<string, Set<Listener>>();

  subscribe(storeId: string, listener: Listener): () => void {
    if (!this.listeners.has(storeId)) {
      this.listeners.set(storeId, new Set());
    }
    this.listeners.get(storeId)!.add(listener);
    return () => {
      this.listeners.get(storeId)?.delete(listener);
    };
  }

  publish(event: BusEvent): void {
    const set = this.listeners.get(event.storeId);
    if (!set) return;
    for (const l of set) {
      try {
        l(event);
      } catch (err) {
        console.error("listener error", err);
      }
    }
  }

  // Wildcard subscribers (e.g. global dashboard)
  subscribeAll(listener: Listener): () => void {
    const key = "__ALL__";
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }
    this.listeners.get(key)!.add(listener);
    return () => {
      this.listeners.get(key)?.delete(listener);
    };
  }

  publishAll(event: BusEvent): void {
    const set = this.listeners.get("__ALL__");
    if (!set) return;
    for (const l of set) {
      try {
        l(event);
      } catch (err) {
        console.error("listener error", err);
      }
    }
  }
}

const globalForBus = globalThis as unknown as { __launchStoreBus?: EventBus };
export const bus: EventBus =
  globalForBus.__launchStoreBus ?? (globalForBus.__launchStoreBus = new EventBus());

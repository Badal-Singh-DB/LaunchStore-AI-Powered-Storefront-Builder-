"use client";

import { useEffect, useState } from "react";
import { TopNav } from "@/components/TopNav";
import { formatPrice, timeAgo } from "@/lib/utils";
import { useEventStream } from "@/lib/useStream";
import { ShoppingBag, Search, Filter } from "lucide-react";
import { toast } from "sonner";

interface Order {
  id: string;
  orderNumber: string;
  customerEmail: string;
  customerName: string | null;
  totalCents: number;
  status: string;
  paymentMethod: string;
  createdAt: string;
  storeId: string;
}

interface Store {
  id: string;
  name: string;
  slug: string;
}

const STATUSES = ["all", "pending", "paid", "processing", "shipped", "delivered", "cancelled"] as const;

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [storeFilter, setStoreFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<typeof STATUSES[number]>("all");
  const [q, setQ] = useState("");

  useEventStream("/api/stream", () => refresh());

  async function refresh() {
    const storesRes = await fetch("/api/stores").then((r) => r.json());
    setStores(storesRes.stores || []);
    const allOrders: Order[] = [];
    for (const s of storesRes.stores || []) {
      const o = await fetch(`/api/orders?storeId=${s.id}`).then((r) => r.json());
      for (const order of o.orders || []) {
        allOrders.push({ ...order, storeId: s.id });
      }
    }
    allOrders.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    setOrders(allOrders);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 10000);
    return () => clearInterval(id);
  }, []);

  const storeName = (id: string) => stores.find((s) => s.id === id)?.name || "—";
  const storeSlug = (id: string) => stores.find((s) => s.id === id)?.slug;

  const filtered = orders.filter((o) => {
    if (storeFilter !== "all" && o.storeId !== storeFilter) return false;
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (
      q &&
      !o.orderNumber.toLowerCase().includes(q.toLowerCase()) &&
      !o.customerEmail.toLowerCase().includes(q.toLowerCase())
    )
      return false;
    return true;
  });

  const totalRevenue = filtered.reduce((acc, o) => acc + o.totalCents, 0);

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto max-w-7xl px-6 pt-8 pb-24">
        <div className="mb-8">
          <p className="text-xs uppercase tracking-wider text-ink-400 mb-1">
            Operations
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">All orders</h1>
          <p className="text-sm text-ink-400 mt-1">
            {filtered.length} order{filtered.length === 1 ? "" : "s"} ·{" "}
            {formatPrice(totalRevenue)} revenue
          </p>
        </div>

        <div className="glass rounded-xl p-4 mb-4 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search order #, email…"
              className="input w-full pl-9 pr-3 py-2 rounded-md text-sm"
            />
          </div>
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="input rounded-md px-3 py-2 text-sm"
          >
            <option value="all" className="bg-ink-900">
              All stores
            </option>
            {stores.map((s) => (
              <option key={s.id} value={s.id} className="bg-ink-900">
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="input rounded-md px-3 py-2 text-sm capitalize"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s} className="bg-ink-900 capitalize">
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="glass rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-ink-500 text-sm">Loading…</div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center">
              <ShoppingBag className="h-7 w-7 text-ink-500 mx-auto mb-2" />
              <p className="text-sm text-white">No orders match your filters</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-ink-400 border-b border-white/5">
                  <th className="text-left p-3 font-medium">Order</th>
                  <th className="text-left p-3 font-medium">Store</th>
                  <th className="text-left p-3 font-medium">Customer</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Payment</th>
                  <th className="text-right p-3 font-medium">Total</th>
                  <th className="text-right p-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => (
                  <tr
                    key={o.id}
                    className="border-b border-white/5 hover:bg-white/[0.02]"
                  >
                    <td className="p-3 font-mono text-xs text-brand-300">
                      {o.orderNumber}
                    </td>
                    <td className="p-3 text-white">{storeName(o.storeId)}</td>
                    <td className="p-3">
                      <p className="text-white text-xs">
                        {o.customerName || "—"}
                      </p>
                      <p className="text-ink-500 text-[10px]">
                        {o.customerEmail}
                      </p>
                    </td>
                    <td className="p-3">
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="p-3 text-xs text-ink-400 capitalize">
                      {o.paymentMethod.replace("_", " ")}
                    </td>
                    <td className="p-3 text-right font-mono text-white">
                      {formatPrice(o.totalCents)}
                    </td>
                    <td className="p-3 text-right text-xs text-ink-500">
                      {timeAgo(o.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    paid: "bg-emerald-500/15 text-emerald-300",
    processing: "bg-blue-500/15 text-blue-300",
    shipped: "bg-purple-500/15 text-purple-300",
    delivered: "bg-emerald-500/15 text-emerald-300",
    pending: "bg-amber-500/15 text-amber-300",
    cancelled: "bg-rose-500/15 text-rose-300",
    refunded: "bg-rose-500/15 text-rose-300",
  };
  return (
    <span
      className={`text-[10px] px-2 py-0.5 rounded-md font-medium uppercase tracking-wider ${
        colors[status] || "bg-white/5 text-ink-300"
      }`}
    >
      {status}
    </span>
  );
}

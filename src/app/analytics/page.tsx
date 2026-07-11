"use client";

import { useEffect, useState } from "react";
import { TopNav } from "@/components/TopNav";
import { MetricCard } from "@/components/MetricCard";
import { RevenueChart } from "@/components/RevenueChart";
import { formatPrice } from "@/lib/utils";
import { useEventStream } from "@/lib/useStream";
import { DollarSign, ShoppingBag, Store, Package, TrendingUp, BarChart3 } from "lucide-react";

interface StoreAgg {
  id: string;
  name: string;
  slug: string;
  productCount: number;
  orderCount: number;
  revenueCents: number;
  primaryColor: string;
}

export default function AnalyticsPage() {
  const [global, setGlobal] = useState<any>(null);
  const [perStore, setPerStore] = useState<StoreAgg[]>([]);
  const [series, setSeries] = useState<Array<{ day: string; revenue: number; orders: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<"7" | "30">("7");

  useEventStream("/api/stream", () => refresh());

  async function refresh() {
    const g = await fetch("/api/analytics").then((r) => r.json());
    setGlobal(g);
    const s = await fetch("/api/stores").then((r) => r.json());
    setPerStore(s.stores || []);

    // aggregate series across all stores
    const all: Record<string, { day: string; revenue: number; orders: number }> = {};
    for (const store of s.stores || []) {
      const a = await fetch(`/api/analytics?storeId=${store.id}`).then((r) => r.json());
      for (const pt of a.series || []) {
        if (!all[pt.day]) all[pt.day] = { ...pt };
        else {
          all[pt.day].revenue += pt.revenue;
          all[pt.day].orders += pt.orders;
        }
      }
    }
    setSeries(Object.values(all).sort((a, b) => a.day.localeCompare(b.day)));
    setLoading(false);
  }

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 15000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto max-w-7xl px-6 pt-8 pb-24">
        <div className="mb-8">
          <p className="text-xs uppercase tracking-wider text-ink-400 mb-1">
            Insights
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-sm text-ink-400 mt-1">
            Real-time revenue, orders, and inventory across all stores
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          <MetricCard
            label="Total revenue"
            format="currency"
            currencyCents={global?.totalRevenueCents || 0}
            icon={<DollarSign className="h-4 w-4" />}
            accent="success"
          />
          <MetricCard
            label="Orders"
            value={global?.totalOrders || 0}
            icon={<ShoppingBag className="h-4 w-4" />}
            accent="brand"
          />
          <MetricCard
            label="Active stores"
            value={global?.totalStores || 0}
            icon={<Store className="h-4 w-4" />}
            accent="accent"
          />
          <MetricCard
            label="Products"
            value={global?.totalProducts || 0}
            icon={<Package className="h-4 w-4" />}
            accent="warning"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
          <div className="lg:col-span-2 glass rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-white">
                Revenue across all stores
              </h2>
              <div className="flex items-center gap-1 bg-white/5 rounded-md p-0.5 text-xs">
                <button
                  onClick={() => setRange("7")}
                  className={`px-2.5 py-1 rounded ${
                    range === "7" ? "bg-white/10 text-white" : "text-ink-400"
                  }`}
                >
                  7d
                </button>
                <button
                  onClick={() => setRange("30")}
                  className={`px-2.5 py-1 rounded ${
                    range === "30" ? "bg-white/10 text-white" : "text-ink-400"
                  }`}
                >
                  30d
                </button>
              </div>
            </div>
            <RevenueChart data={series} />
          </div>

          <div className="glass rounded-xl p-5">
            <h2 className="text-sm font-medium text-white mb-4">Top stores</h2>
            <div className="space-y-2">
              {perStore.slice(0, 6).map((s, i) => (
                <div
                  key={s.id}
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-white/5"
                >
                  <div className="text-xs text-ink-500 font-mono w-4">
                    {i + 1}
                  </div>
                  <div
                    className="h-7 w-7 rounded-md flex items-center justify-center text-white text-xs font-bold"
                    style={{ background: s.primaryColor }}
                  >
                    {s.name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-white truncate">
                      {s.name}
                    </p>
                    <p className="text-[10px] text-ink-500">
                      {s.orderCount} orders
                    </p>
                  </div>
                  <p className="text-xs font-mono text-emerald-300">
                    {formatPrice(s.revenueCents)}
                  </p>
                </div>
              ))}
              {perStore.length === 0 && (
                <p className="text-xs text-ink-500">No stores yet</p>
              )}
            </div>
          </div>
        </div>

        <div className="glass rounded-xl p-5">
          <h2 className="text-sm font-medium text-white mb-4">Per-store breakdown</h2>
          {perStore.length === 0 ? (
            <p className="text-xs text-ink-500 py-8 text-center">
              No data yet. Generate or seed a store to see analytics.
            </p>
          ) : (
            <div className="space-y-2">
              {perStore.map((s) => {
                const maxRev = Math.max(...perStore.map((p) => p.revenueCents), 1);
                const pct = (s.revenueCents / maxRev) * 100;
                return (
                  <div
                    key={s.id}
                    className="p-3 rounded-lg hover:bg-white/[0.03] flex items-center gap-4"
                  >
                    <div
                      className="h-9 w-9 rounded-md flex items-center justify-center text-white font-bold flex-shrink-0"
                      style={{ background: s.primaryColor }}
                    >
                      {s.name[0]}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1.5">
                        <p className="text-sm font-medium text-white truncate">
                          {s.name}
                        </p>
                        <p className="text-sm font-mono text-emerald-300">
                          {formatPrice(s.revenueCents)}
                        </p>
                      </div>
                      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-1000"
                          style={{
                            width: `${pct}%`,
                            background: `linear-gradient(90deg, ${s.primaryColor}, #fb923c)`,
                          }}
                        />
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 text-[10px] text-ink-500 font-mono">
                        <span>{s.productCount} products</span>
                        <span>·</span>
                        <span>{s.orderCount} orders</span>
                        <span>·</span>
                        <span>
                          AOV{" "}
                          {formatPrice(
                            s.orderCount ? Math.round(s.revenueCents / s.orderCount) : 0
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

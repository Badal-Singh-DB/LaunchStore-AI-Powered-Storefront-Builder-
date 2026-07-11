"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TopNav } from "@/components/TopNav";
import { MetricCard } from "@/components/MetricCard";
import { RevenueChart } from "@/components/RevenueChart";
import { useEventStream, type StreamEvent } from "@/lib/useStream";
import {
  Store,
  Package,
  ShoppingBag,
  DollarSign,
  Sparkles,
  TrendingUp,
  Activity,
  ArrowRight,
  Image as ImageIcon,
  Wand2,
  Loader2,
} from "lucide-react";
import { formatPrice, timeAgo } from "@/lib/utils";
import { toast } from "sonner";

interface StoreRow {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  primaryColor: string;
  accentColor: string;
  productCount: number;
  orderCount: number;
  revenueCents: number;
  createdAt: string;
}

interface OrderRow {
  id: string;
  orderNumber: string;
  storeName?: string;
  customerEmail: string;
  totalCents: number;
  status: string;
  createdAt: string;
}

interface AIJobRow {
  id: string;
  type: string;
  status: string;
  prompt: string | null;
  durationMs: number | null;
  createdAt: string;
}

export default function Home() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [aiJobs, setAiJobs] = useState<AIJobRow[]>([]);
  const [analytics, setAnalytics] = useState<{
    totalRevenueCents: number;
    totalOrders: number;
    totalStores: number;
    totalProducts: number;
  } | null>(null);
  const [series, setSeries] = useState<Array<{ day: string; revenue: number; orders: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const { connected } = useEventStream("/api/stream", (e: StreamEvent) => {
    if (e.type === "order.created" || e.type === "order.paid") {
      toast.success(`New order: ${(e.payload?.orderNumber as string) || "placed"}`, {
        description: `${(e.payload?.customerEmail as string) || "Customer"} · ${formatPrice((e.payload?.totalCents as number) || 0)}`,
      });
      refresh();
    } else if (e.type === "ai.job") {
      refresh();
    } else if (e.type === "product.created" || e.type === "store.updated") {
      refresh();
    } else if (e.type === "inventory.low") {
      toast.warning("Low inventory", {
        description: `${e.payload?.title} is running low`,
      });
    }
  });

  async function refresh() {
    try {
      const [storesRes, ordersRes, aiRes, analyticsRes] = await Promise.all([
        fetch("/api/stores").then((r) => r.json()),
        fetch("/api/orders?storeId=" + (stores[0]?.id || "")).then((r) => r.json()),
        fetch("/api/ai/jobs").then((r) => r.json()),
        fetch("/api/analytics").then((r) => r.json()),
      ]);
      setStores(storesRes.stores || []);
      setOrders(ordersRes.orders || []);
      setAiJobs(aiRes.jobs || []);
      setAnalytics(analyticsRes);

      // pick first store for series
      if (storesRes.stores?.[0]?.id) {
        const seriesRes = await fetch(
          `/api/analytics?storeId=${storesRes.stores[0].id}`
        ).then((r) => r.json());
        setSeries(seriesRes.series || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 15000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function seedDemo() {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        toast.success("Demo data seeded", {
          description: `${data.storesCreated} stores, 42 orders`,
        });
        await refresh();
      } else {
        toast.error("Seed failed", { description: data.error });
      }
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSeeding(false);
    }
  }

  const recentOrders = orders.slice(0, 6);

  return (
    <div className="min-h-screen">
      <TopNav />

      <main className="mx-auto max-w-7xl px-6 pb-24">
        {/* HERO */}
        <section className="relative pt-12 pb-10">
          <div className="absolute inset-0 grid-pattern opacity-30 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
          <div className="relative">
            <div className="flex items-center gap-2 mb-4">
              <div className="flex items-center gap-1.5 rounded-full glass px-3 py-1 text-xs text-ink-300">
                <Sparkles className="h-3 w-3 text-accent-400" />
                Powered by NVIDIA Qwen 3.5
                <span
                  className={`ml-2 h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-ink-500"}`}
                />
              </div>
            </div>
            <h1 className="text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05]">
              Launch a storefront
              <br />
              <span className="gradient-text">in under 60 seconds.</span>
            </h1>
            <p className="mt-5 text-lg text-ink-300 max-w-2xl">
              Describe your brand in one sentence. Our AI generates the name, color
              palette, product catalog, and checkout — and you keep 100% of the
              brand.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/builder"
                className="btn-primary inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-medium"
              >
                <Wand2 className="h-4 w-4" />
                Generate a store with AI
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                onClick={seedDemo}
                disabled={seeding}
                className="btn-ghost inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm"
              >
                {seeding ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Activity className="h-4 w-4" />
                )}
                {seeding ? "Seeding…" : "Load demo data"}
              </button>
              <Link
                href="/stores"
                className="text-sm text-ink-300 hover:text-white inline-flex items-center gap-1.5 px-3 py-3"
              >
                Browse stores <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* METRICS */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
          <MetricCard
            label="Total revenue"
            format="currency"
            currencyCents={analytics?.totalRevenueCents || 0}
            icon={<DollarSign className="h-4 w-4" />}
            accent="success"
          />
          <MetricCard
            label="Orders"
            value={analytics?.totalOrders || 0}
            icon={<ShoppingBag className="h-4 w-4" />}
            accent="brand"
          />
          <MetricCard
            label="Stores"
            value={analytics?.totalStores || 0}
            icon={<Store className="h-4 w-4" />}
            accent="accent"
          />
          <MetricCard
            label="Products"
            value={analytics?.totalProducts || 0}
            icon={<Package className="h-4 w-4" />}
            accent="warning"
          />
        </section>

        {/* CHART + FEED */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
          <div className="lg:col-span-2 glass rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-medium text-white">Revenue (7d)</h2>
                <p className="text-xs text-ink-400">
                  {series[0]?.day} → {series[series.length - 1]?.day}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-ink-400">
                <span className="h-2 w-2 rounded-full bg-brand-500" /> revenue
              </div>
            </div>
            <RevenueChart data={series} />
          </div>

          <div className="glass rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-white">Live activity</h2>
              <span className="flex items-center gap-1.5 text-xs text-ink-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                streaming
              </span>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {recentOrders.length === 0 && (
                <p className="text-xs text-ink-500">
                  No orders yet. Generate a store to see live events.
                </p>
              )}
              {recentOrders.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center gap-3 p-2.5 rounded-md hover:bg-white/5 transition"
                >
                  <div className="h-7 w-7 rounded-md bg-gradient-to-br from-brand-500/20 to-accent-500/20 flex items-center justify-center text-[10px] font-mono text-brand-300">
                    {o.orderNumber.slice(-3)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-white truncate">
                      {o.customerEmail}
                    </p>
                    <p className="text-[10px] text-ink-500">
                      {timeAgo(o.createdAt)} · {o.status}
                    </p>
                  </div>
                  <p className="text-xs font-mono text-emerald-300">
                    {formatPrice(o.totalCents)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* STORES + AI JOBS */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 glass rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-white">Your stores</h2>
              <Link
                href="/stores"
                className="text-xs text-ink-400 hover:text-white flex items-center gap-1"
              >
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 rounded-lg shimmer bg-white/5"
                  />
                ))}
              </div>
            ) : stores.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/10 p-8 text-center">
                <Store className="h-6 w-6 text-ink-500 mx-auto mb-2" />
                <p className="text-sm text-ink-300">No stores yet</p>
                <p className="text-xs text-ink-500 mt-1">
                  Click <span className="text-white">Load demo data</span> or generate
                  your first AI store.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {stores.slice(0, 4).map((s) => (
                  <Link
                    key={s.id}
                    href={`/dashboard/${s.slug}`}
                    className="group relative overflow-hidden rounded-lg border border-white/5 p-4 hover:border-white/10 transition"
                    style={{
                      background: `linear-gradient(135deg, ${s.primaryColor}25, transparent 60%), linear-gradient(315deg, ${s.accentColor}15, transparent 60%)`,
                    }}
                  >
                    <div className="flex items-start justify-between">
                      <div className="min-w-0 flex-1">
                        <div
                          className="h-8 w-8 rounded-md mb-3 flex items-center justify-center text-white text-xs font-bold"
                          style={{ background: s.primaryColor }}
                        >
                          {s.name[0]}
                        </div>
                        <h3 className="font-medium text-white truncate">{s.name}</h3>
                        <p className="text-xs text-ink-400 truncate mt-0.5">
                          {s.tagline}
                        </p>
                      </div>
                      <div
                        className="h-2 w-2 rounded-full"
                        style={{ background: s.accentColor }}
                      />
                    </div>
                    <div className="mt-3 flex items-center gap-3 text-[10px] text-ink-400 font-mono">
                      <span>{s.productCount} products</span>
                      <span>·</span>
                      <span>{s.orderCount} orders</span>
                      <span className="ml-auto text-emerald-300">
                        {formatPrice(s.revenueCents)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="glass rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-white flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-accent-400" />
                Recent AI jobs
              </h2>
              <Link
                href="/ai"
                className="text-xs text-ink-400 hover:text-white flex items-center gap-1"
              >
                AI Studio <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {aiJobs.length === 0 && (
                <p className="text-xs text-ink-500">
                  No AI jobs yet. Generate a store to see them appear here in real
                  time.
                </p>
              )}
              {aiJobs.slice(0, 8).map((j) => (
                <div
                  key={j.id}
                  className="flex items-center gap-2 p-2 rounded-md hover:bg-white/5"
                >
                  <div
                    className={`h-1.5 w-1.5 rounded-full ${
                      j.status === "completed"
                        ? "bg-emerald-400"
                        : j.status === "failed"
                          ? "bg-rose-400"
                          : j.status === "running"
                            ? "bg-amber-400 animate-pulse"
                            : "bg-ink-500"
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-white truncate">
                      {j.type.replace(/_/g, " ")}
                    </p>
                    <p className="text-[10px] text-ink-500 truncate">
                      {j.prompt?.slice(0, 40)}…
                    </p>
                  </div>
                  {j.durationMs && (
                    <span className="text-[10px] text-ink-500 font-mono">
                      {j.durationMs}ms
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FEATURE GRID */}
        <section className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-4">
          <FeatureCard
            title="AI storefront generator"
            desc="One sentence → full branded storefront. Name, palette, products, copy — generated in seconds."
            icon={<Wand2 className="h-4 w-4" />}
            accent="brand"
          />
          <FeatureCard
            title="Real-time order dashboard"
            desc="Live revenue, inventory alerts, and order feed streamed over Server-Sent Events."
            icon={<TrendingUp className="h-4 w-4" />}
            accent="success"
          />
          <FeatureCard
            title="AI product enhancer"
            desc="Upload a photo. Our vision model writes editorial captions, tags, and shot plans."
            icon={<ImageIcon className="h-4 w-4" />}
            accent="accent"
          />
        </section>
      </main>
    </div>
  );
}

function FeatureCard({
  title,
  desc,
  icon,
  accent,
}: {
  title: string;
  desc: string;
  icon: React.ReactNode;
  accent: "brand" | "accent" | "success";
}) {
  const colors = {
    brand: "from-brand-500/30 text-brand-300",
    accent: "from-accent-500/30 text-accent-400",
    success: "from-emerald-500/30 text-emerald-300",
  };
  return (
    <div className="glass rounded-xl p-5 hover:bg-white/[0.04] transition group">
      <div
        className={`h-9 w-9 rounded-lg bg-gradient-to-br ${colors[accent]} to-transparent flex items-center justify-center`}
      >
        {icon}
      </div>
      <h3 className="mt-4 font-medium text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-ink-400">{desc}</p>
    </div>
  );
}

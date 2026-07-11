"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TopNav } from "@/components/TopNav";
import { formatPrice, timeAgo } from "@/lib/utils";
import { Store, ArrowRight, ExternalLink, Search, Plus } from "lucide-react";

interface StoreRow {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  primaryColor: string;
  accentColor: string;
  productCount: number;
  orderCount: number;
  revenueCents: number;
  isPublished: boolean;
  createdAt: string;
}

export default function StoresPage() {
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    fetch("/api/stores")
      .then((r) => r.json())
      .then((d) => {
        setStores(d.stores || []);
        setLoading(false);
      });
  }, []);

  const filtered = stores.filter(
    (s) =>
      !q ||
      s.name.toLowerCase().includes(q.toLowerCase()) ||
      s.tagline?.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto max-w-7xl px-6 pt-10 pb-24">
        <div className="flex items-end justify-between mb-8 flex-wrap gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-ink-400 mb-1">
              Catalog
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">All stores</h1>
            <p className="text-sm text-ink-400 mt-1">
              {stores.length} storefront{stores.length === 1 ? "" : "s"} ·{" "}
              {formatPrice(
                stores.reduce((acc, s) => acc + s.revenueCents, 0)
              )}{" "}
              total revenue
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-500" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search stores…"
                className="input pl-9 pr-3 py-2 rounded-md text-sm w-56"
              />
            </div>
            <Link
              href="/builder"
              className="btn-primary px-4 py-2 rounded-md text-sm font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" /> New
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-48 rounded-xl shimmer bg-white/5" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-12 text-center">
            <Store className="h-7 w-7 text-ink-500 mx-auto mb-3" />
            <p className="text-sm text-white">No stores found</p>
            <p className="text-xs text-ink-500 mt-1">
              Try a different search or generate a new store
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((s) => (
              <StoreCard key={s.id} store={s} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function StoreCard({ store }: { store: StoreRow }) {
  return (
    <div
      className="group relative overflow-hidden rounded-xl border border-white/5 hover:border-white/15 transition-all"
      style={{
        background: `radial-gradient(120% 80% at 0% 0%, ${store.primaryColor}30, transparent 50%), linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01))`,
      }}
    >
      <div
        className="h-24 relative overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${store.primaryColor}, ${store.accentColor})`,
        }}
      >
        <div className="absolute inset-0 grid-pattern opacity-30" />
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
              store.isPublished
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-white/10 text-ink-300"
            }`}
          >
            {store.isPublished ? "Live" : "Draft"}
          </span>
        </div>
      </div>

      <div className="p-5">
        <div className="flex items-start gap-3">
          <div
            className="h-10 w-10 -mt-8 rounded-lg border-2 border-ink-950 flex items-center justify-center text-white font-bold"
            style={{ background: store.primaryColor }}
          >
            {store.name[0]}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-white truncate">{store.name}</h3>
            <p className="text-xs text-ink-400 truncate mt-0.5">
              {store.tagline}
            </p>
          </div>
        </div>

        {store.description && (
          <p className="text-xs text-ink-400 mt-3 line-clamp-2">
            {store.description}
          </p>
        )}

        <div className="mt-4 flex items-center gap-3 text-[11px] text-ink-400 font-mono">
          <span>{store.productCount} products</span>
          <span>·</span>
          <span>{store.orderCount} orders</span>
          <span className="ml-auto text-emerald-300">
            {formatPrice(store.revenueCents)}
          </span>
        </div>

        <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-2">
          <Link
            href={`/dashboard/${store.slug}`}
            className="flex-1 text-center text-xs py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-white"
          >
            Manage
          </Link>
          <Link
            href={`/store/${store.slug}`}
            target="_blank"
            className="flex-1 text-center text-xs py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-white inline-flex items-center justify-center gap-1"
          >
            Visit <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { TopNav } from "@/components/TopNav";
import { MetricCard } from "@/components/MetricCard";
import { RevenueChart } from "@/components/RevenueChart";
import { useEventStream } from "@/lib/useStream";
import { formatPrice, timeAgo } from "@/lib/utils";
import { toast } from "sonner";
import {
  ArrowLeft,
  ExternalLink,
  Package,
  ShoppingBag,
  DollarSign,
  TrendingUp,
  Plus,
  Settings,
  Sparkles,
  Edit3,
  Trash2,
  Eye,
} from "lucide-react";

interface Store {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  fontHeading: string;
  fontBody: string;
  isPublished: boolean;
}

interface Product {
  id: string;
  title: string;
  handle: string;
  priceCents: number;
  inventory: number;
  imageUrl: string | null;
  tags: string[];
  status: string;
  aiEnhanced: boolean;
}

interface Order {
  id: string;
  orderNumber: string;
  customerEmail: string;
  customerName: string | null;
  totalCents: number;
  status: string;
  createdAt: string;
}

export default function StoreDashboard() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [series, setSeries] = useState<Array<{ day: string; revenue: number; orders: number }>>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "products" | "orders" | "settings">("overview");
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [newProduct, setNewProduct] = useState({
    title: "",
    priceCents: 2500,
    description: "",
    inventory: 100,
    useAI: true,
  });
  const [creating, setCreating] = useState(false);

  const { connected } = useEventStream(
    store ? `/api/stream/${store.id}` : null,
    (e) => {
      if (e.type === "order.created" || e.type === "order.paid") {
        toast.success(`New order: ${e.payload?.orderNumber}`);
        refresh();
      } else if (e.type === "inventory.low") {
        toast.warning("Low inventory", {
          description: `${e.payload?.title} is low (${e.payload?.inventory} left)`,
        });
      } else if (e.type === "product.created" || e.type === "product.updated") {
        refresh();
      }
    }
  );

  async function refresh() {
    if (!params?.slug) return;
    try {
      const r = await fetch(`/api/stores/${params.slug}`);
      const data = await r.json();
      if (data.error) {
        toast.error("Store not found");
        router.push("/stores");
        return;
      }
      setStore(data.store);
      setProducts(data.products || []);
      setOrders(data.recentOrders || []);

      const a = await fetch(`/api/analytics?storeId=${data.store.id}`).then((r) => r.json());
      setAnalytics(a);
      setSeries(a.series || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.slug]);

  async function createProduct() {
    if (!store || !newProduct.title) return;
    setCreating(true);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store.id,
          ...newProduct,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      toast.success("Product created");
      setNewProduct({ title: "", priceCents: 2500, description: "", inventory: 100, useAI: true });
      refresh();
    } catch (e) {
      toast.error(String(e));
    } finally {
      setCreating(false);
    }
  }

  async function deleteProduct(id: string) {
    if (!confirm("Delete this product?")) return;
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    toast.success("Product deleted");
    refresh();
  }

  async function updateOrderStatus(id: string, status: string) {
    await fetch(`/api/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    refresh();
  }

  if (loading) {
    return (
      <div className="min-h-screen">
        <TopNav />
        <main className="mx-auto max-w-7xl px-6 py-12">
          <div className="h-10 w-48 shimmer rounded mb-8" />
          <div className="grid grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-xl shimmer bg-white/5" />
            ))}
          </div>
        </main>
      </div>
    );
  }

  if (!store) return null;

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto max-w-7xl px-6 pt-8 pb-24">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Link
            href="/stores"
            className="text-ink-400 hover:text-white text-sm flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Stores
          </Link>
          <span className="text-ink-600">/</span>
          <span className="text-white text-sm">{store.name}</span>
          <span
            className={`ml-auto text-[10px] px-2 py-0.5 rounded-md flex items-center gap-1.5 ${
              connected ? "bg-emerald-500/15 text-emerald-300" : "bg-white/5 text-ink-500"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400 animate-pulse" : "bg-ink-500"}`}
            />
            {connected ? "Live" : "Offline"}
          </span>
        </div>

        <div
          className="rounded-2xl p-6 mb-6 relative overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${store.primaryColor}, ${store.accentColor}80)`,
          }}
        >
          <div className="absolute inset-0 grid-pattern opacity-20" />
          <div className="relative flex items-start justify-between flex-wrap gap-4">
            <div>
              <h1
                className="text-3xl font-semibold text-white tracking-tight"
                style={{ fontFamily: store.fontHeading }}
              >
                {store.name}
              </h1>
              <p className="text-white/80 mt-1">{store.tagline}</p>
              <div className="mt-3 flex items-center gap-2 text-xs text-white/70 font-mono">
                <span>/store/{store.slug}</span>
                <Link
                  href={`/store/${store.slug}`}
                  target="_blank"
                  className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-white"
                >
                  <ExternalLink className="h-3 w-3" /> Visit
                </Link>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setTab("settings")}
                className="px-3 py-1.5 rounded-md text-xs bg-white/15 hover:bg-white/25 text-white inline-flex items-center gap-1.5"
              >
                <Settings className="h-3.5 w-3.5" /> Settings
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 mb-6 border-b border-white/5">
          {(["overview", "products", "orders", "settings"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm capitalize transition relative ${
                tab === t
                  ? "text-white"
                  : "text-ink-400 hover:text-white"
              }`}
            >
              {t}
              {tab === t && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-brand-500 to-accent-500" />
              )}
            </button>
          ))}
        </div>

        {tab === "overview" && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
              <MetricCard
                label="Revenue (7d)"
                format="currency"
                currencyCents={analytics?.last7RevenueCents || 0}
                icon={<DollarSign className="h-4 w-4" />}
                accent="success"
              />
              <MetricCard
                label="Orders (7d)"
                value={analytics?.last7Orders || 0}
                icon={<ShoppingBag className="h-4 w-4" />}
                accent="brand"
              />
              <MetricCard
                label="Products"
                value={products.length}
                icon={<Package className="h-4 w-4" />}
                accent="accent"
              />
              <MetricCard
                label="All-time"
                format="currency"
                currencyCents={analytics?.totalRevenueCents || 0}
                icon={<TrendingUp className="h-4 w-4" />}
                accent="warning"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 glass rounded-xl p-5">
                <h2 className="text-sm font-medium text-white mb-4">
                  Revenue (7d)
                </h2>
                <RevenueChart data={series} />
              </div>

              <div className="glass rounded-xl p-5">
                <h2 className="text-sm font-medium text-white mb-4">
                  Top products
                </h2>
                <div className="space-y-2">
                  {analytics?.topProducts?.length ? (
                    analytics.topProducts.map((p: any, i: number) => (
                      <div
                        key={p.productId}
                        className="flex items-center gap-3 p-2 rounded-md hover:bg-white/5"
                      >
                        <div className="h-7 w-7 rounded-md bg-white/5 flex items-center justify-center text-xs text-ink-400 font-mono">
                          {i + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {p.title}
                          </p>
                          <p className="text-[10px] text-ink-500">
                            {p.units} units
                          </p>
                        </div>
                        <p className="text-xs font-mono text-emerald-300">
                          {formatPrice(p.revenue)}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-ink-500">No sales yet</p>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {tab === "products" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 space-y-2">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-medium text-white">
                  Products ({products.length})
                </h2>
              </div>
              {products.length === 0 && (
                <div className="rounded-xl border border-dashed border-white/10 p-12 text-center">
                  <Package className="h-7 w-7 text-ink-500 mx-auto mb-2" />
                  <p className="text-sm text-white">No products yet</p>
                </div>
              )}
              {products.map((p) => (
                <div
                  key={p.id}
                  className="glass rounded-lg p-4 flex items-center gap-4"
                >
                  <div className="h-14 w-14 rounded-md overflow-hidden bg-white/5 flex items-center justify-center">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.imageUrl}
                        alt={p.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-5 w-5 text-ink-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-medium text-white truncate">
                        {p.title}
                      </h3>
                      {p.aiEnhanced && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-accent-500/15 text-accent-400 font-mono inline-flex items-center gap-1">
                          <Sparkles className="h-2.5 w-2.5" /> AI
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-500 truncate mt-0.5">
                      {p.tags.join(" · ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-mono text-white">
                      {formatPrice(p.priceCents)}
                    </p>
                    <p className="text-[10px] text-ink-500 font-mono">
                      {p.inventory} in stock
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Link
                      href={`/admin/product/${p.id}`}
                      className="p-2 rounded-md hover:bg-white/5 text-ink-400 hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      onClick={() => deleteProduct(p.id)}
                      className="p-2 rounded-md hover:bg-rose-500/10 text-ink-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="glass rounded-xl p-5 h-fit sticky top-24">
              <h3 className="text-sm font-medium text-white mb-4 flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5" /> Add product
              </h3>
              <div className="space-y-3">
                <Field label="Title">
                  <input
                    value={newProduct.title}
                    onChange={(e) =>
                      setNewProduct({ ...newProduct, title: e.target.value })
                    }
                    className="input w-full rounded-md px-3 py-2 text-sm"
                    placeholder="Roasted blend #4"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Price (cents)">
                    <input
                      type="number"
                      value={newProduct.priceCents}
                      onChange={(e) =>
                        setNewProduct({
                          ...newProduct,
                          priceCents: parseInt(e.target.value || "0"),
                        })
                      }
                      className="input w-full rounded-md px-3 py-2 text-sm font-mono"
                    />
                  </Field>
                  <Field label="Inventory">
                    <input
                      type="number"
                      value={newProduct.inventory}
                      onChange={(e) =>
                        setNewProduct({
                          ...newProduct,
                          inventory: parseInt(e.target.value || "0"),
                        })
                      }
                      className="input w-full rounded-md px-3 py-2 text-sm font-mono"
                    />
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-xs text-ink-300">
                  <input
                    type="checkbox"
                    checked={newProduct.useAI}
                    onChange={(e) =>
                      setNewProduct({ ...newProduct, useAI: e.target.checked })
                    }
                    className="rounded border-white/20 bg-white/5"
                  />
                  <Sparkles className="h-3 w-3 text-accent-400" />
                  AI-generate description
                </label>
                <button
                  onClick={createProduct}
                  disabled={creating || !newProduct.title}
                  className="w-full btn-primary py-2 rounded-md text-sm font-medium disabled:opacity-50"
                >
                  {creating ? "Creating…" : "Add product"}
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "orders" && (
          <div className="glass rounded-xl p-5">
            <h2 className="text-sm font-medium text-white mb-4">
              Recent orders
            </h2>
            {orders.length === 0 ? (
              <p className="text-xs text-ink-500 py-8 text-center">
                No orders yet. Share your store link to start selling.
              </p>
            ) : (
              <div className="space-y-2">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center gap-4 p-3 rounded-md hover:bg-white/5"
                  >
                    <div className="h-9 w-9 rounded-md bg-white/5 flex items-center justify-center text-xs font-mono text-brand-300">
                      {o.orderNumber.slice(-3)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white">
                        {o.customerName || o.customerEmail}
                      </p>
                      <p className="text-[10px] text-ink-500 font-mono">
                        {o.orderNumber} · {timeAgo(o.createdAt)}
                      </p>
                    </div>
                    <select
                      value={o.status}
                      onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                      className="input rounded-md px-2 py-1 text-xs capitalize"
                    >
                      {["pending", "paid", "processing", "shipped", "delivered", "cancelled", "refunded"].map(
                        (s) => (
                          <option key={s} value={s} className="bg-ink-900">
                            {s}
                          </option>
                        )
                      )}
                    </select>
                    <p className="text-sm font-mono text-emerald-300 w-20 text-right">
                      {formatPrice(o.totalCents)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "settings" && store && (
          <SettingsPanel store={store} onSaved={refresh} />
        )}
      </main>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-[10px] uppercase tracking-wider text-ink-400 mb-1 block">
        {label}
      </label>
      {children}
    </div>
  );
}

function SettingsPanel({
  store,
  onSaved,
}: {
  store: Store;
  onSaved: () => void;
}) {
  const [data, setData] = useState(store);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/stores/${store.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        toast.success("Settings saved");
        onSaved();
      } else {
        toast.error("Save failed");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 glass rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-medium text-white">Store settings</h2>
        <Field label="Name">
          <input
            value={data.name}
            onChange={(e) => setData({ ...data, name: e.target.value })}
            className="input w-full rounded-md px-3 py-2 text-sm"
          />
        </Field>
        <Field label="Tagline">
          <input
            value={data.tagline || ""}
            onChange={(e) => setData({ ...data, tagline: e.target.value })}
            className="input w-full rounded-md px-3 py-2 text-sm"
          />
        </Field>
        <Field label="Description">
          <textarea
            value={data.description || ""}
            onChange={(e) => setData({ ...data, description: e.target.value })}
            className="input w-full rounded-md px-3 py-2 text-sm"
            rows={3}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Primary color">
            <div className="flex gap-2">
              <input
                type="color"
                value={data.primaryColor}
                onChange={(e) =>
                  setData({ ...data, primaryColor: e.target.value })
                }
                className="h-9 w-12 rounded border border-white/10 bg-transparent"
              />
              <input
                value={data.primaryColor}
                onChange={(e) =>
                  setData({ ...data, primaryColor: e.target.value })
                }
                className="input flex-1 rounded-md px-2 py-2 text-sm font-mono"
              />
            </div>
          </Field>
          <Field label="Accent color">
            <div className="flex gap-2">
              <input
                type="color"
                value={data.accentColor}
                onChange={(e) =>
                  setData({ ...data, accentColor: e.target.value })
                }
                className="h-9 w-12 rounded border border-white/10 bg-transparent"
              />
              <input
                value={data.accentColor}
                onChange={(e) =>
                  setData({ ...data, accentColor: e.target.value })
                }
                className="input flex-1 rounded-md px-2 py-2 text-sm font-mono"
              />
            </div>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Heading font">
            <input
              value={data.fontHeading}
              onChange={(e) => setData({ ...data, fontHeading: e.target.value })}
              className="input w-full rounded-md px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Body font">
            <input
              value={data.fontBody}
              onChange={(e) => setData({ ...data, fontBody: e.target.value })}
              className="input w-full rounded-md px-3 py-2 text-sm"
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={data.isPublished}
            onChange={(e) => setData({ ...data, isPublished: e.target.checked })}
            className="rounded border-white/20 bg-white/5"
          />
          <span className="text-white">Published (visible to customers)</span>
        </label>
        <button
          onClick={save}
          disabled={saving}
          className="btn-primary px-5 py-2 rounded-md text-sm font-medium"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
      <div className="glass rounded-xl p-5">
        <h3 className="text-sm font-medium text-white mb-3">Preview</h3>
        <div
          className="rounded-lg p-6 text-center"
          style={{
            background: data.primaryColor,
            color: "#fff",
            fontFamily: data.fontBody,
          }}
        >
          <h4
            className="text-2xl font-semibold"
            style={{ fontFamily: data.fontHeading }}
          >
            {data.name}
          </h4>
          <p className="text-sm opacity-80 mt-1">{data.tagline}</p>
          <button
            className="mt-4 px-4 py-2 rounded-md text-sm font-medium"
            style={{ background: data.accentColor, color: "#fff" }}
          >
            Shop now
          </button>
        </div>
      </div>
    </div>
  );
}

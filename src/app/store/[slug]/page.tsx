"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { formatPrice } from "@/lib/utils";
import { ShoppingBag, Check, ArrowLeft, Plus, Minus } from "lucide-react";
import { toast } from "sonner";

interface Product {
  id: string;
  title: string;
  handle: string;
  description: string | null;
  priceCents: number;
  imageUrl: string | null;
  tags: string[];
  inventory: number;
}

interface StoreData {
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

interface CartItem {
  product: Product;
  quantity: number;
}

export default function PublicStore() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const [store, setStore] = useState<StoreData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  useEffect(() => {
    if (!params?.slug) return;
    fetch(`/api/stores/${params.slug}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          toast.error("Store not found");
          router.push("/stores");
          return;
        }
        setStore(d.store);
        setProducts(d.products || []);
        setLoading(false);
      });
  }, [params?.slug, router]);

  function addToCart(p: Product) {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === p.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === p.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      return [...prev, { product: p, quantity: 1 }];
    });
    toast.success("Added to cart", { description: p.title });
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <div className="text-ink-500 text-sm">Loading…</div>
      </div>
    );
  }

  if (!store) return null;

  const cartCount = cart.reduce((acc, c) => acc + c.quantity, 0);
  const cartTotal = cart.reduce(
    (acc, c) => acc + c.product.priceCents * c.quantity,
    0
  );

  return (
    <div
      className="min-h-screen"
      style={{ background: store.backgroundColor, color: store.textColor }}
    >
      {/* Nav */}
      <nav
        className="sticky top-0 z-30 backdrop-blur-md border-b"
        style={{
          background: `${store.backgroundColor}cc`,
          borderColor: `${store.textColor}15`,
        }}
      >
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center gap-6">
          <a
            href="/stores"
            className="text-xs uppercase tracking-widest opacity-60 hover:opacity-100"
            style={{ color: store.textColor }}
          >
            ← All stores
          </a>
          <h1
            className="text-lg font-semibold tracking-tight"
            style={{
              fontFamily: store.fontHeading,
              color: store.textColor,
            }}
          >
            {store.name}
          </h1>
          <div className="ml-auto">
            <button
              onClick={() => setCheckoutOpen(true)}
              className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-sm"
              style={{
                background: store.primaryColor,
                color: store.backgroundColor,
              }}
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Cart
              {cartCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full text-[10px] flex items-center justify-center font-mono"
                  style={{ background: store.accentColor, color: "#fff" }}
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: `radial-gradient(circle at 20% 50%, ${store.accentColor}, transparent 50%), radial-gradient(circle at 80% 80%, ${store.primaryColor}, transparent 50%)`,
          }}
        />
        <div className="relative mx-auto max-w-6xl px-6 py-24 md:py-32 text-center">
          <h1
            className="text-5xl md:text-7xl font-semibold tracking-tight leading-[1.05]"
            style={{ fontFamily: store.fontHeading, color: store.textColor }}
          >
            {store.name}
          </h1>
          {store.tagline && (
            <p
              className="mt-5 text-lg md:text-xl opacity-70 max-w-xl mx-auto"
              style={{ color: store.textColor }}
            >
              {store.tagline}
            </p>
          )}
          <a
            href="#products"
            className="mt-8 inline-flex items-center gap-2 px-5 py-3 rounded-md text-sm font-medium"
            style={{
              background: store.primaryColor,
              color: store.backgroundColor,
            }}
          >
            Shop the collection
          </a>
        </div>
      </section>

      {/* Products grid */}
      <section id="products" className="mx-auto max-w-6xl px-6 py-16">
        <h2
          className="text-3xl md:text-4xl font-semibold tracking-tight mb-10"
          style={{ fontFamily: store.fontHeading, color: store.textColor }}
        >
          The collection
        </h2>
        {products.length === 0 ? (
          <p className="opacity-60">No products available yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                store={store}
                onClick={() => setActiveProduct(p)}
                onAdd={() => addToCart(p)}
              />
            ))}
          </div>
        )}
      </section>

      {/* About */}
      {store.description && (
        <section className="mx-auto max-w-3xl px-6 py-20 text-center">
          <h2
            className="text-3xl md:text-4xl font-semibold tracking-tight mb-5"
            style={{ fontFamily: store.fontHeading, color: store.textColor }}
          >
            About
          </h2>
          <p
            className="text-lg opacity-80 leading-relaxed"
            style={{ color: store.textColor }}
          >
            {store.description}
          </p>
        </section>
      )}

      {/* Footer */}
      <footer
        className="border-t mt-12"
        style={{ borderColor: `${store.textColor}15` }}
      >
        <div className="mx-auto max-w-6xl px-6 py-10 text-center text-xs opacity-60">
          <p style={{ color: store.textColor }}>
            © {new Date().getFullYear()} {store.name} · Powered by LaunchStore
          </p>
        </div>
      </footer>

      {/* Product modal */}
      {activeProduct && (
        <ProductModal
          product={activeProduct}
          store={store}
          onClose={() => setActiveProduct(null)}
          onAdd={() => {
            addToCart(activeProduct);
            setActiveProduct(null);
          }}
        />
      )}

      {/* Cart drawer */}
      {checkoutOpen && (
        <CartDrawer
          cart={cart}
          store={store}
          total={cartTotal}
          onClose={() => setCheckoutOpen(false)}
          onUpdate={(id, qty) =>
            setCart((prev) =>
              prev
                .map((c) => (c.product.id === id ? { ...c, quantity: qty } : c))
                .filter((c) => c.quantity > 0)
            )
          }
        />
      )}
    </div>
  );
}

function ProductCard({
  product,
  store,
  onClick,
  onAdd,
}: {
  product: Product;
  store: StoreData;
  onClick: () => void;
  onAdd: () => void;
}) {
  return (
    <div
      className="group rounded-lg overflow-hidden transition-all"
      style={{
        background: `${store.textColor}05`,
        border: `1px solid ${store.textColor}10`,
      }}
    >
      <button
        onClick={onClick}
        className="block w-full aspect-square overflow-hidden bg-white/5"
      >
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.imageUrl}
            alt={product.title}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center opacity-30">
            <ShoppingBag className="h-12 w-12" />
          </div>
        )}
      </button>
      <div className="p-4">
        <button
          onClick={onClick}
          className="text-left w-full"
        >
          <h3
            className="font-medium text-base"
            style={{
              fontFamily: store.fontHeading,
              color: store.textColor,
            }}
          >
            {product.title}
          </h3>
        </button>
        <p
          className="text-sm opacity-60 mt-0.5 line-clamp-1"
          style={{ color: store.textColor }}
        >
          {product.tags.join(" · ")}
        </p>
        <div className="mt-3 flex items-center justify-between">
          <p
            className="font-mono text-sm"
            style={{ color: store.textColor }}
          >
            {formatPrice(product.priceCents)}
          </p>
          <button
            onClick={onAdd}
            className="px-3 py-1.5 rounded-md text-xs font-medium"
            style={{
              background: store.primaryColor,
              color: store.backgroundColor,
            }}
          >
            Add to cart
          </button>
        </div>
      </div>
    </div>
  );
}

function ProductModal({
  product,
  store,
  onClose,
  onAdd,
}: {
  product: Product;
  store: StoreData;
  onClose: () => void;
  onAdd: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-4xl w-full rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2 max-h-[90vh]"
        style={{ background: store.backgroundColor }}
      >
        <div className="aspect-square bg-white/5 overflow-hidden">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center opacity-30">
              <ShoppingBag className="h-16 w-16" />
            </div>
          )}
        </div>
        <div className="p-8 flex flex-col overflow-y-auto" style={{ color: store.textColor }}>
          <div className="flex items-start justify-between mb-2">
            <div>
              {product.tags[0] && (
                <p
                  className="text-xs uppercase tracking-widest opacity-60"
                  style={{ color: store.textColor }}
                >
                  {product.tags[0]}
                </p>
              )}
              <h2
                className="text-3xl font-semibold tracking-tight mt-1"
                style={{ fontFamily: store.fontHeading, color: store.textColor }}
              >
                {product.title}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="opacity-60 hover:opacity-100 text-2xl"
              style={{ color: store.textColor }}
            >
              ×
            </button>
          </div>
          <p
            className="font-mono text-lg mt-1"
            style={{ color: store.textColor }}
          >
            {formatPrice(product.priceCents)}
          </p>
          <p
            className="mt-5 leading-relaxed opacity-80"
            style={{ color: store.textColor }}
          >
            {product.description}
          </p>
          {product.inventory <= 10 && (
            <p className="text-xs mt-4 inline-flex items-center gap-1.5" style={{ color: store.accentColor }}>
              <span className="h-1.5 w-1.5 rounded-full animate-pulse" style={{ background: store.accentColor }} />
              Only {product.inventory} left
            </p>
          )}
          <div className="mt-auto pt-6">
            <button
              onClick={onAdd}
              className="w-full py-3 rounded-md font-medium"
              style={{
                background: store.primaryColor,
                color: store.backgroundColor,
              }}
            >
              Add to cart · {formatPrice(product.priceCents)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CartDrawer({
  cart,
  store,
  total,
  onClose,
  onUpdate,
}: {
  cart: CartItem[];
  store: StoreData;
  total: number;
  onClose: () => void;
  onUpdate: (id: string, qty: number) => void;
}) {
  const [form, setForm] = useState({
    customerEmail: "",
    customerName: "",
    line1: "",
    city: "",
    state: "",
    postal: "",
    country: "US",
    paymentMethod: "card" as "card" | "apple_pay" | "google_pay",
  });
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const shipping = total >= 5000 ? 0 : 999;
  const tax = Math.round(total * 0.08);
  const grand = total + shipping + tax;

  async function submit() {
    if (!form.customerEmail || !form.line1 || !form.city || !cart.length) {
      toast.error("Fill out all required fields");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store.id,
          ...form,
          items: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setSuccess(data.order.orderNumber);
      toast.success("Order placed!", { description: data.order.orderNumber });
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-0 h-full w-full max-w-md overflow-y-auto p-6"
        style={{ background: store.backgroundColor, color: store.textColor }}
      >
        {success ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div
              className="h-16 w-16 rounded-full flex items-center justify-center"
              style={{ background: store.accentColor }}
            >
              <Check className="h-8 w-8 text-white" />
            </div>
            <h2
              className="text-2xl font-semibold mt-4"
              style={{ fontFamily: store.fontHeading, color: store.textColor }}
            >
              Order placed!
            </h2>
            <p className="text-sm opacity-70 mt-1" style={{ color: store.textColor }}>
              {success}
            </p>
            <button
              onClick={() => {
                setSuccess(null);
                onClose();
              }}
              className="mt-6 px-5 py-2 rounded-md text-sm"
              style={{ background: store.primaryColor, color: store.backgroundColor }}
            >
              Continue shopping
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-6">
              <h2
                className="text-2xl font-semibold"
                style={{ fontFamily: store.fontHeading, color: store.textColor }}
              >
                Your cart
              </h2>
              <button
                onClick={onClose}
                className="opacity-60 hover:opacity-100 text-2xl"
                style={{ color: store.textColor }}
              >
                ×
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="text-sm opacity-60 py-12 text-center" style={{ color: store.textColor }}>
                Your cart is empty
              </p>
            ) : (
              <>
                <div className="space-y-3 mb-6">
                  {cart.map((c) => (
                    <div
                      key={c.product.id}
                      className="flex items-center gap-3 pb-3 border-b"
                      style={{ borderColor: `${store.textColor}15` }}
                    >
                      <div className="h-14 w-14 rounded overflow-hidden bg-white/5 flex-shrink-0">
                        {c.product.imageUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.product.imageUrl} alt="" className="h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate" style={{ color: store.textColor }}>
                          {c.product.title}
                        </p>
                        <p className="text-xs opacity-60 font-mono" style={{ color: store.textColor }}>
                          {formatPrice(c.product.priceCents)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => onUpdate(c.product.id, c.quantity - 1)}
                          className="h-7 w-7 rounded flex items-center justify-center"
                          style={{ background: `${store.textColor}10` }}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center text-sm font-mono" style={{ color: store.textColor }}>
                          {c.quantity}
                        </span>
                        <button
                          onClick={() => onUpdate(c.product.id, c.quantity + 1)}
                          className="h-7 w-7 rounded flex items-center justify-center"
                          style={{ background: `${store.textColor}10` }}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 mb-6">
                  <input
                    placeholder="Email *"
                    value={form.customerEmail}
                    onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-md text-sm border bg-transparent"
                    style={{ borderColor: `${store.textColor}20`, color: store.textColor }}
                  />
                  <input
                    placeholder="Full name *"
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-md text-sm border bg-transparent"
                    style={{ borderColor: `${store.textColor}20`, color: store.textColor }}
                  />
                  <input
                    placeholder="Address line 1 *"
                    value={form.line1}
                    onChange={(e) => setForm({ ...form, line1: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-md text-sm border bg-transparent"
                    style={{ borderColor: `${store.textColor}20`, color: store.textColor }}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      placeholder="City *"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="col-span-1 px-3 py-2.5 rounded-md text-sm border bg-transparent"
                      style={{ borderColor: `${store.textColor}20`, color: store.textColor }}
                    />
                    <input
                      placeholder="State *"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="col-span-1 px-3 py-2.5 rounded-md text-sm border bg-transparent"
                      style={{ borderColor: `${store.textColor}20`, color: store.textColor }}
                    />
                    <input
                      placeholder="ZIP *"
                      value={form.postal}
                      onChange={(e) => setForm({ ...form, postal: e.target.value })}
                      className="col-span-1 px-3 py-2.5 rounded-md text-sm border bg-transparent"
                      style={{ borderColor: `${store.textColor}20`, color: store.textColor }}
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    {(["card", "apple_pay", "google_pay"] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setForm({ ...form, paymentMethod: m })}
                        className={`flex-1 py-2 rounded-md text-xs uppercase tracking-wider border ${
                          form.paymentMethod === m ? "opacity-100" : "opacity-50"
                        }`}
                        style={{
                          borderColor: store.textColor,
                          background: form.paymentMethod === m ? store.primaryColor : "transparent",
                          color: form.paymentMethod === m ? store.backgroundColor : store.textColor,
                        }}
                      >
                        {m.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 text-sm border-t pt-4" style={{ borderColor: `${store.textColor}15` }}>
                  <div className="flex justify-between opacity-70" style={{ color: store.textColor }}>
                    <span>Subtotal</span>
                    <span className="font-mono">{formatPrice(total)}</span>
                  </div>
                  <div className="flex justify-between opacity-70" style={{ color: store.textColor }}>
                    <span>Shipping</span>
                    <span className="font-mono">{shipping === 0 ? "Free" : formatPrice(shipping)}</span>
                  </div>
                  <div className="flex justify-between opacity-70" style={{ color: store.textColor }}>
                    <span>Tax</span>
                    <span className="font-mono">{formatPrice(tax)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-base pt-2" style={{ color: store.textColor }}>
                    <span>Total</span>
                    <span className="font-mono">{formatPrice(grand)}</span>
                  </div>
                </div>

                <button
                  onClick={submit}
                  disabled={submitting}
                  className="w-full mt-4 py-3 rounded-md font-medium disabled:opacity-50"
                  style={{ background: store.primaryColor, color: store.backgroundColor }}
                >
                  {submitting ? "Processing…" : `Pay ${formatPrice(grand)}`}
                </button>
                <p className="text-[10px] text-center opacity-50 mt-3" style={{ color: store.textColor }}>
                  Demo checkout · no real payment will be charged
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

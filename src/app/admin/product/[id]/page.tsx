"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { TopNav } from "@/components/TopNav";
import { formatPrice } from "@/lib/utils";
import { ArrowLeft, Sparkles, Loader2, Save, Image as ImageIcon, Wand2 } from "lucide-react";
import { toast } from "sonner";

interface ProductDetail {
  product: {
    id: string;
    title: string;
    handle: string;
    description: string | null;
    priceCents: number;
    compareAtCents: number | null;
    currency: string;
    sku: string | null;
    inventory: number;
    trackInventory: boolean;
    imageUrl: string | null;
    galleryUrls: string[];
    tags: string[];
    status: string;
    isFeatured: boolean;
    aiEnhanced: boolean;
  };
  store: {
    id: string;
    name: string;
    slug: string;
    primaryColor: string;
    accentColor: string;
  };
}

export default function ProductAdmin() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<ProductDetail | null>(null);
  const [form, setForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    fetch(`/api/products/${params.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          toast.error("Product not found");
          router.push("/stores");
          return;
        }
        setData(d);
        setForm({
          ...d.product,
          galleryUrls: d.product.galleryUrls || [],
          tags: d.product.tags || [],
        });
        setImagePreview(d.product.imageUrl);
      });
  }, [params?.id, router]);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/products/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) toast.success("Product saved");
      else toast.error("Save failed");
    } catch (e) {
      toast.error(String(e));
    } finally {
      setSaving(false);
    }
  }

  async function enhanceWithAI() {
    if (!imagePreview) {
      toast.error("Upload an image first");
      return;
    }
    setEnhancing(true);
    try {
      const b64 = imagePreview.split(",")[1] || imagePreview;
      const res = await fetch("/api/ai/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: b64,
          productId: params.id,
          storeId: data?.store.id,
        }),
      });
      const d = await res.json();
      if (d.error) throw new Error(d.error);
      setForm((f: any) => ({
        ...f,
        description: d.result.caption,
        tags: Array.from(new Set([...(f.tags || []), ...d.result.tags])).slice(0, 8),
        aiEnhanced: true,
      }));
      toast.success("AI enhancement applied", {
        description: `Tags: ${d.result.tags.join(", ")}`,
      });
    } catch (e) {
      toast.error(String(e));
    } finally {
      setEnhancing(false);
    }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const url = r.result as string;
      setImagePreview(url);
      setForm((p: any) => ({ ...p, imageUrl: url }));
    };
    r.readAsDataURL(f);
  }

  if (!form || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-ink-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto max-w-6xl px-6 pt-8 pb-24">
        <div className="flex items-center gap-3 mb-6">
          <button
            onClick={() => router.back()}
            className="text-ink-400 hover:text-white text-sm flex items-center gap-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <span className="text-ink-600">/</span>
          <span className="text-white text-sm">{form.title}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <div className="glass rounded-xl p-5">
              <h2 className="text-sm font-medium text-white mb-4">Details</h2>
              <div className="space-y-3">
                <Field label="Title">
                  <input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="input w-full rounded-md px-3 py-2 text-sm"
                  />
                </Field>
                <Field label="Description">
                  <textarea
                    value={form.description || ""}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    rows={5}
                    className="input w-full rounded-md px-3 py-2 text-sm resize-none"
                  />
                </Field>
                <div className="grid grid-cols-3 gap-2">
                  <Field label="Price (cents)">
                    <input
                      type="number"
                      value={form.priceCents}
                      onChange={(e) =>
                        setForm({ ...form, priceCents: parseInt(e.target.value || "0") })
                      }
                      className="input w-full rounded-md px-3 py-2 text-sm font-mono"
                    />
                  </Field>
                  <Field label="Compare at">
                    <input
                      type="number"
                      value={form.compareAtCents || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          compareAtCents: e.target.value
                            ? parseInt(e.target.value)
                            : null,
                        })
                      }
                      className="input w-full rounded-md px-3 py-2 text-sm font-mono"
                    />
                  </Field>
                  <Field label="Inventory">
                    <input
                      type="number"
                      value={form.inventory ?? 0}
                      onChange={(e) =>
                        setForm({ ...form, inventory: parseInt(e.target.value || "0") })
                      }
                      className="input w-full rounded-md px-3 py-2 text-sm font-mono"
                    />
                  </Field>
                </div>
                <Field label="Tags (comma separated)">
                  <input
                    value={(form.tags || []).join(", ")}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        tags: e.target.value
                          .split(",")
                          .map((s: string) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="input w-full rounded-md px-3 py-2 text-sm"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Status">
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className="input w-full rounded-md px-3 py-2 text-sm"
                    >
                      <option value="active" className="bg-ink-900">
                        Active
                      </option>
                      <option value="draft" className="bg-ink-900">
                        Draft
                      </option>
                      <option value="archived" className="bg-ink-900">
                        Archived
                      </option>
                    </select>
                  </Field>
                  <Field label="SKU">
                    <input
                      value={form.sku || ""}
                      onChange={(e) => setForm({ ...form, sku: e.target.value })}
                      className="input w-full rounded-md px-3 py-2 text-sm font-mono"
                    />
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="rounded border-white/20 bg-white/5"
                  />
                  <span className="text-white">Featured product</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.trackInventory}
                    onChange={(e) =>
                      setForm({ ...form, trackInventory: e.target.checked })
                    }
                    className="rounded border-white/20 bg-white/5"
                  />
                  <span className="text-white">Track inventory</span>
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="glass rounded-xl p-5">
              <h3 className="text-sm font-medium text-white mb-3">Image</h3>
              <label className="block aspect-square rounded-lg border-2 border-dashed border-white/10 hover:border-white/20 overflow-hidden cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  onChange={onFile}
                  className="hidden"
                />
                {imagePreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imagePreview}
                    alt="Product"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center text-ink-500">
                    <ImageIcon className="h-6 w-6 mb-1" />
                    <span className="text-xs">Click to upload</span>
                  </div>
                )}
              </label>
              <button
                onClick={enhanceWithAI}
                disabled={enhancing || !imagePreview}
                className="w-full mt-3 px-3 py-2 rounded-md text-xs btn-ghost inline-flex items-center justify-center gap-1.5"
              >
                {enhancing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-accent-400" />
                )}
                {enhancing ? "Analyzing…" : "AI enhance"}
              </button>
            </div>

            <div className="glass rounded-xl p-5">
              <h3 className="text-sm font-medium text-white mb-3">Status</h3>
              <div className="space-y-2 text-xs">
                <Row label="AI enhanced" value={form.aiEnhanced ? "Yes" : "No"} />
                <Row label="Store" value={data.store.name} />
                <Row label="Handle" value={form.handle} mono />
                <Row label="Price" value={formatPrice(form.priceCents)} mono />
                {form.compareAtCents && (
                  <Row
                    label="Compare at"
                    value={formatPrice(form.compareAtCents)}
                    mono
                  />
                )}
              </div>
              <button
                onClick={save}
                disabled={saving}
                className="w-full mt-4 btn-primary py-2.5 rounded-md text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save changes
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[10px] uppercase tracking-wider text-ink-400 mb-1.5 block">
        {label}
      </label>
      {children}
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-400">{label}</span>
      <span className={`text-white ${mono ? "font-mono text-[10px]" : ""}`}>
        {value}
      </span>
    </div>
  );
}

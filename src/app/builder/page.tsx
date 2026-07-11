"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TopNav } from "@/components/TopNav";
import {
  Sparkles,
  ArrowRight,
  Wand2,
  Loader2,
  Check,
  Image as ImageIcon,
  Tag,
  Palette,
  Type,
} from "lucide-react";
import { toast } from "sonner";

const EXAMPLES = [
  "Heirloom jewelry, recycled gold, made in Brooklyn",
  "Single-origin coffee, traceable to the farm, roasted to order",
  "Technical outerwear for restless people, alpine-tested",
  "Hand-poured soy candles, desert botanicals, small batch",
  "Vinyl records and turntables for the modern listener",
];

export default function BuilderPage() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const STEPS = [
    "Parsing brand idea",
    "Generating name & palette",
    "Writing product copy",
    "Building storefront",
  ];

  async function generate(e?: React.FormEvent) {
    e?.preventDefault();
    if (prompt.trim().length < 8) {
      toast.error("Describe your brand in a bit more detail");
      return;
    }
    setLoading(true);
    setStep(0);
    // animate through steps while we wait
    const tick = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 1400);
    try {
      const res = await fetch("/api/stores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandPrompt: prompt, useAI: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");
      toast.success("Storefront generated!", {
        description: `${data.products?.length || 0} products ready`,
      });
      router.push(`/dashboard/${data.store.slug}`);
    } catch (err) {
      toast.error("Generation failed", { description: String(err) });
    } finally {
      clearInterval(tick);
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto max-w-4xl px-6 pt-16 pb-24">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-1.5 rounded-full glass px-3 py-1 text-xs text-ink-300 mb-4">
            <Sparkles className="h-3 w-3 text-accent-400" />
            AI Storefront Generator
          </div>
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight">
            Describe your brand.
            <br />
            <span className="gradient-text">We'll do the rest.</span>
          </h1>
          <p className="mt-4 text-ink-300 max-w-xl mx-auto">
            One sentence is all it takes. The AI picks a name, color palette,
            typography, writes 6 products, and assembles a complete, branded
            storefront.
          </p>
        </div>

        <form onSubmit={generate} className="relative">
          <div className="glass-strong rounded-2xl p-1.5 shadow-2xl shadow-brand-500/10">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Heirloom jewelry, recycled gold, made in Brooklyn by a single artisan"
              rows={4}
              disabled={loading}
              className="w-full bg-transparent text-white placeholder:text-ink-500 px-5 py-4 text-lg focus:outline-none resize-none"
            />
            <div className="flex items-center justify-between px-3 pb-2 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLES.slice(0, 3).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setPrompt(ex)}
                    disabled={loading}
                    className="text-[11px] px-2.5 py-1 rounded-md bg-white/5 text-ink-300 hover:bg-white/10 transition"
                  >
                    {ex.split(",")[0]}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating…
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    Generate storefront
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Live generation panel */}
        {loading && (
          <div className="mt-8 glass rounded-xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="relative">
                <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-brand-500 to-accent-500 animate-pulse" />
                <Sparkles className="absolute inset-0 m-auto h-5 w-5 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-white">
                  Generating your storefront
                </h3>
                <p className="text-xs text-ink-400">
                  This usually takes 8-15 seconds
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {STEPS.map((s, i) => {
                const active = i === step;
                const done = i < step || (step === STEPS.length - 1 && i === STEPS.length - 1);
                return (
                  <div
                    key={s}
                    className="flex items-center gap-3 px-3 py-2 rounded-md"
                  >
                    <div
                      className={`h-5 w-5 rounded-full flex items-center justify-center ${
                        done
                          ? "bg-emerald-500/20 text-emerald-300"
                          : active
                            ? "bg-brand-500/20 text-brand-300"
                            : "bg-white/5 text-ink-500"
                      }`}
                    >
                      {done ? (
                        <Check className="h-3 w-3" />
                      ) : active ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <div className="h-1.5 w-1.5 rounded-full bg-current" />
                      )}
                    </div>
                    <span
                      className={`text-sm ${
                        done
                          ? "text-emerald-300"
                          : active
                            ? "text-white"
                            : "text-ink-500"
                      }`}
                    >
                      {s}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Feature explainer */}
        <div className="mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <Bullet
            icon={<Type className="h-4 w-4" />}
            title="Brand identity"
            desc="Name, tagline, fonts, color palette"
          />
          <Bullet
            icon={<Tag className="h-4 w-4" />}
            title="6 starter products"
            desc="Titles, descriptions, prices, tags"
          />
          <Bullet
            icon={<Palette className="h-4 w-4" />}
            title="Editorial copy"
            desc="Hero, about, CTAs that read like a real DTC brand"
          />
          <Bullet
            icon={<ImageIcon className="h-4 w-4" />}
            title="Ready to ship"
            desc="Edit, publish, and start taking orders instantly"
          />
        </div>
      </main>
    </div>
  );
}

function Bullet({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="glass rounded-lg p-4">
      <div className="h-8 w-8 rounded-md bg-white/5 flex items-center justify-center text-brand-300 mb-3">
        {icon}
      </div>
      <h4 className="text-sm font-medium text-white">{title}</h4>
      <p className="text-xs text-ink-400 mt-1">{desc}</p>
    </div>
  );
}

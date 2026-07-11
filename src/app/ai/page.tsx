"use client";

import { useEffect, useRef, useState } from "react";
import { TopNav } from "@/components/TopNav";
import { useEventStream } from "@/lib/useStream";
import { Sparkles, Image as ImageIcon, Wand2, Loader2, Upload, Tag } from "lucide-react";
import { toast } from "sonner";
import { timeAgo } from "@/lib/utils";

interface AIJob {
  id: string;
  type: string;
  status: string;
  prompt: string | null;
  outputText: string | null;
  outputJson: any;
  error: string | null;
  durationMs: number | null;
  createdAt: string;
}

export default function AIStudio() {
  const [jobs, setJobs] = useState<AIJob[]>([]);
  const [tab, setTab] = useState<"describe" | "image">("describe");
  const [describeText, setDescribeText] = useState("");
  const [describeCategory, setDescribeCategory] = useState("lifestyle");
  const [describeResult, setDescribeResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageResult, setImageResult] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEventStream("/api/stream", (e) => {
    if (e.type === "ai.job" || e.type === "store.updated" || e.type === "product.created") {
      refresh();
    }
  });

  async function refresh() {
    const r = await fetch("/api/ai/jobs").then((r) => r.json());
    setJobs(r.jobs || []);
  }

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 5000);
    return () => clearInterval(id);
  }, []);

  async function generateDescription() {
    if (!describeText) return;
    setLoading(true);
    setDescribeResult(null);
    try {
      const res = await fetch("/api/ai/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: describeText, category: describeCategory }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setDescribeResult(data);
      refresh();
    } catch (e) {
      toast.error(String(e));
    } finally {
      setLoading(false);
    }
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setImageFile(f);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(f);
  }

  async function analyzeImage() {
    if (!imageFile || !imagePreview) return;
    setLoading(true);
    setImageResult(null);
    try {
      const b64 = imagePreview.split(",")[1];
      const res = await fetch("/api/ai/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: b64 }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setImageResult(data.result);
      refresh();
      toast.success("Image analyzed");
    } catch (e) {
      toast.error(String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <TopNav />
      <main className="mx-auto max-w-7xl px-6 pt-8 pb-24">
        <div className="mb-8">
          <div className="inline-flex items-center gap-1.5 rounded-full glass px-3 py-1 text-xs text-ink-300 mb-3">
            <Sparkles className="h-3 w-3 text-accent-400" />
            AI Studio
          </div>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
            Your AI creative team
          </h1>
          <p className="text-sm text-ink-400 mt-2 max-w-2xl">
            Generate product descriptions, analyze photos, and brainstorm shot
            lists. Powered by NVIDIA Qwen 3.5 122B.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <div className="glass rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <button
                  onClick={() => setTab("describe")}
                  className={`px-3 py-1.5 rounded-md text-sm ${
                    tab === "describe" ? "bg-white/10 text-white" : "text-ink-400"
                  }`}
                >
                  <Wand2 className="h-3.5 w-3.5 inline mr-1.5" />
                  Describe
                </button>
                <button
                  onClick={() => setTab("image")}
                  className={`px-3 py-1.5 rounded-md text-sm ${
                    tab === "image" ? "bg-white/10 text-white" : "text-ink-400"
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5 inline mr-1.5" />
                  Image enhancer
                </button>
              </div>

              {tab === "describe" ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-ink-400 mb-1.5 block">
                      Product title
                    </label>
                    <input
                      value={describeText}
                      onChange={(e) => setDescribeText(e.target.value)}
                      placeholder="e.g. Heritage Wool Throw"
                      className="input w-full rounded-md px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase tracking-wider text-ink-400 mb-1.5 block">
                      Category
                    </label>
                    <select
                      value={describeCategory}
                      onChange={(e) => setDescribeCategory(e.target.value)}
                      className="input w-full rounded-md px-3 py-2 text-sm"
                    >
                      <option value="lifestyle">Lifestyle</option>
                      <option value="jewelry">Jewelry</option>
                      <option value="apparel">Apparel</option>
                      <option value="food">Food & beverage</option>
                      <option value="beauty">Beauty</option>
                      <option value="tech">Tech</option>
                      <option value="home">Home goods</option>
                    </select>
                  </div>
                  <button
                    onClick={generateDescription}
                    disabled={loading || !describeText}
                    className="btn-primary px-5 py-2 rounded-md text-sm font-medium inline-flex items-center gap-2"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Generate
                  </button>

                  {describeResult && (
                    <div className="mt-4 p-4 rounded-lg bg-white/[0.03] border border-white/5">
                      <p className="text-sm text-white leading-relaxed">
                        {describeResult.description}
                      </p>
                      {describeResult.tags?.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {describeResult.tags.map((t: string) => (
                            <span
                              key={t}
                              className="text-[10px] px-2 py-0.5 rounded bg-white/5 text-ink-300 font-mono inline-flex items-center gap-1"
                            >
                              <Tag className="h-2.5 w-2.5" /> {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={onFile}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="w-full aspect-video rounded-lg border-2 border-dashed border-white/10 hover:border-white/20 flex flex-col items-center justify-center gap-2 text-ink-400 hover:text-white transition overflow-hidden"
                  >
                    {imagePreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imagePreview}
                        alt="Preview"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <>
                        <Upload className="h-6 w-6" />
                        <span className="text-sm">Click to upload product photo</span>
                        <span className="text-[10px] text-ink-500">
                          PNG, JPG, WebP up to 10MB
                        </span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={analyzeImage}
                    disabled={loading || !imageFile}
                    className="btn-primary px-5 py-2 rounded-md text-sm font-medium inline-flex items-center gap-2"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Analyze
                  </button>
                  {imageResult && (
                    <div className="mt-4 p-4 rounded-lg bg-white/[0.03] border border-white/5 space-y-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-ink-400 mb-1">
                          Caption
                        </p>
                        <p className="text-sm text-white">{imageResult.caption}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-ink-400 mb-1">
                          Suggested lifestyle scene
                        </p>
                        <p className="text-sm text-ink-300 italic">
                          {imageResult.suggestedBackground}
                        </p>
                      </div>
                      {imageResult.tags?.length > 0 && (
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-ink-400 mb-1.5">
                            Tags
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {imageResult.tags.map((t: string) => (
                              <span
                                key={t}
                                className="text-[10px] px-2 py-0.5 rounded bg-white/5 text-ink-300 font-mono"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="glass rounded-xl p-5">
            <h2 className="text-sm font-medium text-white mb-4">Job history</h2>
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {jobs.length === 0 && (
                <p className="text-xs text-ink-500">No AI jobs yet</p>
              )}
              {jobs.map((j) => (
                <div
                  key={j.id}
                  className="p-3 rounded-md hover:bg-white/5 border border-white/5"
                >
                  <div className="flex items-center gap-2 mb-1">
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
                    <span className="text-xs text-white font-medium">
                      {j.type.replace(/_/g, " ")}
                    </span>
                    {j.durationMs && (
                      <span className="text-[10px] text-ink-500 font-mono ml-auto">
                        {j.durationMs}ms
                      </span>
                    )}
                  </div>
                  {j.prompt && (
                    <p className="text-[10px] text-ink-400 line-clamp-2">
                      {j.prompt}
                    </p>
                  )}
                  {j.outputText && (
                    <p className="text-[10px] text-ink-300 mt-1 line-clamp-2 italic">
                      → {j.outputText}
                    </p>
                  )}
                  {j.error && (
                    <p className="text-[10px] text-rose-300 mt-1">{j.error}</p>
                  )}
                  <p className="text-[10px] text-ink-600 mt-1">
                    {timeAgo(j.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

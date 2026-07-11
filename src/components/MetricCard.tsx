"use client";

import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/utils";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";

interface MetricCardProps {
  label: string;
  value?: string | number;
  delta?: number;
  icon?: React.ReactNode;
  format?: "number" | "currency" | "percent";
  currencyCents?: number;
  accent?: "brand" | "accent" | "success" | "warning";
}

export function MetricCard({
  label,
  value,
  delta,
  icon,
  format = "number",
  currencyCents,
  accent = "brand",
}: MetricCardProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  let display = value !== undefined ? String(value) : "0";
  if (format === "currency" && currencyCents !== undefined) {
    display = formatPrice(currencyCents);
  }

  const accentColors = {
    brand: "from-brand-500/20 to-brand-500/0 text-brand-300",
    accent: "from-accent-500/20 to-accent-500/0 text-accent-400",
    success: "from-emerald-500/20 to-emerald-500/0 text-emerald-300",
    warning: "from-amber-500/20 to-amber-500/0 text-amber-300",
  };

  return (
    <div className="relative overflow-hidden rounded-xl glass p-5 group">
      <div
        className={cn(
          "absolute -top-12 -right-12 h-32 w-32 rounded-full blur-2xl opacity-60 bg-gradient-to-br",
          accentColors[accent].split(" ").slice(0, 2).join(" ")
        )}
      />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-ink-400 font-medium">
            {label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
            {display}
          </p>
          {typeof delta === "number" && (
            <div className="mt-2 flex items-center gap-1 text-xs">
              <span
                className={cn(
                  "flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-medium",
                  delta >= 0
                    ? "bg-emerald-500/10 text-emerald-300"
                    : "bg-rose-500/10 text-rose-300"
                )}
              >
                {delta >= 0 ? (
                  <ArrowUp className="h-3 w-3" />
                ) : (
                  <ArrowDown className="h-3 w-3" />
                )}
                {Math.abs(delta).toFixed(1)}%
              </span>
              <span className="text-ink-500">vs last week</span>
            </div>
          )}
        </div>
        {icon && (
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br",
              accentColors[accent]
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

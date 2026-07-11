"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/stores", label: "Stores" },
  { href: "/ai", label: "AI Studio" },
  { href: "/orders", label: "Orders" },
  { href: "/analytics", label: "Analytics" },
];

export function TopNav() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 transition-all duration-300",
        scrolled ? "glass-strong" : "bg-transparent"
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="relative">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-brand-500 to-accent-500 flex items-center justify-center shadow-lg shadow-brand-500/30">
              <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 text-white">
                <path
                  d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-brand-500 to-accent-500 blur-md opacity-50 group-hover:opacity-80 transition" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-tight">LaunchStore</span>
            <span className="text-[10px] text-ink-400 font-mono uppercase tracking-wider">
              v1.0 · AI
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1 ml-4">
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "px-3 py-1.5 rounded-md text-sm transition-all",
                  active
                    ? "bg-white/10 text-white"
                    : "text-ink-400 hover:text-white hover:bg-white/5"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <LiveBadge />
          <Link
            href="/builder"
            className="btn-primary px-3.5 py-2 rounded-md text-sm font-medium"
          >
            + New Store
          </Link>
        </div>
      </div>
    </header>
  );
}

function LiveBadge() {
  const [pulsing, setPulsing] = useState(true);
  return (
    <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-md glass text-xs">
      <span className="relative flex h-2 w-2">
        <span
          className={cn(
            "absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75",
            pulsing ? "animate-ping" : ""
          )}
        />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
      </span>
      <span className="text-ink-300">Live</span>
    </div>
  );
}

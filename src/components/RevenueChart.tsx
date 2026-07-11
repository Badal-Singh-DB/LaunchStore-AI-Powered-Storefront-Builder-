"use client";

import { useEffect, useState } from "react";

interface Series {
  day: string;
  revenue: number;
  orders: number;
}

export function RevenueChart({ data }: { data: Series[] }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!data?.length) {
    return (
      <div className="h-64 flex items-center justify-center text-ink-500 text-sm">
        No revenue yet
      </div>
    );
  }

  const max = Math.max(...data.map((d) => d.revenue), 1);
  const width = 600;
  const height = 220;
  const padX = 36;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const step = innerW / (data.length - 1 || 1);

  const points = data.map((d, i) => {
    const x = padX + i * step;
    const y = padY + innerH - (d.revenue / max) * innerH;
    return [x, y] as const;
  });
  const pathD = points
    .map((p, i) => (i === 0 ? `M ${p[0]} ${p[1]}` : `L ${p[0]} ${p[1]}`))
    .join(" ");
  const fillD = `${pathD} L ${points[points.length - 1][0]} ${padY + innerH} L ${points[0][0]} ${padY + innerH} Z`;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#fb923c" />
          </linearGradient>
        </defs>

        {/* grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padY + innerH * t;
          return (
            <line
              key={t}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.04)"
              strokeWidth="1"
            />
          );
        })}

        {/* fill */}
        <path
          d={fillD}
          fill="url(#lineGrad)"
          style={{
            opacity: mounted ? 1 : 0,
            transition: "opacity 0.6s ease",
          }}
        />

        {/* line */}
        <path
          d={pathD}
          fill="none"
          stroke="url(#stroke)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            strokeDasharray: 1500,
            strokeDashoffset: mounted ? 0 : 1500,
            transition: "stroke-dashoffset 1.2s ease",
          }}
        />

        {/* points */}
        {points.map(([x, y], i) => (
          <g key={i}>
            <circle
              cx={x}
              cy={y}
              r="3.5"
              fill="#0a0a0d"
              stroke="#6366f1"
              strokeWidth="2"
              style={{
                opacity: mounted ? 1 : 0,
                transition: `opacity 0.4s ease ${0.8 + i * 0.05}s`,
              }}
            />
          </g>
        ))}

        {/* x-axis labels */}
        {data.map((d, i) => (
          <text
            key={d.day}
            x={padX + i * step}
            y={height - 6}
            textAnchor="middle"
            fontSize="10"
            fill="rgba(255,255,255,0.4)"
            fontFamily="var(--font-mono)"
          >
            {d.day}
          </text>
        ))}
      </svg>
    </div>
  );
}

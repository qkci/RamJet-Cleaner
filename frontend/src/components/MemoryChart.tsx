import { useEffect, useId, useRef, useState } from "react";

export interface MemoryChartProps {
  history: number[];
  cleanMarkers?: number[];
}

type Point = { x: number; y: number };

const PAD_TOP = 16;
const PAD_BOTTOM = 10;
const PAD_LEFT = 6;
const PAD_RIGHT = 40; // room for gridline labels
const GRID_LEVELS = [25, 50, 75, 100];

const VIOLET = "#8B5CF6";
const CYAN = "#22D3EE";
const AMBER = "#FBBF24";

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** Catmull-Rom spline converted to cubic Bezier segments. */
function smoothLinePath(points: Point[]): string {
  if (points.length === 0) return "";
  const first = points[0];
  if (points.length === 1) return `M ${first.x} ${first.y}`;
  if (points.length === 2) {
    return `M ${first.x} ${first.y} L ${points[1].x} ${points[1].y}`;
  }
  let d = `M ${first.x} ${first.y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export function MemoryChart({ history, cleanMarkers = [] }: MemoryChartProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const fillId = `rj-chart-fill-${uid}`;
  const strokeId = `rj-chart-stroke-${uid}`;
  const glowId = `rj-chart-glow-${uid}`;
  const clipId = `rj-chart-clip-${uid}`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 520, height: 192 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((prev) =>
          prev.width === rect.width && prev.height === rect.height
            ? prev
            : { width: rect.width, height: rect.height },
        );
      }
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { width, height } = size;
  const values = (Array.isArray(history) ? history : []).map(clampPercent);
  const n = values.length;
  const latest = n > 0 ? values[n - 1] : null;

  const plotLeft = PAD_LEFT;
  const plotRight = Math.max(plotLeft + 1, width - PAD_RIGHT);
  const plotTop = PAD_TOP;
  const plotBottom = Math.max(plotTop + 1, height - PAD_BOTTOM);
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const xFor = (i: number): number => {
    if (n <= 1) return plotRight; // single point sits at "now"
    return plotLeft + (i / (n - 1)) * plotW;
  };
  const yFor = (v: number): number => plotBottom - (v / 100) * plotH;

  const points: Point[] = values.map((v, i) => ({ x: xFor(i), y: yFor(v) }));
  const linePath =
    n === 1 ? `M ${plotLeft} ${points[0].y} L ${points[0].x} ${points[0].y}` : smoothLinePath(points);
  const areaPath =
    n > 0
      ? `${linePath} L ${points[n - 1].x} ${plotBottom} L ${n === 1 ? plotLeft : points[0].x} ${plotBottom} Z`
      : "";

  const endPoint = n > 0 ? points[n - 1] : null;

  const markers = (Array.isArray(cleanMarkers) ? cleanMarkers : [])
    .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < n)
    .map((idx) => ({ idx, x: xFor(idx) }));

  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#080914]/75 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(196,181,253,0.10)] backdrop-blur-xl select-none">
      {/* Subtle violet → cyan top sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-20"
        style={{
          background:
            "linear-gradient(180deg, rgba(139,92,246,0.10) 0%, rgba(34,211,238,0.035) 45%, transparent 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px"
        style={{
          background: "linear-gradient(90deg, transparent, rgba(167,139,250,0.55), rgba(34,211,238,0.45), transparent)",
        }}
      />

      <style>{`
        @keyframes rj-chart-ping-${uid} {
          0% { transform: scale(1); opacity: 0.7; }
          80%, 100% { transform: scale(2.8); opacity: 0; }
        }
        @keyframes rj-chart-live-${uid} {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .rj-chart-anim-${uid} { animation: none !important; }
        }
      `}</style>

      {/* Header */}
      <div className="relative mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-3">
          <h3 className="truncate text-sm font-semibold tracking-wide text-slate-100">Live RAM Usage</h3>
          <span className="text-lg font-semibold tabular-nums leading-none text-[#F8FAFC]">
            {latest === null ? "—" : `${Math.round(latest)}%`}
          </span>
        </div>
        <div
          className="flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1"
          style={{
            borderColor: "rgba(34,211,238,0.28)",
            background: "linear-gradient(135deg, rgba(139,92,246,0.16), rgba(34,211,238,0.10))",
            boxShadow: "0 0 14px rgba(139,92,246,0.18), inset 0 1px 0 rgba(248,250,252,0.08)",
          }}
        >
          <span className="relative flex h-2 w-2">
            <span
              className={`absolute inline-flex h-full w-full rounded-full bg-[#22D3EE] opacity-75 animate-ping rj-chart-anim-${uid}`}
            />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22D3EE] shadow-[0_0_8px_#22D3EE,0_0_14px_rgba(139,92,246,0.7)]" />
          </span>
          <span className="bg-gradient-to-r from-[#C4B5FD] to-[#67E8F9] bg-clip-text text-[10px] font-bold tracking-[0.18em] text-transparent">
            LIVE
          </span>
        </div>
      </div>

      {/* Chart */}
      <div ref={containerRef} className="relative h-48 w-full min-w-0 overflow-hidden">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="absolute inset-0 block overflow-hidden"
          role="img"
          aria-label={
            latest === null ? "Live RAM usage chart, no data" : `Live RAM usage chart, currently ${Math.round(latest)}%`
          }
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={VIOLET} stopOpacity={0.36} />
              <stop offset="55%" stopColor={VIOLET} stopOpacity={0.12} />
              <stop offset="100%" stopColor={VIOLET} stopOpacity={0} />
            </linearGradient>
            <linearGradient id={strokeId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={VIOLET} />
              <stop offset="100%" stopColor={CYAN} />
            </linearGradient>
            <filter id={glowId} x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation={3} result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <clipPath id={clipId}>
              <rect x={plotLeft - 4} y={0} width={plotW + 8} height={height} />
            </clipPath>
          </defs>

          {/* Dashed gridlines: 25% / 50% / 75% / 100% */}
          {GRID_LEVELS.map((level) => {
            const y = yFor(level);
            return (
              <g key={level}>
                <line
                  x1={plotLeft}
                  x2={plotRight}
                  y1={y}
                  y2={y}
                  stroke="rgba(196,181,253,0.12)"
                  strokeWidth={1}
                  strokeDasharray="3 5"
                  shapeRendering="crispEdges"
                />
                <text
                  x={width - 2}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fill="rgba(196,181,253,0.62)"
                  fontSize={10}
                  className="tabular-nums"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {level}%
                </text>
              </g>
            );
          })}
          {/* Baseline */}
          <line
            x1={plotLeft}
            x2={plotRight}
            y1={plotBottom}
            y2={plotBottom}
            stroke="rgba(196,181,253,0.08)"
            strokeWidth={1}
          />

          {/* Amber dashed clean markers */}
          <g clipPath={`url(#${clipId})`}>
            {markers.map((m, k) => (
              <g key={`${m.idx}-${k}`}>
                <line
                  x1={m.x}
                  x2={m.x}
                  y1={plotTop - 4}
                  y2={plotBottom}
                  stroke={AMBER}
                  strokeOpacity={0.75}
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                />
                <rect
                  x={m.x - 3.5}
                  y={plotTop - 9}
                  width={7}
                  height={7}
                  rx={1.5}
                  transform={`rotate(45 ${m.x} ${plotTop - 5.5})`}
                  fill={AMBER}
                  stroke="#080914"
                  strokeWidth={1}
                />
              </g>
            ))}
          </g>

          {/* Area + line */}
          {n > 0 ? (
            <g clipPath={`url(#${clipId})`}>
              <path d={areaPath} fill={`url(#${fillId})`} stroke="none" />
              <path
                d={linePath}
                fill="none"
                stroke={`url(#${strokeId})`}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#${glowId})`}
              />
            </g>
          ) : (
            <text
              x={(plotLeft + plotRight) / 2}
              y={(plotTop + plotBottom) / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="rgba(196,181,253,0.55)"
              fontSize={12}
            >
              Waiting for samples…
            </text>
          )}

          {/* Pulsing cyan/violet live endpoint */}
          {endPoint ? (
            <g>
              <circle
                cx={endPoint.x}
                cy={endPoint.y}
                r={5}
                fill={CYAN}
                opacity={0.6}
                className={`rj-chart-anim-${uid}`}
                style={{
                  transformBox: "fill-box",
                  transformOrigin: "center",
                  animation: `rj-chart-ping-${uid} 1.8s cubic-bezier(0, 0, 0.2, 1) infinite`,
                }}
              />
              <circle
                cx={endPoint.x}
                cy={endPoint.y}
                r={7}
                fill="none"
                stroke={VIOLET}
                strokeOpacity={0.45}
                strokeWidth={1.25}
              />
              <circle
                cx={endPoint.x}
                cy={endPoint.y}
                r={4}
                fill={CYAN}
                stroke="#080914"
                strokeWidth={2}
                style={{ filter: "drop-shadow(0 0 6px rgba(34,211,238,0.9)) drop-shadow(0 0 10px rgba(139,92,246,0.6))" }}
              />
            </g>
          ) : null}
        </svg>
      </div>
    </div>
  );
}

export default MemoryChart;

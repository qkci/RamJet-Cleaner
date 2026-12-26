import { useId } from "react";

export interface RamGaugeProps {
  percent: number;
  usedMb: number;
  totalMb: number;
  freeMb: number;
  isCleaning?: boolean;
  /** Outer diameter of the gauge in px. Defaults to 204 so it fits a 1060x690 window. */
  size?: number;
}

type GaugeTone = {
  from: string;
  to: string;
  tick: string;
  glow: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  pillGlow: string;
};

/** Cosmic galaxy palette: violet → cyan (<60%), amber → gold (60–80%), rose → coral (>80%). */
const TONES: Record<"low" | "mid" | "high", GaugeTone> = {
  low: {
    from: "#8B5CF6",
    to: "#22D3EE",
    tick: "#C4B5FD",
    glow: "rgba(139, 92, 246, 0.55)",
    pillBg: "linear-gradient(135deg, rgba(139,92,246,0.16), rgba(34,211,238,0.10))",
    pillBorder: "rgba(167, 139, 250, 0.34)",
    pillText: "#C4B5FD",
    pillGlow: "rgba(139, 92, 246, 0.34)",
  },
  mid: {
    from: "#F59E0B",
    to: "#FBBF24",
    tick: "#FDE68A",
    glow: "rgba(245, 158, 11, 0.55)",
    pillBg: "linear-gradient(135deg, rgba(245,158,11,0.16), rgba(251,191,36,0.10))",
    pillBorder: "rgba(251, 191, 36, 0.34)",
    pillText: "#FDE68A",
    pillGlow: "rgba(245, 158, 11, 0.32)",
  },
  high: {
    from: "#F43F5E",
    to: "#FB7185",
    tick: "#FECDD3",
    glow: "rgba(244, 63, 94, 0.55)",
    pillBg: "linear-gradient(135deg, rgba(244,63,94,0.16), rgba(251,113,133,0.10))",
    pillBorder: "rgba(251, 113, 133, 0.36)",
    pillText: "#FECDD3",
    pillGlow: "rgba(244, 63, 94, 0.32)",
  },
};

const DEFAULT_SIZE = 204;
const BASE = 280; // design coordinate space; the SVG scales via viewBox
const CX = BASE / 2;
const CY = BASE / 2;
const RADIUS = 104;
const STROKE = 14;
const SWEEP_DEG = 240;
const START_DEG = 150; // 120° gap centered at the bottom
const TICK_COUNT = 48; // minor ticks; every 4th is major

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function toGb(mb: number): string {
  const safe = Number.isFinite(mb) ? Math.max(0, mb) : 0;
  return (safe / 1024).toFixed(1);
}

function toneFor(percent: number): GaugeTone {
  if (percent < 60) return TONES.low;
  if (percent <= 80) return TONES.mid;
  return TONES.high;
}

function polar(radius: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
}

export function RamGauge({ percent, usedMb, totalMb, freeMb, isCleaning = false, size = DEFAULT_SIZE }: RamGaugeProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const gradId = `rj-gauge-grad-${uid}`;
  const glowId = `rj-gauge-glow-${uid}`;
  const trackId = `rj-gauge-track-${uid}`;
  const haloId = `rj-gauge-halo-${uid}`;

  const px = Number.isFinite(size) ? Math.min(420, Math.max(120, size)) : DEFAULT_SIZE;
  const scale = px / BASE;

  const pct = clampPercent(percent);
  const tone = toneFor(pct);
  const displayPct = Math.round(pct);

  const circumference = 2 * Math.PI * RADIUS;
  const arcLength = circumference * (SWEEP_DEG / 360);
  const progressLength = arcLength * (pct / 100);
  const dashOffset = arcLength - progressLength;

  const ticks = Array.from({ length: TICK_COUNT + 1 }, (_, i) => {
    const f = i / TICK_COUNT;
    const major = i % 4 === 0;
    const deg = START_DEG + f * SWEEP_DEG;
    const outer = polar(RADIUS - STROKE / 2 - 8, deg);
    const inner = polar(RADIUS - STROKE / 2 - (major ? 18 : 13), deg);
    const lit = f * 100 <= pct + 1e-6 && pct > 0;
    return { i, major, outer, inner, lit };
  });

  const pillBottom = Math.round(18 * scale);
  const pillFont = Math.max(10, Math.round(12 * Math.max(scale, 0.86)));

  return (
    <div
      className="relative flex shrink-0 flex-col items-center justify-center select-none"
      style={{ width: px, height: px }}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={displayPct}
      aria-label={`RAM usage ${displayPct}%`}
    >
      <style>{`
        @keyframes rj-gauge-pulse-${uid} {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 1; }
        }
        @keyframes rj-gauge-sweep-${uid} {
          from { stroke-dashoffset: ${arcLength}; }
          to { stroke-dashoffset: ${-arcLength}; }
        }
        @keyframes rj-gauge-spin-${uid} {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .rj-gauge-anim-${uid} { animation: none !important; }
        }
      `}</style>

      <div className="relative" style={{ width: px, height: px }}>
        <svg
          width={px}
          height={px}
          viewBox={`0 0 ${BASE} ${BASE}`}
          className="block overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={tone.from} />
              <stop offset="100%" stopColor={tone.to} />
            </linearGradient>
            <linearGradient id={trackId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(167,139,250,0.12)" />
              <stop offset="100%" stopColor="rgba(34,211,238,0.06)" />
            </linearGradient>
            <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={tone.from} stopOpacity={isCleaning ? 0.16 : 0.1} />
              <stop offset="70%" stopColor={tone.to} stopOpacity={isCleaning ? 0.06 : 0.035} />
              <stop offset="100%" stopColor={tone.to} stopOpacity={0} />
            </radialGradient>
            <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation={isCleaning ? 7 : 4.5} result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="blur" />
                {isCleaning ? <feMergeNode in="blur" /> : null}
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Cosmic halo behind the ring */}
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS - 14}
            fill={`url(#${haloId})`}
            style={{ transition: "opacity 400ms ease" }}
          />

          {/* Track: 240° arc, rotated so it starts at 150° */}
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS}
            fill="none"
            stroke={`url(#${trackId})`}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            transform={`rotate(${START_DEG} ${CX} ${CY})`}
          />
          {/* Inner hairline for depth */}
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS - STROKE / 2 - 4}
            fill="none"
            stroke="rgba(196,181,253,0.10)"
            strokeWidth={1}
            strokeDasharray={`${2 * Math.PI * (RADIUS - STROKE / 2 - 4) * (SWEEP_DEG / 360)} ${2 * Math.PI * (RADIUS - STROKE / 2 - 4)}`}
            transform={`rotate(${START_DEG} ${CX} ${CY})`}
          />

          {/* Starlight radial ticks */}
          {ticks.map((t) => (
            <line
              key={t.i}
              x1={t.outer.x}
              y1={t.outer.y}
              x2={t.inner.x}
              y2={t.inner.y}
              stroke={t.lit ? tone.tick : "rgba(226,232,240,0.16)"}
              strokeOpacity={t.lit ? (t.major ? 0.95 : 0.6) : t.major ? 1 : 0.6}
              strokeWidth={t.major ? 2 : 1}
              strokeLinecap="round"
              style={{
                transition: "stroke 400ms ease, stroke-opacity 400ms ease",
                filter: t.lit ? `drop-shadow(0 0 ${t.major ? 3 : 2}px ${tone.tick})` : undefined,
              }}
            />
          ))}

          {/* Active progress arc */}
          {progressLength > 0.01 ? (
            <circle
              cx={CX}
              cy={CY}
              r={RADIUS}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${arcLength} ${circumference}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(${START_DEG} ${CX} ${CY})`}
              filter={`url(#${glowId})`}
              className={isCleaning ? `rj-gauge-anim-${uid}` : undefined}
              style={{
                transition: "stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)",
                animation: isCleaning ? `rj-gauge-pulse-${uid} 1.6s ease-in-out infinite` : undefined,
              }}
            />
          ) : null}

          {/* Cleaning sweep highlight */}
          {isCleaning ? (
            <circle
              cx={CX}
              cy={CY}
              r={RADIUS}
              fill="none"
              stroke="#F8FAFC"
              strokeOpacity={0.6}
              strokeWidth={STROKE - 6}
              strokeLinecap="round"
              strokeDasharray={`${arcLength * 0.12} ${circumference}`}
              transform={`rotate(${START_DEG} ${CX} ${CY})`}
              className={`rj-gauge-anim-${uid}`}
              style={{ animation: `rj-gauge-sweep-${uid} 1.8s linear infinite` }}
            />
          ) : null}
        </svg>

        {/* Center readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div className="flex items-start leading-none">
            <span
              className="tabular-nums font-semibold tracking-tight text-[#F8FAFC]"
              style={{ fontSize: Math.round(60 * scale), textShadow: `0 0 28px ${tone.glow}` }}
            >
              {displayPct}
            </span>
            <span
              className="mt-1 ml-0.5 font-medium text-white/60 tabular-nums"
              style={{ fontSize: Math.round(20 * scale) }}
            >
              %
            </span>
          </div>
          <div
            className="text-slate-400 tabular-nums tracking-wide"
            style={{ marginTop: Math.round(8 * scale), fontSize: Math.max(10, Math.round(14 * scale)) }}
          >
            {toGb(usedMb)} / {toGb(totalMb)} GB
          </div>
        </div>

        {/* Free-memory cosmic glass pill, sitting in the bottom gap */}
        <div
          className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 whitespace-nowrap rounded-full border backdrop-blur-md"
          style={{
            bottom: pillBottom,
            padding: `${Math.max(3, Math.round(6 * scale))}px ${Math.max(8, Math.round(14 * scale))}px`,
            background: tone.pillBg,
            borderColor: tone.pillBorder,
            boxShadow: `0 0 18px ${tone.pillGlow}, inset 0 1px 0 rgba(248,250,252,0.10)`,
            transition: "background 400ms ease, border-color 400ms ease, box-shadow 400ms ease",
          }}
        >
          {isCleaning ? (
            <>
              <span
                className={`inline-block rounded-full border-2 border-white/20 rj-gauge-anim-${uid}`}
                style={{
                  width: Math.max(9, Math.round(12 * scale)),
                  height: Math.max(9, Math.round(12 * scale)),
                  borderTopColor: tone.to,
                  animation: `rj-gauge-spin-${uid} 0.9s linear infinite`,
                }}
              />
              <span className="font-medium tracking-wide" style={{ fontSize: pillFont, color: tone.pillText }}>
                Optimizing...
              </span>
            </>
          ) : (
            <>
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: tone.to, boxShadow: `0 0 8px ${tone.to}` }}
              />
              <span
                className="font-semibold tabular-nums tracking-wide"
                style={{ fontSize: pillFont, color: tone.pillText }}
              >
                {toGb(freeMb)} GB Free
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default RamGauge;

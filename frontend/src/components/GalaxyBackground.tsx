import { useEffect, useRef } from "react";

export interface GalaxyBackgroundProps {
  /** Number of stars to render. Defaults to 180. */
  starCount?: number;
  className?: string;
}

type Depth = 0 | 1 | 2; // 0 = far, 1 = mid, 2 = near

interface Star {
  x: number; // CSS px
  y: number; // CSS px
  depth: Depth;
  radius: number;
  color: string;
  baseAlpha: number;
  twinkleAmp: number;
  twinkleSpeed: number; // rad/s
  phase: number;
  bright: boolean;
}

interface Nebula {
  /** Anchor as a fraction of viewport size. */
  ax: number;
  ay: number;
  /** Radius as a fraction of the larger viewport dimension. */
  radius: number;
  stretch: number;
  color: string;
  alpha: number;
  driftX: number; // px amplitude
  driftY: number;
  speedX: number; // rad/s
  speedY: number;
  phase: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number; // px/s
  vy: number;
  length: number;
  age: number;
  life: number;
}

const SPACE_BLACK = "#030308";
const DEFAULT_STAR_COUNT = 180;

const STAR_COLORS = {
  white: "#F8FAFC",
  iceLight: "#BAE6FD",
  ice: "#38BDF8",
  violetLight: "#DDD6FE",
  violet: "#A78BFA",
} as const;

const NEBULAE: Nebula[] = [
  {
    ax: 0.18,
    ay: 0.22,
    radius: 0.46,
    stretch: 1.25,
    color: "139, 92, 246", // #8B5CF6 violet
    alpha: 0.11,
    driftX: 34,
    driftY: 22,
    speedX: 0.035,
    speedY: 0.027,
    phase: 0.4,
  },
  {
    ax: 0.84,
    ay: 0.7,
    radius: 0.42,
    stretch: 1.35,
    color: "79, 70, 229", // #4F46E5 indigo
    alpha: 0.1,
    driftX: 40,
    driftY: 26,
    speedX: 0.028,
    speedY: 0.04,
    phase: 2.3,
  },
  {
    ax: 0.58,
    ay: 0.08,
    radius: 0.34,
    stretch: 1.6,
    color: "34, 211, 238", // #22D3EE cyan
    alpha: 0.055,
    driftX: 30,
    driftY: 16,
    speedX: 0.045,
    speedY: 0.03,
    phase: 4.1,
  },
];

/** Horizontal drift speed (px/s) per depth layer: far, mid, near. */
const DRIFT_SPEED: Record<Depth, number> = { 0: 1.1, 1: 2.4, 2: 4.2 };

function pickStarColor(): string {
  const r = Math.random();
  if (r < 0.56) return STAR_COLORS.white;
  if (r < 0.72) return STAR_COLORS.iceLight;
  if (r < 0.8) return STAR_COLORS.ice;
  if (r < 0.92) return STAR_COLORS.violetLight;
  return STAR_COLORS.violet;
}

function makeStars(count: number, width: number, height: number): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const roll = Math.random();
    const depth: Depth = roll < 0.5 ? 0 : roll < 0.82 ? 1 : 2;
    const bright = depth === 2 && Math.random() < 0.45;
    const radius =
      depth === 0
        ? 0.45 + Math.random() * 0.35
        : depth === 1
          ? 0.7 + Math.random() * 0.45
          : 1.0 + Math.random() * (bright ? 0.9 : 0.5);
    const baseAlpha =
      depth === 0
        ? 0.28 + Math.random() * 0.3
        : depth === 1
          ? 0.45 + Math.random() * 0.35
          : 0.65 + Math.random() * 0.35;
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      depth,
      radius,
      color: pickStarColor(),
      baseAlpha: Math.min(1, baseAlpha),
      twinkleAmp: 0.15 + Math.random() * (depth === 0 ? 0.25 : 0.4),
      twinkleSpeed: 0.6 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      bright,
    });
  }
  return stars;
}

function spawnShootingStar(width: number, height: number): ShootingStar {
  const fromLeft = Math.random() < 0.5;
  const angle = (18 + Math.random() * 22) * (Math.PI / 180); // shallow downward diagonal
  const speed = 520 + Math.random() * 320;
  return {
    x: fromLeft ? Math.random() * width * 0.45 : width * (0.55 + Math.random() * 0.45),
    y: Math.random() * height * 0.4,
    vx: (fromLeft ? 1 : -1) * Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    length: 90 + Math.random() * 90,
    age: 0,
    life: 0.7 + Math.random() * 0.5,
  };
}

function nextShootingDelay(): number {
  return 5 + Math.random() * 5; // every ~5–10 seconds
}

export function GalaxyBackground({ starCount = DEFAULT_STAR_COUNT, className }: GalaxyBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const count = Number.isFinite(starCount) ? Math.max(0, Math.min(600, Math.round(starCount))) : DEFAULT_STAR_COUNT;

    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let shooting: ShootingStar[] = [];
    let shootingTimer = nextShootingDelay();
    let rafId = 0;
    let running = false;
    let lastTime = 0;
    let elapsed = 0;

    const motionQuery =
      typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    let reducedMotion = motionQuery?.matches ?? false;

    const drawNebulae = (t: number) => {
      const maxDim = Math.max(width, height);
      for (const n of NEBULAE) {
        const cx = n.ax * width + (reducedMotion ? 0 : Math.sin(t * n.speedX + n.phase) * n.driftX);
        const cy = n.ay * height + (reducedMotion ? 0 : Math.cos(t * n.speedY + n.phase) * n.driftY);
        const r = n.radius * maxDim;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(n.stretch, 1);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(${n.color}, ${n.alpha})`);
        g.addColorStop(0.45, `rgba(${n.color}, ${n.alpha * 0.45})`);
        g.addColorStop(1, `rgba(${n.color}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const drawStars = (t: number) => {
      for (const s of stars) {
        const twinkle = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * s.twinkleSpeed + s.phase);
        const alpha = Math.max(0, Math.min(1, s.baseAlpha * (1 - s.twinkleAmp + s.twinkleAmp * twinkle)));
        if (s.bright) {
          const glowR = s.radius * 4.5;
          const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, glowR);
          glow.addColorStop(0, s.color);
          glow.addColorStop(1, "rgba(3, 3, 8, 0)");
          ctx.globalAlpha = alpha * 0.28;
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(s.x, s.y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const drawShootingStars = () => {
      ctx.lineCap = "round";
      for (const m of shooting) {
        const progress = m.age / m.life;
        // Fade in quickly, fade out smoothly toward the end.
        const fade = Math.min(1, progress / 0.15) * Math.pow(1 - progress, 1.4);
        if (fade <= 0) continue;
        const speed = Math.hypot(m.vx, m.vy) || 1;
        const tailX = m.x - (m.vx / speed) * m.length;
        const tailY = m.y - (m.vy / speed) * m.length;
        const grad = ctx.createLinearGradient(tailX, tailY, m.x, m.y);
        grad.addColorStop(0, "rgba(186, 230, 253, 0)");
        grad.addColorStop(0.7, `rgba(221, 214, 254, ${0.35 * fade})`);
        grad.addColorStop(1, `rgba(248, 250, 252, ${0.95 * fade})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
        // Bright head
        ctx.globalAlpha = fade;
        ctx.fillStyle = STAR_COLORS.white;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };

    const render = () => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = SPACE_BLACK;
      ctx.fillRect(0, 0, width, height);
      drawNebulae(elapsed);
      drawStars(elapsed);
      if (!reducedMotion) drawShootingStars();
    };

    const step = (now: number) => {
      if (!running) return;
      const dt = lastTime === 0 ? 0 : Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      for (const s of stars) {
        s.x += DRIFT_SPEED[s.depth] * dt;
        const margin = s.radius * 5;
        if (s.x > width + margin) s.x = -margin;
      }

      shootingTimer -= dt;
      if (shootingTimer <= 0) {
        shooting.push(spawnShootingStar(width, height));
        shootingTimer = nextShootingDelay();
      }
      for (const m of shooting) {
        m.age += dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      }
      shooting = shooting.filter((m) => m.age < m.life);

      render();
      rafId = window.requestAnimationFrame(step);
    };

    const start = () => {
      if (running || reducedMotion) return;
      running = true;
      lastTime = 0;
      rafId = window.requestAnimationFrame(step);
    };

    const stop = () => {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextW = Math.max(1, Math.round(rect.width || window.innerWidth));
      const nextH = Math.max(1, Math.round(rect.height || window.innerHeight));
      const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      const prevW = width;
      const prevH = height;
      width = nextW;
      height = nextH;
      canvas.width = Math.round(nextW * dpr);
      canvas.height = Math.round(nextH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (stars.length === 0) {
        stars = makeStars(count, width, height);
      } else if (prevW > 0 && prevH > 0) {
        // Keep the starfield proportional across resizes.
        const sx = width / prevW;
        const sy = height / prevH;
        for (const s of stars) {
          s.x *= sx;
          s.y *= sy;
        }
      }
      render();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stop();
        shooting = [];
        render();
      } else {
        start();
      }
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    resize();
    start();

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    motionQuery?.addEventListener?.("change", onMotionChange);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery?.removeEventListener?.("change", onMotionChange);
      ro?.disconnect();
    };
  }, [starCount]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 block h-full w-full${className ? ` ${className}` : ""}`}
      style={{ backgroundColor: SPACE_BLACK }}
    />
  );
}

export default GalaxyBackground;

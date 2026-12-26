import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Gauge,
  Loader2,
  Sparkles,
  Timer,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react';
import { onHostEvent, sendCommand } from './bridge';
import {
  ALL_CATEGORIES,
  type AppConfig,
  type BloatCategory,
  type CleanReport,
  type HostEvent,
  type MemoryStats,
  type ProcessInfo,
} from './types';
import { TitleBar, type TitleBarTab } from './components/TitleBar';
import { RamGauge } from './components/RamGauge';
import { MemoryChart } from './components/MemoryChart';
import { BloatwarePanel } from './components/BloatwarePanel';
import { SettingsModal } from './components/SettingsModal';
import { GalaxyBackground } from './components/GalaxyBackground';

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                 */
/* ------------------------------------------------------------------ */

const POLL_INTERVAL_MS = 1200;
const HISTORY_SAMPLES = 60;
const CLEAN_TIMEOUT_MS = 8000;
const TOAST_MS = 4200;
const AUTO_CLEAN_COOLDOWN_MS = 20000;
const CONFIG_STORAGE_KEY = 'ramjet-pro.config.v1';

const DEFAULT_CONFIG: AppConfig = {
  enabled_categories: ALL_CATEGORIES.map((c) => c.id),
  trim_working_sets: true,
  auto_clean_enabled: false,
  auto_clean_threshold: 80,
  protect_gaming_apps: true,
};

const CATEGORY_IDS = new Set<string>(ALL_CATEGORIES.map((c) => c.id));

/** Apps that "Protect Gaming & Voice Apps" keeps out of automatic selection. */
const PROTECTED_APP_PATTERNS = [
  'steam',
  'discord',
  'obs',
  'nvidia',
  'nvcontainer',
  'nvdisplay',
  'radeon',
  'amdow',
  'amdrsserv',
  'xbox',
  'epicgames',
  'battle.net',
  'riotclient',
  'teamspeak',
  'medal',
  'overwolf',
];

function isProtectedApp(name: string): boolean {
  const lower = name.toLowerCase();
  return PROTECTED_APP_PATTERNS.some((p) => lower.includes(p));
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function safeMb(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function formatMb(mb: number): string {
  const v = safeMb(mb);
  if (v >= 1024) return `${(v / 1024).toFixed(2)} GB`;
  return `${Math.round(v).toLocaleString()} MB`;
}

/** Accepts a partial/unknown object and returns a fully valid AppConfig. */
function normalizeConfig(raw: unknown, base: AppConfig = DEFAULT_CONFIG): AppConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof AppConfig, unknown>>;
  const cats = Array.isArray(src.enabled_categories)
    ? (src.enabled_categories.filter((c): c is BloatCategory => typeof c === 'string' && CATEGORY_IDS.has(c)))
    : base.enabled_categories;
  const threshold =
    typeof src.auto_clean_threshold === 'number' && Number.isFinite(src.auto_clean_threshold)
      ? Math.min(95, Math.max(65, Math.round(src.auto_clean_threshold)))
      : base.auto_clean_threshold;
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  return {
    enabled_categories: Array.from(new Set(cats)),
    trim_working_sets: bool(src.trim_working_sets, base.trim_working_sets),
    auto_clean_enabled: bool(src.auto_clean_enabled, base.auto_clean_enabled),
    auto_clean_threshold: threshold,
    protect_gaming_apps: bool(src.protect_gaming_apps, base.protect_gaming_apps),
  };
}

function loadStoredConfig(): AppConfig | null {
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return null;
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

function storeConfig(config: AppConfig): void {
  try {
    window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Storage may be unavailable; settings simply won't persist.
  }
}

function sameCategories(a: BloatCategory[], b: BloatCategory[]): boolean {
  return a.length === b.length && a.every((c) => b.includes(c));
}

const EMPTY_STATS: MemoryStats = { total_mb: 0, used_mb: 0, free_mb: 0, usage_percent: 0 };

interface ToastState {
  id: number;
  freedMb: number;
  closedCount: number;
  trimmed: number;
}

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */

function InlinePillToggle({
  checked,
  onChange,
  icon,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={[
        'group inline-flex items-center gap-2 rounded-full border py-1.5 pl-3 pr-1.5 text-[12px] font-semibold backdrop-blur-md transition-all duration-300',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]/60',
        checked
          ? 'border-[#8B5CF6]/40 bg-[#070712]/80 text-[#C4B5FD] shadow-[0_0_14px_rgba(139,92,246,0.22),inset_0_1px_0_rgba(255,255,255,0.06)]'
          : 'border-[#22D3EE]/10 bg-black/60 text-slate-400 hover:border-[#8B5CF6]/30 hover:text-slate-200',
      ].join(' ')}
    >
      <span className={checked ? 'text-[#22D3EE]' : 'text-slate-500'}>{icon}</span>
      <span className="whitespace-nowrap tabular-nums">{label}</span>
      <span
        aria-hidden
        className={[
          'relative ml-0.5 inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors duration-300',
          checked ? 'border-[#8B5CF6]/50 bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE]' : 'border-white/10 bg-white/[0.08]',
        ].join(' ')}
      >
        <span
          className={[
            'absolute left-[2px] h-[12px] w-[12px] rounded-full transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
            checked ? 'translate-x-[14px] bg-white' : 'translate-x-0 bg-slate-300',
          ].join(' ')}
        />
      </span>
    </button>
  );
}

function MiniStat({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: string;
  tone: 'neutral' | 'cyan' | 'emerald';
  icon: ReactNode;
}) {
  const valueClass =
    tone === 'emerald'
      ? 'bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE] bg-clip-text text-transparent'
      : tone === 'cyan'
        ? 'text-[#22D3EE]'
        : 'text-slate-100';
  return (
    <div
      className={[
        'flex min-w-0 flex-col gap-1 overflow-hidden rounded-xl border bg-black/60 px-2.5 py-2 backdrop-blur-md transition-colors duration-300',
        tone === 'emerald'
          ? 'border-[#8B5CF6]/35 shadow-[0_0_14px_rgba(139,92,246,0.14),inset_0_1px_0_rgba(255,255,255,0.05)]'
          : tone === 'cyan'
            ? 'border-[#22D3EE]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
            : 'border-[#8B5CF6]/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]',
      ].join(' ')}
    >
      <div className="flex min-w-0 items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        <span className="shrink-0 text-[#A78BFA]/80">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className={`truncate text-[15px] font-bold leading-tight tabular-nums ${valueClass}`}>{value}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

export default function App() {
  const [activeTab, setActiveTab] = useState<TitleBarTab>('overview');
  const [stats, setStats] = useState<MemoryStats>(EMPTY_STATS);
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [config, setConfig] = useState<AppConfig>(() => loadStoredConfig() ?? DEFAULT_CONFIG);
  const [history, setHistory] = useState<number[]>([]);
  const [cleanMarkers, setCleanMarkers] = useState<number[]>([]);
  const [lastReport, setLastReport] = useState<CleanReport | null>(null);
  const [isCleaning, setIsCleaning] = useState(false);
  const [activeCategory, setActiveCategory] = useState<BloatCategory | 'All'>('All');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sessionFreedMb, setSessionFreedMb] = useState(0);

  // Refs mirror state that host-event callbacks and timers need to read synchronously.
  const configRef = useRef(config);
  const processesRef = useRef(processes);
  const statsRef = useRef(stats);
  const isCleaningRef = useRef(false);
  const selectionRef = useRef<Map<number, boolean>>(new Map());
  const pendingCleanRef = useRef(false);
  const cleanTimeoutRef = useRef<number | null>(null);
  const lastAutoCleanRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const hasStoredConfigRef = useRef(loadStoredConfig() !== null);
  const hostConfigAdoptedRef = useRef(false);

  configRef.current = config;
  processesRef.current = processes;
  statsRef.current = stats;

  /* ---------------- selection-preserving process merge ---------------- */

  const mergeProcesses = useCallback((incoming: ProcessInfo[]): ProcessInfo[] => {
    const protect = configRef.current.protect_gaming_apps;
    const nextSelection = new Map<number, boolean>();
    const merged = incoming.map((p) => {
      const remembered = selectionRef.current.get(p.pid);
      let selected = remembered ?? p.selected;
      if (remembered === undefined && protect && isProtectedApp(p.name)) selected = false;
      nextSelection.set(p.pid, selected);
      return { ...p, selected };
    });
    selectionRef.current = nextSelection;
    return merged;
  }, []);

  /* ---------------- history ---------------- */

  const pushHistory = useCallback((percent: number, markClean: boolean) => {
    setHistory((prev) => {
      const next = [...prev, clampPercent(percent)];
      const overflow = Math.max(0, next.length - HISTORY_SAMPLES);
      const trimmed = overflow > 0 ? next.slice(overflow) : next;
      setCleanMarkers((markers) => {
        const shifted = markers.map((m) => m - overflow).filter((m) => m >= 0);
        if (markClean && trimmed.length > 0) shifted.push(trimmed.length - 1);
        return shifted;
      });
      return trimmed;
    });
  }, []);

  /* ---------------- cleaning ---------------- */

  const finishCleaningFlag = useCallback(() => {
    isCleaningRef.current = false;
    setIsCleaning(false);
    if (cleanTimeoutRef.current !== null) {
      window.clearTimeout(cleanTimeoutRef.current);
      cleanTimeoutRef.current = null;
    }
  }, []);

  const runClean = useCallback(
    (pids: number[]) => {
      if (isCleaningRef.current) return;
      isCleaningRef.current = true;
      setIsCleaning(true);
      pendingCleanRef.current = true;
      sendCommand({
        cmd: 'clean',
        pids,
        trim_working_sets: configRef.current.trim_working_sets,
      });
      if (cleanTimeoutRef.current !== null) window.clearTimeout(cleanTimeoutRef.current);
      cleanTimeoutRef.current = window.setTimeout(() => {
        // Host never answered (e.g. crashed) — unlock the UI.
        pendingCleanRef.current = false;
        finishCleaningFlag();
      }, CLEAN_TIMEOUT_MS);
    },
    [finishCleaningFlag],
  );

  const selectedPids = useCallback(
    () => processesRef.current.filter((p) => p.selected).map((p) => p.pid),
    [],
  );

  const handleCleanNow = useCallback(() => {
    runClean(selectedPids());
  }, [runClean, selectedPids]);

  const handleTrimSelected = useCallback(() => {
    const pids = selectedPids();
    if (pids.length === 0) return;
    runClean(pids);
  }, [runClean, selectedPids]);

  const showToast = useCallback((report: CleanReport) => {
    setToast({
      id: Date.now(),
      freedMb: safeMb(report.freed_mb),
      closedCount: report.closed_bloat_count,
      trimmed: report.trimmed_processes,
    });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  /* ---------------- host events ---------------- */

  useEffect(() => {
    const unsubscribe = onHostEvent((ev: HostEvent) => {
      if (ev.type === 'state') {
        setStats(ev.stats);
        setProcesses(mergeProcesses(ev.bloatware ?? []));

        // The native host also attaches its config to state events (not yet in the HostEvent type).
        const hostConfig = (ev as HostEvent & { config?: unknown }).config;
        if (hostConfig && !hostConfigAdoptedRef.current && !hasStoredConfigRef.current) {
          hostConfigAdoptedRef.current = true;
          setConfig(normalizeConfig(hostConfig));
        }

        const wasClean = pendingCleanRef.current;
        // A clean's own sample is pushed from clean_result; skip the duplicate if a poll raced it.
        if (!wasClean) pushHistory(ev.stats.usage_percent, false);

        // Auto-clean when usage crosses the configured threshold.
        const cfg = configRef.current;
        const now = Date.now();
        if (
          cfg.auto_clean_enabled &&
          !isCleaningRef.current &&
          ev.stats.usage_percent >= cfg.auto_clean_threshold &&
          now - lastAutoCleanRef.current > AUTO_CLEAN_COOLDOWN_MS
        ) {
          lastAutoCleanRef.current = now;
          runClean(processesRef.current.filter((p) => p.selected).map((p) => p.pid));
        }
        return;
      }

      if (ev.type === 'clean_result') {
        pendingCleanRef.current = false;
        setStats(ev.stats);
        setProcesses(mergeProcesses(ev.bloatware ?? []));
        setLastReport(ev.report);
        setSessionFreedMb((prev) => prev + safeMb(ev.report.freed_mb));
        pushHistory(ev.stats.usage_percent, true);
        showToast(ev.report);
        finishCleaningFlag();
        return;
      }

      if (ev.type === 'bloatware') {
        setProcesses(mergeProcesses(ev.bloatware ?? []));
      }
    });

    sendCommand({ cmd: 'get_state' });
    const interval = window.setInterval(() => {
      // Don't interleave polls while a clean is in flight.
      if (!isCleaningRef.current) sendCommand({ cmd: 'get_state' });
    }, POLL_INTERVAL_MS);

    return () => {
      unsubscribe();
      window.clearInterval(interval);
      if (cleanTimeoutRef.current !== null) window.clearTimeout(cleanTimeoutRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, [finishCleaningFlag, mergeProcesses, pushHistory, runClean, showToast]);

  /* ---------------- config ---------------- */

  const applyConfig = useCallback((next: AppConfig) => {
    const normalized = normalizeConfig(next, configRef.current);
    const prev = configRef.current;
    configRef.current = normalized;
    setConfig(normalized);
    storeConfig(normalized);
    hasStoredConfigRef.current = true;

    if (!sameCategories(prev.enabled_categories, normalized.enabled_categories)) {
      sendCommand({ cmd: 'scan_bloatware', enabled_categories: normalized.enabled_categories });
    }

    // Turning protection on deselects protected apps that are currently checked.
    if (!prev.protect_gaming_apps && normalized.protect_gaming_apps) {
      setProcesses((list) =>
        list.map((p) => {
          if (p.selected && isProtectedApp(p.name)) {
            selectionRef.current.set(p.pid, false);
            return { ...p, selected: false };
          }
          return p;
        }),
      );
    }
  }, []);

  const handleResetConfig = useCallback(() => {
    applyConfig({ ...DEFAULT_CONFIG, enabled_categories: [...DEFAULT_CONFIG.enabled_categories] });
  }, [applyConfig]);

  /* ---------------- bloatware panel handlers ---------------- */

  const handleToggleProcess = useCallback((pid: number) => {
    setProcesses((list) =>
      list.map((p) => {
        if (p.pid !== pid) return p;
        selectionRef.current.set(pid, !p.selected);
        return { ...p, selected: !p.selected };
      }),
    );
  }, []);

  const handleSelectAll = useCallback((selected: boolean) => {
    setProcesses((list) =>
      list.map((p) => {
        selectionRef.current.set(p.pid, selected);
        return { ...p, selected };
      }),
    );
  }, []);

  const handleRescan = useCallback(() => {
    sendCommand({ cmd: 'scan_bloatware', enabled_categories: configRef.current.enabled_categories });
  }, []);

  /* ---------------- derived display values ---------------- */

  const usage = clampPercent(stats.usage_percent);
  const highLoad = usage >= Math.max(75, config.auto_clean_threshold - 5) || usage > 80;
  const bloatMb = processes.reduce((sum, p) => sum + safeMb(p.memory_mb), 0);
  const selectedCount = processes.filter((p) => p.selected).length;
  const threshold = Math.round(config.auto_clean_threshold);

  const headline = isCleaning
    ? 'Optimizing memory…'
    : highLoad
      ? 'High memory load'
      : 'Optimized for gaming';
  const subline = isCleaning
    ? 'Trimming working sets and closing selected background apps.'
    : highLoad
      ? `${formatMb(stats.used_mb)} in use — a clean will free headroom for your games.`
      : `${formatMb(stats.free_mb)} free · ${processes.length} background app${processes.length === 1 ? '' : 's'} holding ${formatMb(bloatMb)}.`;

  return (
    <div className="relative h-screen w-screen overflow-hidden flex flex-col bg-[#030308] text-slate-100 select-none">
      {/* Starry galaxy backdrop (fixed, z-0) */}
      <GalaxyBackground />

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <TitleBar activeTab={activeTab} onTabChange={setActiveTab} usagePercent={usage} />

        {activeTab === 'settings' ? (
          <main className="min-h-0 min-w-0 flex-1 p-4">
            <SettingsModal config={config} onChange={applyConfig} onReset={handleResetConfig} />
          </main>
        ) : (
          <main className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-4 p-4">
            {/* ---------------- Left column ---------------- */}
            <div className="flex min-h-0 min-w-0 flex-col gap-4">
              {/* Memory status card */}
              <section className="relative flex min-h-0 min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-2xl border border-[#8B5CF6]/20 bg-[#070712]/80 p-4 shadow-[0_10px_36px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-xl">
                <div
                  aria-hidden
                  className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full"
                  style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.20), transparent 70%)' }}
                />
                <div className="relative flex shrink-0 items-center justify-center">
                  <RamGauge
                    percent={usage}
                    usedMb={stats.used_mb}
                    totalMb={stats.total_mb}
                    freeMb={stats.free_mb}
                    isCleaning={isCleaning}
                    size={216}
                  />
                </div>

                <div className="relative flex min-w-0 flex-1 flex-col justify-center gap-3 self-stretch py-1">
                  <div>
                    <div className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      <span
                        className={`inline-block h-1.5 w-1.5 rounded-full ${highLoad ? 'bg-amber shadow-[0_0_8px_#FFB020]' : 'bg-[#22D3EE] shadow-[0_0_8px_#22D3EE]'}`}
                      />
                      Memory Status
                    </div>
                    <h1
                      className={[
                        'mt-1 text-[26px] font-extrabold leading-tight tracking-tight',
                        highLoad ? 'text-amber' : 'text-slate-50',
                      ].join(' ')}
                    >
                      {headline}
                    </h1>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-slate-400">{subline}</p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCleanNow}
                    disabled={isCleaning}
                    className="btn-clean-glow flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-[14px] tracking-[0.08em] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]/70 disabled:cursor-wait disabled:opacity-80"
                  >
                    {isCleaning ? (
                      <>
                        <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin" strokeWidth={2.6} />
                        CLEANING…
                      </>
                    ) : (
                      <>
                        <Zap className="h-[18px] w-[18px] shrink-0" strokeWidth={2.6} fill="currentColor" />
                        CLEAN RAM NOW
                        {selectedCount > 0 && (
                          <span className="shrink-0 rounded-full bg-black/25 px-2 py-[1px] font-mono text-[11px] font-bold tabular-nums">
                            {selectedCount}
                          </span>
                        )}
                      </>
                    )}
                  </button>

                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <InlinePillToggle
                      checked={config.auto_clean_enabled}
                      onChange={(v) => applyConfig({ ...config, auto_clean_enabled: v })}
                      icon={<Timer className="h-3.5 w-3.5" strokeWidth={2.4} />}
                      label={`Auto-Clean > ${threshold}%`}
                    />
                    <InlinePillToggle
                      checked={config.protect_gaming_apps}
                      onChange={(v) => applyConfig({ ...config, protect_gaming_apps: v })}
                      icon={<Gamepad2 className="h-3.5 w-3.5" strokeWidth={2.4} />}
                      label="Protect Games"
                    />
                  </div>

                  <div className="grid min-w-0 grid-cols-3 gap-2">
                    <MiniStat
                      label="BEFORE"
                      value={lastReport ? formatMb(lastReport.before_used_mb) : '—'}
                      tone="neutral"
                      icon={<Gauge className="h-3 w-3" strokeWidth={2.4} />}
                    />
                    <MiniStat
                      label="AFTER"
                      value={lastReport ? formatMb(lastReport.after_used_mb) : '—'}
                      tone="cyan"
                      icon={<TrendingDown className="h-3 w-3" strokeWidth={2.4} />}
                    />
                    <MiniStat
                      label="FREED"
                      value={lastReport ? formatMb(lastReport.freed_mb) : '—'}
                      tone="emerald"
                      icon={<Sparkles className="h-3 w-3" strokeWidth={2.4} />}
                    />
                  </div>
                </div>
              </section>

              {/* Live chart */}
              <div className="min-w-0 shrink-0 [&>div]:!border-[#8B5CF6]/15 [&>div]:!bg-[#070712]/80 [&>div]:!p-4">
                <MemoryChart history={history} cleanMarkers={cleanMarkers} />
              </div>
            </div>

            {/* ---------------- Right column ---------------- */}
            <div className="relative flex min-h-0 min-w-0 flex-col">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col [&>section]:min-h-0 [&>section]:flex-1">
                <BloatwarePanel
                  processes={processes}
                  activeCategory={activeCategory}
                  onCategoryChange={setActiveCategory}
                  onToggleProcess={handleToggleProcess}
                  onSelectAll={handleSelectAll}
                  onRescan={handleRescan}
                  onTrimSelected={handleTrimSelected}
                  isCleaning={isCleaning}
                />
              </div>

              {/* Floating "Freed X MB" toast */}
              {toast && (
                <div
                  key={toast.id}
                  role="status"
                  aria-live="polite"
                  className="absolute left-1/2 top-3 z-40 w-max max-w-[calc(100%-16px)] -translate-x-1/2 animate-[rj-toast-in_420ms_cubic-bezier(0.22,1,0.36,1)]"
                >
                  <div className="flex max-w-full items-center gap-3 rounded-2xl border border-[#8B5CF6]/40 bg-[#070712]/90 py-2.5 pl-3 pr-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.7),0_0_28px_rgba(139,92,246,0.32),0_0_12px_rgba(34,211,238,0.18)] backdrop-blur-xl">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] text-white shadow-[0_0_16px_rgba(139,92,246,0.5)]">
                      <CheckCircle2 className="h-5 w-5" strokeWidth={2.6} />
                    </div>
                    <div className="pr-1">
                      <div className="bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE] bg-clip-text whitespace-nowrap text-[16px] font-extrabold leading-tight tabular-nums text-transparent">
                        Freed {formatMb(toast.freedMb)}
                      </div>
                      <div className="whitespace-nowrap text-[11px] text-slate-400 tabular-nums">
                        {toast.closedCount} app{toast.closedCount === 1 ? '' : 's'} closed · {toast.trimmed} trimmed
                        {sessionFreedMb > toast.freedMb ? ` · ${formatMb(sessionFreedMb)} this session` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss"
                      onClick={() => setToast(null)}
                      className="ml-1 flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </main>
        )}
      </div>

      <style>{`
        @keyframes rj-toast-in {
          0% { opacity: 0; transform: translate(-50%, -14px) scale(0.96); }
          100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          [role="status"] { animation: none !important; }
        }
      `}</style>
    </div>
  );
}

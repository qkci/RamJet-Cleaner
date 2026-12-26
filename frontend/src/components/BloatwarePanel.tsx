import { useMemo } from 'react';
import {
  Activity,
  Check,
  CheckCheck,
  Cloud,
  Download,
  Globe,
  Layers,
  Loader2,
  MonitorCog,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import { ALL_CATEGORIES, type BloatCategory, type ProcessInfo } from '../types';

export interface BloatwarePanelProps {
  processes: ProcessInfo[];
  activeCategory: BloatCategory | 'All';
  onCategoryChange: (c: BloatCategory | 'All') => void;
  onToggleProcess: (pid: number) => void;
  onSelectAll: (selected: boolean) => void;
  onRescan: () => void;
  onTrimSelected: () => void;
  isCleaning: boolean;
}

type CategoryFilter = BloatCategory | 'All';

const CATEGORY_ICON: Record<BloatCategory, typeof Activity> = {
  Telemetry: Activity,
  Updaters: Download,
  Browsers: Globe,
  OemBloat: MonitorCog,
  CloudSync: Cloud,
};

const CATEGORY_LABEL: Record<BloatCategory, string> = ALL_CATEGORIES.reduce(
  (acc, c) => {
    acc[c.id] = c.label;
    return acc;
  },
  {} as Record<BloatCategory, string>,
);

/** Short pill labels so the filter strip stays compact and wraps cleanly. */
const CATEGORY_SHORT: Record<BloatCategory, string> = {
  Telemetry: 'Telemetry',
  Updaters: 'Updaters',
  Browsers: 'Browsers',
  OemBloat: 'OEM Bloat',
  CloudSync: 'Cloud Sync',
};

function safeMb(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function formatMb(mb: number): string {
  const v = safeMb(mb);
  if (v >= 1024) return `${(v / 1024).toFixed(2)} GB`;
  return `${Math.round(v)} MB`;
}

function sumMb(list: ProcessInfo[]): number {
  return list.reduce((sum, p) => sum + safeMb(p.memory_mb), 0);
}

export function BloatwarePanel({
  processes,
  activeCategory,
  onCategoryChange,
  onToggleProcess,
  onSelectAll,
  onRescan,
  onTrimSelected,
  isCleaning,
}: BloatwarePanelProps) {
  const totalMb = useMemo(() => sumMb(processes), [processes]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<BloatCategory, number>();
    for (const p of processes) {
      if (p.category) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    return counts;
  }, [processes]);

  const visible = useMemo(() => {
    const list =
      activeCategory === 'All' ? processes : processes.filter((p) => p.category === activeCategory);
    return [...list].sort((a, b) => safeMb(b.memory_mb) - safeMb(a.memory_mb));
  }, [processes, activeCategory]);

  const selected = useMemo(() => processes.filter((p) => p.selected), [processes]);
  const selectedMb = useMemo(() => sumMb(selected), [selected]);
  const allSelected = processes.length > 0 && selected.length === processes.length;
  const noneSelected = selected.length === 0;
  const trimDisabled = isCleaning || noneSelected;

  const filters: { id: CategoryFilter; label: string; title: string; count: number }[] = [
    { id: 'All', label: 'All', title: 'All detected background processes', count: processes.length },
    ...ALL_CATEGORIES.map((c) => ({
      id: c.id as CategoryFilter,
      label: CATEGORY_SHORT[c.id] ?? c.label,
      title: `${c.label} — ${c.desc}`,
      count: categoryCounts.get(c.id) ?? 0,
    })),
  ];

  return (
    <section
      aria-label="Detected bloatware"
      className="relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-violet-400/15 bg-[#080A14]/75 shadow-[0_10px_36px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-xl"
    >
      {/* Faint cosmic glow in the top-left corner of the card */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-16 -top-20 h-48 w-56 rounded-full bg-violet-600/15 blur-3xl"
      />

      {/* Header */}
      <div className="relative flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-violet-400/10 px-3.5 pb-2.5 pt-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-violet-400/30 bg-gradient-to-br from-violet-500/25 to-[#22D3EE]/15 text-violet-200 shadow-[0_0_14px_rgba(139,92,246,0.28)]">
            <ShieldAlert className="h-4 w-4" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-[14px] font-bold tracking-tight text-slate-50">Detected Bloatware</h2>
              <span className="shrink-0 rounded-full border border-violet-400/20 bg-violet-400/[0.10] px-2 py-[1px] font-mono text-[11px] font-semibold tabular-nums text-violet-200">
                {processes.length}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-500">Background apps safe to trim or close</p>
          </div>
        </div>

        <div
          title="Total memory held by detected background processes"
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-amber/30 bg-amber/10 px-2.5 py-1 text-amber shadow-[0_0_16px_rgba(255,176,32,0.12)]"
        >
          <Layers className="h-3.5 w-3.5" strokeWidth={2.2} />
          <span className="font-mono text-[12px] font-bold tabular-nums">{(totalMb / 1024).toFixed(2)} GB</span>
          <span className="text-[11px] font-medium text-amber/75">held</span>
        </div>
      </div>

      {/* Category filter pills — wrap instead of clipping */}
      <div
        role="tablist"
        aria-label="Filter by category"
        className="relative flex min-w-0 shrink-0 flex-wrap gap-1.5 px-3.5 py-2.5"
      >
        {filters.map((f) => {
          const active = activeCategory === f.id;
          const Icon = f.id === 'All' ? ScanSearch : CATEGORY_ICON[f.id];
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={f.title}
              onClick={() => onCategoryChange(f.id)}
              className={[
                'group flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all duration-200',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60',
                active
                  ? 'border-violet-300/40 bg-gradient-to-r from-violet-500/30 via-fuchsia-500/15 to-[#22D3EE]/25 text-white shadow-[0_0_14px_rgba(139,92,246,0.30),inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'border-violet-400/10 bg-[#0B0D1A]/70 text-slate-400 hover:-translate-y-px hover:border-violet-400/30 hover:bg-violet-400/[0.08] hover:text-slate-200',
              ].join(' ')}
            >
              <Icon
                className={[
                  'h-3 w-3 shrink-0',
                  active ? 'text-[#67E8F9]' : 'text-slate-500 group-hover:text-slate-300',
                ].join(' ')}
                strokeWidth={2.2}
              />
              <span className="truncate">{f.label}</span>
              <span
                className={[
                  'shrink-0 rounded-full px-1.5 font-mono text-[10px] font-bold tabular-nums',
                  active ? 'bg-[#22D3EE]/20 text-[#A5F3FC]' : 'bg-white/[0.06] text-slate-500',
                ].join(' ')}
              >
                {f.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Process list */}
      <div className="relative min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-2">
        {visible.length === 0 ? (
          <div className="flex h-full min-h-[140px] min-w-0 flex-col items-center justify-center gap-2 px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-400/25 bg-gradient-to-br from-violet-500/15 to-[#22D3EE]/10 text-violet-200 shadow-[0_0_18px_rgba(139,92,246,0.25)]">
              <Sparkles className="h-5 w-5" strokeWidth={2} />
            </div>
            <p className="text-[13px] font-semibold text-slate-200">
              {processes.length === 0 ? 'No bloatware detected' : 'Nothing in this category'}
            </p>
            <p className="max-w-[260px] text-[11.5px] leading-relaxed text-slate-500">
              {processes.length === 0
                ? 'Your background processes look clean. Hit Rescan to check again.'
                : 'No running processes match this filter right now.'}
            </p>
          </div>
        ) : (
          <ul className="flex min-w-0 flex-col gap-1.5">
            {visible.map((proc) => {
              const Icon = proc.category ? CATEGORY_ICON[proc.category] : Layers;
              const categoryText = proc.category ? CATEGORY_LABEL[proc.category] ?? proc.category : 'Background Process';
              return (
                <li key={proc.pid} className="min-w-0">
                  <div
                    role="checkbox"
                    aria-checked={proc.selected}
                    aria-disabled={isCleaning}
                    tabIndex={isCleaning ? -1 : 0}
                    onClick={() => {
                      if (!isCleaning) onToggleProcess(proc.pid);
                    }}
                    onKeyDown={(e) => {
                      if (isCleaning) return;
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        onToggleProcess(proc.pid);
                      }
                    }}
                    className={[
                      'group flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border px-2.5 py-2 transition-all duration-200 ease-out',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60',
                      isCleaning ? 'cursor-default opacity-70' : 'cursor-pointer hover:-translate-y-[1px]',
                      proc.selected
                        ? 'border-violet-400/30 bg-gradient-to-r from-violet-500/[0.12] to-[#22D3EE]/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:border-violet-300/45 hover:from-violet-500/[0.16] hover:shadow-[0_6px_18px_rgba(0,0,0,0.35)]'
                        : 'border-violet-400/[0.08] bg-white/[0.02] hover:border-violet-400/25 hover:bg-violet-400/[0.05] hover:shadow-[0_6px_18px_rgba(0,0,0,0.35)]',
                    ].join(' ')}
                  >
                    {/* Left: checkbox + icon + truncating text stack */}
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      {/* Custom animated cosmic checkbox */}
                      <span
                        aria-hidden
                        className={[
                          'relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border transition-all duration-200',
                          proc.selected
                            ? 'border-transparent bg-gradient-to-br from-violet-500 via-fuchsia-500 to-[#22D3EE] shadow-[0_0_10px_rgba(139,92,246,0.55)]'
                            : 'border-slate-500/50 bg-[#05060D] group-hover:border-violet-400/70',
                        ].join(' ')}
                      >
                        <Check
                          className={[
                            'h-3 w-3 text-white transition-all duration-200 ease-out',
                            proc.selected ? 'scale-100 opacity-100' : 'scale-50 opacity-0',
                          ].join(' ')}
                          strokeWidth={3.4}
                        />
                      </span>

                      <span
                        aria-hidden
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-400/10 bg-violet-400/[0.05] text-slate-400"
                      >
                        <Icon className="h-3.5 w-3.5" strokeWidth={2.1} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p
                          className={[
                            'truncate text-[12.5px] font-semibold transition-colors',
                            proc.selected ? 'text-slate-50' : 'text-slate-300',
                          ].join(' ')}
                          title={`${proc.name} (PID ${proc.pid})`}
                        >
                          {proc.name}
                        </p>
                        <p
                          className="truncate text-[11px] text-slate-500"
                          title={`${categoryText} • PID ${proc.pid}`}
                        >
                          {categoryText}
                          <span aria-hidden className="px-1 text-slate-700">
                            •
                          </span>
                          <span className="font-mono tabular-nums">PID {proc.pid}</span>
                        </p>
                      </div>
                    </div>

                    {/* Right: memory readout + Active pill — never shrinks, always visible */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="whitespace-nowrap font-mono text-[12.5px] font-bold tabular-nums text-slate-100">
                        {formatMb(proc.memory_mb)}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#22D3EE]/20 bg-[#22D3EE]/[0.08] px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#67E8F9]/90">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#67E8F9] shadow-[0_0_6px_rgba(103,232,249,0.8)]" />
                        Active
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom action bar */}
      <div className="relative min-w-0 shrink-0 border-t border-violet-400/10 bg-black/20 px-2.5 pb-2.5 pt-2">
        <div className="mb-2 flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectAll(true)}
              disabled={isCleaning || processes.length === 0 || allSelected}
              className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[11.5px] font-semibold text-slate-300 transition-colors hover:bg-violet-400/[0.10] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <CheckCheck className="h-3.5 w-3.5 text-violet-300" strokeWidth={2.2} />
              Select all
            </button>
            <span aria-hidden className="h-3.5 w-px shrink-0 bg-violet-400/15" />
            <button
              type="button"
              onClick={() => onSelectAll(false)}
              disabled={isCleaning || noneSelected}
              className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[11.5px] font-semibold text-slate-300 transition-colors hover:bg-violet-400/[0.10] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <Square className="h-3.5 w-3.5 text-slate-400" strokeWidth={2.2} />
              Select none
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden whitespace-nowrap font-mono text-[11px] tabular-nums text-slate-500 xl:inline">
              {selected.length}/{processes.length} selected
            </span>
            <button
              type="button"
              onClick={onRescan}
              disabled={isCleaning}
              title="Rescan background processes"
              className="flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-violet-400/15 bg-[#0B0D1A]/70 px-2.5 text-[11.5px] font-semibold text-slate-300 transition-all hover:border-[#22D3EE]/35 hover:bg-[#22D3EE]/[0.08] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={['h-3.5 w-3.5 text-[#67E8F9]', isCleaning ? 'animate-spin' : ''].join(' ')}
                strokeWidth={2.2}
              />
              Rescan
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onTrimSelected}
          disabled={trimDisabled}
          className={[
            'btn-clean-glow flex h-11 w-full min-w-0 items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-500/80 to-[#06B6D4] px-3 text-[13.5px] tracking-tight',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05060D]',
            'disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none disabled:hover:translate-y-0 disabled:hover:brightness-100',
            trimDisabled ? '[&::after]:hidden' : '',
          ].join(' ')}
        >
          {isCleaning ? (
            <>
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" strokeWidth={2.6} />
              <span className="truncate">Trimming...</span>
            </>
          ) : noneSelected ? (
            <>
              <XCircle className="h-4 w-4 shrink-0" strokeWidth={2.4} />
              <span className="truncate">Select processes to trim</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2.6} />
              <span className="truncate">Trim &amp; Close Selected</span>
              <span className="shrink-0 rounded-full bg-[#05060D]/25 px-2 py-[1px] font-mono text-[11.5px] font-bold tabular-nums">
                {selected.length} · {formatMb(selectedMb)}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}

export default BloatwarePanel;

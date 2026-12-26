import { useId } from 'react';
import type { ReactNode } from 'react';
import {
  Activity,
  Cloud,
  Download,
  Gamepad2,
  Gauge,
  Globe,
  Layers,
  MonitorCog,
  RotateCcw,
  Scissors,
  Settings2,
  ShieldCheck,
  Sparkles,
  Timer,
  Zap,
} from 'lucide-react';
import { ALL_CATEGORIES, type AppConfig, type BloatCategory } from '../types';

export interface SettingsModalProps {
  config: AppConfig;
  onChange: (c: AppConfig) => void;
  onReset: () => void;
}

const THRESHOLD_MIN = 65;
const THRESHOLD_MAX = 95;

const CATEGORY_ICON: Record<BloatCategory, typeof Activity> = {
  Telemetry: Activity,
  Updaters: Download,
  Browsers: Globe,
  OemBloat: MonitorCog,
  CloudSync: Cloud,
};

function clampThreshold(value: number): number {
  if (!Number.isFinite(value)) return 80;
  return Math.min(THRESHOLD_MAX, Math.max(THRESHOLD_MIN, Math.round(value)));
}

/* ------------------------------------------------------------------ */
/* Animated pill switch                                                */
/* ------------------------------------------------------------------ */

interface PillSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}

function PillSwitch({ checked, onChange, label, disabled = false }: PillSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-all duration-300 ease-out',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#030308]',
        checked
          ? 'border-[#A78BFA]/60 bg-gradient-to-r from-[#8B5CF6] via-[#6366F1] to-[#22D3EE] shadow-[0_0_16px_rgba(139,92,246,0.5),0_0_8px_rgba(34,211,238,0.3),inset_0_1px_0_rgba(255,255,255,0.35)]'
          : 'border-[#8B5CF6]/15 bg-black/60 shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)] hover:border-[#22D3EE]/25 hover:bg-black/50',
        disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer',
      ].join(' ')}
    >
      <span
        aria-hidden
        className={[
          'absolute left-[3px] top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full transition-transform duration-300',
          'ease-[cubic-bezier(0.34,1.56,0.64,1)]',
          checked
            ? 'translate-x-[20px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.55)]'
            : 'translate-x-0 bg-slate-300 shadow-[0_1px_3px_rgba(0,0,0,0.5)]',
        ].join(' ')}
      />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Layout helpers                                                      */
/* ------------------------------------------------------------------ */

interface SectionCardProps {
  icon: ReactNode;
  title: string;
  subtitle: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

function SectionCard({ icon, title, subtitle, aside, children, className = '' }: SectionCardProps) {
  return (
    <section className={`flex flex-col rounded-2xl border border-[#8B5CF6]/20 bg-[#070712]/80 p-5 shadow-[0_10px_36px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-xl ${className}`}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-gradient-to-br from-[#8B5CF6]/20 to-[#22D3EE]/10 text-[#C4B5FD] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            {icon}
          </div>
          <div>
            <h3 className="text-[14px] font-semibold tracking-tight text-slate-50">{title}</h3>
            <p className="text-[11.5px] text-slate-400">{subtitle}</p>
          </div>
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

interface ToggleRowProps {
  icon: ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ icon, title, description, checked, onChange }: ToggleRowProps) {
  return (
    <div
      className={[
        'flex items-center justify-between gap-4 rounded-xl border px-3.5 py-3 transition-colors duration-300',
        checked
          ? 'border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
          : 'border-[#8B5CF6]/10 bg-black/60 hover:border-[#22D3EE]/20 hover:bg-black/50',
      ].join(' ')}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={[
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-300',
            checked ? 'border-[#8B5CF6]/25 bg-[#8B5CF6]/10 text-[#C4B5FD]' : 'border-[#8B5CF6]/10 bg-black/60 text-slate-400',
          ].join(' ')}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-slate-100">{title}</div>
          <div className="truncate text-[11.5px] text-slate-400">{description}</div>
        </div>
      </div>
      <PillSwitch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Settings view                                                       */
/* ------------------------------------------------------------------ */

export function SettingsModal({ config, onChange, onReset }: SettingsModalProps) {
  const sliderId = useId();
  const threshold = clampThreshold(config.auto_clean_threshold);
  const fillPct = ((threshold - THRESHOLD_MIN) / (THRESHOLD_MAX - THRESHOLD_MIN)) * 100;
  const enabledCount = ALL_CATEGORIES.filter((c) => config.enabled_categories.includes(c.id)).length;

  const patch = (partial: Partial<AppConfig>) => onChange({ ...config, ...partial });

  const toggleCategory = (id: BloatCategory) => {
    const on = config.enabled_categories.includes(id);
    const next = on
      ? config.enabled_categories.filter((c) => c !== id)
      : ALL_CATEGORIES.map((c) => c.id).filter((c) => c === id || config.enabled_categories.includes(c));
    patch({ enabled_categories: next });
  };

  const setAllCategories = (on: boolean) => {
    patch({ enabled_categories: on ? ALL_CATEGORIES.map((c) => c.id) : [] });
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto pr-1">
      {/* Page header */}
      <div className="flex shrink-0 items-end justify-between gap-4 px-1">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] via-[#6366F1] to-[#22D3EE] text-white shadow-[0_0_22px_rgba(139,92,246,0.5),0_0_10px_rgba(34,211,238,0.35)]">
            <Settings2 className="h-5 w-5" strokeWidth={2.4} />
          </div>
          <div>
            <h2 className="text-[20px] font-bold leading-tight tracking-tight text-slate-50">Settings</h2>
            <p className="text-[12px] text-slate-400">Tune how RAMJet Pro cleans, protects, and detects background bloat.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="group inline-flex items-center gap-2 rounded-xl border border-[#8B5CF6]/20 bg-black/60 px-3.5 py-2 text-[12.5px] font-semibold text-slate-200 transition-all duration-200 hover:border-[#8B5CF6]/50 hover:bg-[#8B5CF6]/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/50"
        >
          <RotateCcw className="h-3.5 w-3.5 transition-transform duration-500 group-hover:-rotate-180" strokeWidth={2.4} />
          Restore Defaults
        </button>
      </div>

      <div className="grid min-h-0 shrink-0 grid-cols-[1.05fr_0.95fr] gap-4">
        {/* Cleaning behaviour */}
        <SectionCard
          icon={<Sparkles className="h-[18px] w-[18px]" strokeWidth={2.3} />}
          title="Cleaning"
          subtitle="What happens when memory is reclaimed"
        >
          <div className="flex flex-col gap-2.5">
            <ToggleRow
              icon={<Scissors className="h-4 w-4" strokeWidth={2.3} />}
              title="Trim Working Sets"
              description="Release idle pages from running processes back to Windows"
              checked={config.trim_working_sets}
              onChange={(v) => patch({ trim_working_sets: v })}
            />
            <ToggleRow
              icon={<Gamepad2 className="h-4 w-4" strokeWidth={2.3} />}
              title="Protect Gaming & Voice Apps"
              description="Keep Steam, Discord, OBS, GPU drivers and games safe"
              checked={config.protect_gaming_apps}
              onChange={(v) => patch({ protect_gaming_apps: v })}
            />
            <ToggleRow
              icon={<Timer className="h-4 w-4" strokeWidth={2.3} />}
              title="Auto-Clean"
              description={`Automatically clean when RAM usage passes ${threshold}%`}
              checked={config.auto_clean_enabled}
              onChange={(v) => patch({ auto_clean_enabled: v })}
            />
          </div>

          {/* Threshold slider */}
          <div
            className={[
              'mt-3 rounded-xl border px-3.5 pb-3.5 pt-3 transition-opacity duration-300',
              config.auto_clean_enabled
                ? 'border-[#22D3EE]/25 bg-black/60 opacity-100 shadow-[0_0_18px_rgba(34,211,238,0.08),inset_0_1px_0_rgba(255,255,255,0.04)]'
                : 'border-[#8B5CF6]/10 bg-black/60 opacity-60',
            ].join(' ')}
          >
            <div className="mb-3 flex items-center justify-between">
              <label htmlFor={sliderId} className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-100">
                <Gauge className="h-4 w-4 text-[#22D3EE]" strokeWidth={2.3} />
                Auto-Clean Threshold
              </label>
              <span className="rounded-full border border-[#22D3EE]/35 bg-gradient-to-r from-[#8B5CF6]/25 to-[#22D3EE]/15 px-2.5 py-[2px] font-mono text-[12px] font-bold tabular-nums text-[#A5F3FC] shadow-[0_0_12px_rgba(34,211,238,0.22)]">
                {threshold}%
              </span>
            </div>
            <div className="relative">
              {/* Violet-cyan fill under the native track */}
              <div
                aria-hidden
                className="pointer-events-none absolute left-0 top-1/2 h-[6px] -translate-y-1/2 rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#6366F1] to-[#22D3EE] shadow-[0_0_12px_rgba(139,92,246,0.5),0_0_6px_rgba(34,211,238,0.35)] transition-[width] duration-150"
                style={{ width: `calc(${fillPct}% + ${8 - (fillPct / 100) * 16}px)` }}
              />
              <input
                id={sliderId}
                type="range"
                min={THRESHOLD_MIN}
                max={THRESHOLD_MAX}
                step={1}
                value={threshold}
                disabled={!config.auto_clean_enabled}
                onChange={(e) => patch({ auto_clean_threshold: clampThreshold(Number(e.target.value)) })}
                aria-valuemin={THRESHOLD_MIN}
                aria-valuemax={THRESHOLD_MAX}
                aria-valuenow={threshold}
                aria-valuetext={`${threshold} percent`}
                className="relative z-10 block disabled:cursor-not-allowed"
                style={{ background: 'transparent' }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[10.5px] font-medium tabular-nums text-slate-500">
              <span>{THRESHOLD_MIN}%</span>
              <span>80%</span>
              <span>{THRESHOLD_MAX}%</span>
            </div>
          </div>
        </SectionCard>

        {/* Detection categories */}
        <SectionCard
          icon={<Layers className="h-[18px] w-[18px]" strokeWidth={2.3} />}
          title="Bloatware Categories"
          subtitle="Choose which background apps are detected"
          aside={
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-[#8B5CF6]/25 bg-[#8B5CF6]/10 px-2 py-[2px] text-[10.5px] font-semibold tabular-nums text-[#C4B5FD]">
                {enabledCount}/{ALL_CATEGORIES.length} on
              </span>
              <button
                type="button"
                onClick={() => setAllCategories(enabledCount !== ALL_CATEGORIES.length)}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#22D3EE] transition-colors hover:bg-[#22D3EE]/10"
              >
                {enabledCount === ALL_CATEGORIES.length ? 'None' : 'All'}
              </button>
            </div>
          }
        >
          <div className="flex flex-col gap-2">
            {ALL_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICON[cat.id];
              const on = config.enabled_categories.includes(cat.id);
              return (
                <div
                  key={cat.id}
                  className={[
                    'flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-300',
                    on
                      ? 'border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                      : 'border-[#8B5CF6]/10 bg-black/60 hover:border-[#22D3EE]/20 hover:bg-black/50',
                  ].join(' ')}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={[
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-300',
                        on ? 'border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#22D3EE]' : 'border-[#8B5CF6]/10 bg-black/60 text-slate-500',
                      ].join(' ')}
                    >
                      <Icon className="h-4 w-4" strokeWidth={2.3} />
                    </div>
                    <div className="min-w-0">
                      <div className={`text-[12.5px] font-semibold ${on ? 'text-slate-100' : 'text-slate-400'}`}>{cat.label}</div>
                      <div className="truncate text-[11px] text-slate-500" title={cat.desc}>
                        {cat.desc}
                      </div>
                    </div>
                  </div>
                  <PillSwitch checked={on} onChange={() => toggleCategory(cat.id)} label={cat.label} />
                </div>
              );
            })}
          </div>
        </SectionCard>
      </div>

      {/* Footer note */}
      <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-[#22D3EE]/15 bg-[#070712]/80 px-4 py-3 shadow-[0_10px_36px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-xl">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/25 bg-[#22D3EE]/10 text-[#22D3EE]">
          <ShieldCheck className="h-4 w-4" strokeWidth={2.3} />
        </div>
        <p className="text-[11.5px] leading-relaxed text-slate-400">
          Changes apply instantly and are remembered on this PC. RAMJet Pro only trims memory and closes the background
          processes you select — it never touches system-critical Windows services.
        </p>
        <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#22D3EE]/25 bg-black/60 px-2.5 py-1 text-[10.5px] font-semibold text-slate-300">
          <Zap className="h-3 w-3 text-[#22D3EE]" strokeWidth={2.6} fill="currentColor" />
          RAMJet Pro
        </span>
      </div>
    </div>
  );
}

export default SettingsModal;

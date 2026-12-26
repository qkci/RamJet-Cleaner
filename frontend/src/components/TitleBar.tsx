import type { MouseEvent } from 'react';
import { LayoutDashboard, Minus, Settings, Sparkles, X } from 'lucide-react';
import { windowClose, windowDrag, windowMinimize } from '../bridge';

export type TitleBarTab = 'overview' | 'settings';

export interface TitleBarProps {
  activeTab: TitleBarTab;
  onTabChange: (t: TitleBarTab) => void;
  usagePercent: number;
}

const TABS: { id: TitleBarTab; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

/** Tiny static star specks scattered across the titlebar glass. */
const STARFIELD =
  'radial-gradient(1px 1px at 12% 30%, rgba(255,255,255,0.55) 50%, transparent 51%),' +
  'radial-gradient(1px 1px at 27% 72%, rgba(196,181,253,0.55) 50%, transparent 51%),' +
  'radial-gradient(1px 1px at 41% 22%, rgba(255,255,255,0.40) 50%, transparent 51%),' +
  'radial-gradient(1.2px 1.2px at 56% 64%, rgba(103,232,249,0.55) 50%, transparent 51%),' +
  'radial-gradient(1px 1px at 68% 28%, rgba(255,255,255,0.45) 50%, transparent 51%),' +
  'radial-gradient(1px 1px at 79% 70%, rgba(196,181,253,0.50) 50%, transparent 51%),' +
  'radial-gradient(1.2px 1.2px at 90% 36%, rgba(255,255,255,0.50) 50%, transparent 51%)';

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function usageTone(percent: number): { dot: string; text: string; glow: string } {
  if (percent > 80) {
    return { dot: 'bg-coral', text: 'text-coral', glow: '0 0 8px rgba(255, 77, 106, 0.85)' };
  }
  if (percent >= 60) {
    return { dot: 'bg-amber', text: 'text-amber', glow: '0 0 8px rgba(255, 176, 32, 0.8)' };
  }
  return { dot: 'bg-cyan', text: 'text-cyan', glow: '0 0 8px rgba(0, 212, 255, 0.8)' };
}

/** Stops a mousedown on an interactive control from starting a native window drag. */
function stopDrag(e: MouseEvent<HTMLElement>): void {
  e.stopPropagation();
}

export function TitleBar({ activeTab, onTabChange, usagePercent }: TitleBarProps) {
  const percent = clampPercent(usagePercent);
  const tone = usageTone(percent);

  const handleDragStart = (e: MouseEvent<HTMLElement>) => {
    // Only the primary button drags; ignore right/middle clicks.
    if (e.button !== 0) return;
    windowDrag();
  };

  return (
    <header
      onMouseDown={handleDragStart}
      className="relative z-30 flex h-12 w-full min-w-0 shrink-0 select-none items-center gap-3 overflow-hidden border-b border-violet-400/15 bg-[#05060D]/80 pl-3.5 pr-0 backdrop-blur-xl"
    >
      {/* Starfield + faint cosmic nebula wash */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-80"
        style={{ backgroundImage: STARFIELD }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(124,58,237,0.14) 0%, rgba(59,130,246,0.05) 45%, rgba(6,182,212,0.10) 100%)',
        }}
      />
      {/* Hairline violet-cyan accent along the very top edge */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/50 to-transparent"
      />

      {/* Brand */}
      <div className="relative flex min-w-0 shrink-0 items-center gap-2.5">
        <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-br from-violet-500 via-fuchsia-500 to-[#22D3EE] shadow-[0_0_18px_rgba(139,92,246,0.55),0_0_8px_rgba(34,211,238,0.45)] ring-1 ring-white/25">
          <Sparkles className="h-4 w-4 text-white drop-shadow-[0_0_4px_rgba(255,255,255,0.6)]" strokeWidth={2.4} />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[9px] bg-gradient-to-b from-white/35 to-transparent opacity-60"
          />
        </div>
        <span className="whitespace-nowrap text-[14px] font-bold tracking-tight text-slate-50">
          RAM
          <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-[#67E8F9] bg-clip-text text-transparent">
            Jet
          </span>
        </span>
        <span className="shrink-0 rounded-full border border-violet-400/30 bg-gradient-to-r from-violet-500/20 to-[#22D3EE]/15 px-2 py-[2px] text-[10px] font-semibold uppercase tracking-[0.14em] text-violet-200 shadow-[0_0_10px_rgba(139,92,246,0.25),inset_0_1px_0_rgba(255,255,255,0.08)]">
          Admin
        </span>
        <span className="shrink-0 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-[2px] text-[11px] font-medium text-slate-400">
          made by{' '}
          <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-[#67E8F9] bg-clip-text font-semibold text-transparent">
            @du2z
          </span>
        </span>
      </div>

      {/* Segmented tab switcher */}
      <nav
        role="tablist"
        aria-label="Main sections"
        onMouseDown={stopDrag}
        className="relative ml-3 flex shrink-0 items-center gap-0.5 rounded-xl border border-violet-400/15 bg-[#080A14]/70 p-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
      >
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onMouseDown={stopDrag}
              onClick={() => onTabChange(id)}
              className={[
                'relative flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[12px] font-semibold transition-all duration-200 ease-out',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60',
                active
                  ? 'bg-gradient-to-r from-violet-500/30 via-fuchsia-500/15 to-[#22D3EE]/25 text-white shadow-[0_0_14px_rgba(139,92,246,0.30),inset_0_1px_0_rgba(255,255,255,0.12)] ring-1 ring-violet-300/25'
                  : 'text-slate-400 hover:bg-violet-400/[0.08] hover:text-slate-200',
              ].join(' ')}
            >
              <Icon
                className={['h-3.5 w-3.5 transition-colors', active ? 'text-[#67E8F9]' : 'text-slate-500'].join(' ')}
                strokeWidth={2.2}
              />
              {label}
              {active && (
                <span
                  aria-hidden
                  className="absolute inset-x-3 -bottom-[3px] h-[2px] rounded-full bg-gradient-to-r from-violet-400 to-[#67E8F9] shadow-[0_0_8px_rgba(139,92,246,0.8)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Flexible drag spacer */}
      <div className="h-full min-w-0 flex-1" aria-hidden />

      {/* Live RAM status pill */}
      <div
        onMouseDown={stopDrag}
        title={`Physical memory in use: ${percent.toFixed(1)}%`}
        className="relative flex h-7 shrink-0 items-center gap-2 rounded-full border border-violet-400/20 bg-[#080A14]/70 pl-2.5 pr-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
      >
        <span className="relative flex h-2 w-2">
          <span
            aria-hidden
            className={['absolute inline-flex h-full w-full animate-ping rounded-full opacity-50', tone.dot].join(' ')}
          />
          <span
            className={['relative inline-flex h-2 w-2 rounded-full', tone.dot].join(' ')}
            style={{ boxShadow: tone.glow }}
          />
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">RAM</span>
        <span className={['font-mono text-[12px] font-bold tabular-nums', tone.text].join(' ')}>
          {Math.round(percent)}%
        </span>
      </div>

      {/* Windows caption buttons */}
      <div onMouseDown={stopDrag} className="relative ml-1 flex h-full shrink-0 items-stretch">
        <button
          type="button"
          aria-label="Minimize"
          title="Minimize"
          onMouseDown={stopDrag}
          onClick={() => windowMinimize()}
          className="flex h-full w-[46px] items-center justify-center text-slate-400 transition-colors duration-150 hover:bg-violet-400/[0.12] hover:text-white focus:outline-none focus-visible:bg-violet-400/[0.12] active:bg-violet-400/[0.08]"
        >
          <Minus className="h-4 w-4" strokeWidth={1.8} />
        </button>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onMouseDown={stopDrag}
          onClick={() => windowClose()}
          className="group flex h-full w-[46px] items-center justify-center text-slate-400 transition-colors duration-150 hover:bg-[#E81123] hover:text-white focus:outline-none focus-visible:bg-[#E81123] focus-visible:text-white active:bg-[#C50F1F]"
        >
          <X className="h-4 w-4" strokeWidth={1.8} />
        </button>
      </div>
    </header>
  );
}

export default TitleBar;

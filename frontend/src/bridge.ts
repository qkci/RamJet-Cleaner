import type { BloatCategory, CleanReport, HostEvent, MemoryStats, ProcessInfo } from './types';

declare global {
  interface Window {
    ipc?: {
      postMessage: (message: string) => void;
    };
    __RAMJET_EVENT__?: (event: HostEvent) => void;
  }
}

type EventListener = (ev: HostEvent) => void;

const listeners = new Set<EventListener>();

let mockStats: MemoryStats = {
  total_mb: 32768,
  used_mb: 21840,
  free_mb: 10928,
  usage_percent: 66.7,
};

let mockBloatware: ProcessInfo[] = [
  { pid: 4120, name: 'msedgewebview2.exe', memory_mb: 642, category: 'Browsers', selected: true },
  { pid: 5384, name: 'OneDrive.exe', memory_mb: 318, category: 'CloudSync', selected: true },
  { pid: 6012, name: 'ArmouryCrate.UserSessionHelper.exe', memory_mb: 284, category: 'OemBloat', selected: true },
  { pid: 7248, name: 'AdobeUpdateService.exe', memory_mb: 196, category: 'Updaters', selected: true },
  { pid: 8104, name: 'DiagTrack.exe', memory_mb: 154, category: 'Telemetry', selected: true },
  { pid: 9412, name: 'GoogleUpdate.exe', memory_mb: 112, category: 'Updaters', selected: true },
  { pid: 10288, name: 'CompatTelRunner.exe', memory_mb: 98, category: 'Telemetry', selected: true },
];

function emitToListeners(ev: HostEvent): void {
  listeners.forEach((cb) => {
    try {
      cb(ev);
    } catch {
      // Isolate listener errors so other subscribers still receive host events.
    }
  });
}

function installGlobalBridge(): void {
  if (typeof window === 'undefined') return;
  if (!window.__RAMJET_EVENT__) {
    window.__RAMJET_EVENT__ = (ev: HostEvent) => {
      emitToListeners(ev);
    };
  }
}

export function isNativeHost(): boolean {
  return typeof window !== 'undefined' && typeof window.ipc?.postMessage === 'function';
}

function formatTimestamp(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function handleMockCommand(payload: Record<string, unknown>): void {
  const cmd = String(payload.cmd ?? payload.type ?? payload.action ?? '');

  if (cmd === 'get_state' || cmd === 'refresh' || cmd === 'init' || cmd === 'poll') {
    const jitter = Math.round((Math.random() - 0.5) * 90);
    const used = Math.max(4096, Math.min(mockStats.total_mb - 2048, mockStats.used_mb + jitter));
    const free = mockStats.total_mb - used;
    mockStats = {
      total_mb: mockStats.total_mb,
      used_mb: used,
      free_mb: free,
      usage_percent: Number(((used / mockStats.total_mb) * 100).toFixed(1)),
    };
    setTimeout(() => {
      emitToListeners({
        type: 'state',
        stats: { ...mockStats },
        bloatware: mockBloatware.map((p) => ({ ...p })),
      });
    }, 30);
    return;
  }

  if (cmd === 'scan_bloatware' || cmd === 'get_bloatware') {
    setTimeout(() => {
      emitToListeners({
        type: 'bloatware',
        bloatware: mockBloatware.map((p) => ({ ...p })),
      });
    }, 40);
    return;
  }

  if (cmd === 'clean' || cmd === 'clean_now' || cmd === 'boost') {
    const enabledCategories = Array.isArray(payload.enabled_categories)
      ? (payload.enabled_categories as BloatCategory[])
      : null;
    const selectedPids = Array.isArray(payload.pids) ? new Set(payload.pids as number[]) : null;
    const trimWorkingSets = payload.trim_working_sets !== false;

    const toClose = mockBloatware.filter((proc) => {
      if (selectedPids) return selectedPids.has(proc.pid);
      if (enabledCategories && proc.category) {
        return proc.selected && enabledCategories.includes(proc.category);
      }
      return proc.selected;
    });

    const closedPidSet = new Set(toClose.map((p) => p.pid));
    const bloatFreedMb = toClose.reduce((sum, p) => sum + p.memory_mb, 0);
    const workingSetFreedMb = trimWorkingSets ? 2480 : 0;
    const beforeUsed = mockStats.used_mb;
    const totalFreed = Math.min(beforeUsed - 6144, bloatFreedMb + workingSetFreedMb);
    const afterUsed = Math.max(6144, beforeUsed - Math.max(0, totalFreed));
    const afterFree = mockStats.total_mb - afterUsed;

    mockBloatware = mockBloatware.filter((p) => !closedPidSet.has(p.pid));
    mockStats = {
      total_mb: mockStats.total_mb,
      used_mb: afterUsed,
      free_mb: afterFree,
      usage_percent: Number(((afterUsed / mockStats.total_mb) * 100).toFixed(1)),
    };

    const report: CleanReport = {
      before_used_mb: beforeUsed,
      after_used_mb: afterUsed,
      freed_mb: Math.max(0, beforeUsed - afterUsed),
      trimmed_processes: trimWorkingSets ? 54 : 0,
      closed_bloat_count: toClose.length,
      closed_names: toClose.map((p) => p.name),
      timestamp_label: formatTimestamp(),
    };

    setTimeout(() => {
      emitToListeners({
        type: 'clean_result',
        report,
        stats: { ...mockStats },
        bloatware: mockBloatware.map((p) => ({ ...p })),
      });
    }, 180);
  }
}

export function sendCommand(payload: Record<string, unknown>): void {
  if (isNativeHost()) {
    window.ipc!.postMessage(JSON.stringify(payload));
    return;
  }
  handleMockCommand(payload);
}

export function onHostEvent(cb: (ev: HostEvent) => void): () => void {
  installGlobalBridge();
  listeners.add(cb);

  if (!isNativeHost()) {
    setTimeout(() => {
      if (listeners.has(cb)) {
        cb({
          type: 'state',
          stats: { ...mockStats },
          bloatware: mockBloatware.map((p) => ({ ...p })),
        });
      }
    }, 20);
  }

  return () => {
    listeners.delete(cb);
  };
}

export function windowDrag(): void {
  sendCommand({ cmd: 'window_drag' });
}

export function windowMinimize(): void {
  sendCommand({ cmd: 'window_minimize' });
}

export function windowClose(): void {
  sendCommand({ cmd: 'window_close' });
}

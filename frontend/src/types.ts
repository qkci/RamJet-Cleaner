export type BloatCategory =
  | 'Telemetry'
  | 'Updaters'
  | 'Browsers'
  | 'OemBloat'
  | 'CloudSync';

export const ALL_CATEGORIES: { id: BloatCategory; label: string; desc: string }[] = [
  {
    id: 'Telemetry',
    label: 'Telemetry & Diagnostics',
    desc: 'Background diagnostics, crash reporters, and usage collectors',
  },
  {
    id: 'Updaters',
    label: 'Background Updaters',
    desc: 'Always-on software updaters and silent patch agents',
  },
  {
    id: 'Browsers',
    label: 'Idle Browser Helpers',
    desc: 'Dormant Chromium, Edge, and WebView helper processes',
  },
  {
    id: 'OemBloat',
    label: 'OEM & Vendor Bloat',
    desc: 'Pre-installed manufacturer utilities, RGB hubs, and tray bloat',
  },
  {
    id: 'CloudSync',
    label: 'Cloud Sync Agents',
    desc: 'Idle OneDrive, Dropbox, and cloud backup background syncers',
  },
];

export interface MemoryStats {
  total_mb: number;
  used_mb: number;
  free_mb: number;
  usage_percent: number;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  memory_mb: number;
  category: BloatCategory | null;
  selected: boolean;
}

export interface CleanReport {
  before_used_mb: number;
  after_used_mb: number;
  freed_mb: number;
  trimmed_processes: number;
  closed_bloat_count: number;
  closed_names: string[];
  timestamp_label: string;
}

export interface AppConfig {
  enabled_categories: BloatCategory[];
  trim_working_sets: boolean;
  auto_clean_enabled: boolean;
  auto_clean_threshold: number;
  protect_gaming_apps: boolean;
}

export type HostEvent =
  | { type: 'state'; stats: MemoryStats; bloatware: ProcessInfo[] }
  | {
      type: 'clean_result';
      report: CleanReport;
      stats: MemoryStats;
      bloatware: ProcessInfo[];
    }
  | { type: 'bloatware'; bloatware: ProcessInfo[] };

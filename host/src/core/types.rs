use serde::{Deserialize, Serialize};

/// Snapshot of physical memory, in megabytes.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryStats {
    pub total_mb: u64,
    pub used_mb: u64,
    pub free_mb: u64,
    pub usage_percent: f32,
}

/// Groups of background software the cleaner can offer to close.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum BloatCategory {
    Telemetry,
    Updaters,
    Browsers,
    OemBloat,
    CloudSync,
}

impl BloatCategory {
    pub fn label(&self) -> &'static str {
        match self {
            BloatCategory::Telemetry => "Telemetry",
            BloatCategory::Updaters => "Updaters",
            BloatCategory::Browsers => "Browsers",
            BloatCategory::OemBloat => "OEM Bloat",
            BloatCategory::CloudSync => "Cloud Sync",
        }
    }

    pub fn description(&self) -> &'static str {
        match self {
            BloatCategory::Telemetry => {
                "Diagnostic and usage-reporting services that stay resident in the background."
            }
            BloatCategory::Updaters => {
                "Update helpers that keep running after an install or update finishes."
            }
            BloatCategory::Browsers => {
                "Browser background processes and prelaunch helpers that hold onto RAM."
            }
            BloatCategory::OemBloat => {
                "Manufacturer utilities and preinstalled companion apps."
            }
            BloatCategory::CloudSync => {
                "Cloud storage sync clients that keep files and memory busy."
            }
        }
    }

    pub fn all() -> &'static [BloatCategory] {
        &[
            BloatCategory::Telemetry,
            BloatCategory::Updaters,
            BloatCategory::Browsers,
            BloatCategory::OemBloat,
            BloatCategory::CloudSync,
        ]
    }
}

/// One running process shown in the cleaner list.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub memory_mb: u64,
    pub category: Option<BloatCategory>,
    pub selected: bool,
}

/// Result of one clean pass.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CleanReport {
    pub before_used_mb: u64,
    pub after_used_mb: u64,
    pub freed_mb: u64,
    pub trimmed_processes: usize,
    pub closed_bloat_count: usize,
    pub closed_names: Vec<String>,
    pub timestamp_label: String,
}

/// Persisted user settings.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub enabled_categories: Vec<BloatCategory>,
    pub trim_working_sets: bool,
    pub auto_clean_enabled: bool,
    pub auto_clean_threshold: f32,
    pub protect_gaming_apps: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            enabled_categories: BloatCategory::all().to_vec(),
            trim_working_sets: true,
            auto_clean_enabled: false,
            auto_clean_threshold: 80.0,
            protect_gaming_apps: true,
        }
    }
}

//! Bloatware discovery and safe process closing for RAMJet.
//!
//! Safety model: a process is only ever offered for closing (and only ever
//! terminated) if its executable name is on the known-bloatware list AND is not
//! on the strict protection whitelist. The whitelist is re-checked immediately
//! before every `TerminateProcess` call, so a stale or tampered PID list can
//! never take down a critical Windows process or a core gaming/voice app.

use crate::core::types::{BloatCategory, ProcessInfo};

// ---------------------------------------------------------------------------
// Name lists
// ---------------------------------------------------------------------------

/// Windows critical processes plus core gaming/voice apps. Never closed.
const PROTECTED_PROCESSES: &[&str] = &[
    // Windows critical
    "system",
    "csrss.exe",
    "lsass.exe",
    "winlogon.exe",
    "wininit.exe",
    "services.exe",
    "smss.exe",
    "explorer.exe",
    "dwm.exe",
    "svchost.exe",
    "audiodg.exe",
    "taskmgr.exe",
    "ramjet.exe",
    "msedgewebview2.exe",
    // Core gaming / voice apps
    "steam.exe",
    "steamwebhelper.exe",
    "discord.exe",
    "obs64.exe",
    "nvcontainer.exe",
    "radeonsoftware.exe",
    "valorant.exe",
    "fortniteclient-win64-shipping.exe",
    "robloxplayerbeta.exe",
];

const TELEMETRY: &[&str] = &[
    "compattelrunner.exe",
    "diagtrack.exe",
    "searchapp.exe",
    "cortana.exe",
    "gamebar.exe",
    "gamebarpresencewriter.exe",
    "yourphone.exe",
    "phoneexperiencehost.exe",
    "widgets.exe",
];

const UPDATERS: &[&str] = &[
    "adobeupdater.exe",
    "adobearm.exe",
    "ccxprocess.exe",
    "googleupdate.exe",
    "jusched.exe",
    "epicwebhelper.exe",
    "originwebhelperservice.exe",
    "eaapp.exe",
    "riotclientservices.exe",
];

const BROWSERS: &[&str] = &["msedge.exe", "chrome.exe", "opera.exe"];

const OEM_BLOAT: &[&str] = &[
    "armourycrate.exe",
    "asus_framework.exe",
    "icue.exe",
    "razercentral.exe",
    "razerappengine.exe",
    "lghub_agent.exe",
    "nahimicservice.exe",
    "dellsupportassist.exe",
    "hpsupportassistant.exe",
];

const CLOUD_SYNC: &[&str] = &[
    "onedrive.exe",
    "dropbox.exe",
    "googledrivefs.exe",
    "icloudservices.exe",
];

// ---------------------------------------------------------------------------
// Name helpers
// ---------------------------------------------------------------------------

/// Normalizes a process name for comparison: trims whitespace, strips any
/// directory prefix (after `\` or `/`), and lowercases.
fn normalize_name(name: &str) -> String {
    let trimmed = name.trim().trim_matches('"');
    let base = trimmed
        .rsplit(|c| c == '\\' || c == '/')
        .next()
        .unwrap_or(trimmed);
    base.trim().to_lowercase()
}

/// Returns `true` if the process must never be closed by RAMJet.
pub fn is_protected_process(name: &str) -> bool {
    let normalized = normalize_name(name);
    if normalized.is_empty() {
        // Unknown / unreadable names are treated as protected (fail safe).
        return true;
    }
    PROTECTED_PROCESSES.iter().any(|p| *p == normalized)
}

/// Maps a process name to its bloatware category, or `None` if it is not
/// known bloatware or is protected.
pub fn classify_bloatware(name: &str) -> Option<BloatCategory> {
    if is_protected_process(name) {
        return None;
    }
    let normalized = normalize_name(name);
    let n = normalized.as_str();
    if TELEMETRY.contains(&n) {
        Some(BloatCategory::Telemetry)
    } else if UPDATERS.contains(&n) {
        Some(BloatCategory::Updaters)
    } else if BROWSERS.contains(&n) {
        Some(BloatCategory::Browsers)
    } else if OEM_BLOAT.contains(&n) {
        Some(BloatCategory::OemBloat)
    } else if CLOUD_SYNC.contains(&n) {
        Some(BloatCategory::CloudSync)
    } else {
        None
    }
}

/// Sorts by memory descending, then by name (case-insensitive) ascending.
fn sort_by_memory_desc(list: &mut [ProcessInfo]) {
    list.sort_by(|a, b| {
        b.memory_mb
            .cmp(&a.memory_mb)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.pid.cmp(&b.pid))
    });
}

// ---------------------------------------------------------------------------
// Scanning
// ---------------------------------------------------------------------------

/// Lists running bloatware processes whose category is enabled, sorted by
/// memory usage (descending).
pub fn scan_bloatware(enabled_categories: &[BloatCategory]) -> Vec<ProcessInfo> {
    #[cfg(windows)]
    {
        windows_impl::scan(enabled_categories)
    }
    #[cfg(not(windows))]
    {
        mock_scan(enabled_categories)
    }
}

/// Realistic mock list used for development and unit tests on non-Windows hosts.
#[cfg(not(windows))]
fn mock_scan(enabled_categories: &[BloatCategory]) -> Vec<ProcessInfo> {
    let mock: &[(&str, u32, u64)] = &[
        ("msedge.exe", 4812, 612),
        ("OneDrive.exe", 6120, 188),
        ("ArmouryCrate.exe", 7344, 241),
        ("Widgets.exe", 9012, 156),
        ("CCXProcess.exe", 5530, 97),
        ("iCUE.exe", 8204, 134),
    ];
    let mut out: Vec<ProcessInfo> = mock
        .iter()
        .filter_map(|&(name, pid, memory_mb)| {
            let category = classify_bloatware(name)?;
            if !enabled_categories.contains(&category) {
                return None;
            }
            Some(ProcessInfo {
                pid,
                name: name.to_string(),
                memory_mb,
                category: Some(category),
                selected: true,
            })
        })
        .collect();
    sort_by_memory_desc(&mut out);
    out
}

// ---------------------------------------------------------------------------
// Closing
// ---------------------------------------------------------------------------

/// Terminates the given PIDs after re-verifying each one is known bloatware
/// and not protected. Returns `(closed_count, closed_names)`.
pub fn close_bloatware_processes(pids: &[u32]) -> (usize, Vec<String>) {
    #[cfg(windows)]
    {
        windows_impl::close(pids)
    }
    #[cfg(not(windows))]
    {
        let names = if pids.is_empty() {
            Vec::new()
        } else {
            vec!["OneDrive.exe".to_string()]
        };
        (pids.len(), names)
    }
}

// ---------------------------------------------------------------------------
// Windows implementation
// ---------------------------------------------------------------------------

#[cfg(windows)]
mod windows_impl {
    use super::{classify_bloatware, is_protected_process, sort_by_memory_desc};
    use crate::core::types::{BloatCategory, ProcessInfo};

    use std::mem::{size_of, zeroed};

    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::ProcessStatus::{
        EnumProcesses, GetModuleBaseNameW, GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS,
    };
    use windows_sys::Win32::System::Threading::{
        OpenProcess, TerminateProcess, PROCESS_QUERY_INFORMATION, PROCESS_TERMINATE,
        PROCESS_VM_READ,
    };

    /// RAII guard that closes a process handle when dropped.
    struct HandleGuard(HANDLE);

    impl Drop for HandleGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    CloseHandle(self.0);
                }
            }
        }
    }

    fn open(pid: u32, access: u32) -> Option<HandleGuard> {
        let handle = unsafe { OpenProcess(access, 0, pid) };
        if handle.is_null() {
            None
        } else {
            Some(HandleGuard(handle))
        }
    }

    /// Enumerates all PIDs, growing the buffer until it is not completely filled.
    fn enumerate_pids() -> Vec<u32> {
        let mut capacity: usize = 1024;
        loop {
            let mut pids = vec![0u32; capacity];
            let mut needed: u32 = 0;
            let cb = (capacity * size_of::<u32>()) as u32;
            let ok = unsafe { EnumProcesses(pids.as_mut_ptr(), cb, &mut needed) };
            if ok == 0 {
                return Vec::new();
            }
            let count = needed as usize / size_of::<u32>();
            if count < capacity || capacity >= 1 << 20 {
                pids.truncate(count.min(capacity));
                return pids;
            }
            capacity *= 2;
        }
    }

    fn module_base_name(handle: HANDLE) -> Option<String> {
        let mut buf = [0u16; 260];
        let len = unsafe {
            GetModuleBaseNameW(
                handle,
                std::ptr::null_mut(),
                buf.as_mut_ptr(),
                buf.len() as u32,
            )
        };
        if len == 0 {
            return None;
        }
        let len = (len as usize).min(buf.len());
        let name = String::from_utf16_lossy(&buf[..len]);
        let name = name.trim_end_matches('\0').trim().to_string();
        if name.is_empty() {
            None
        } else {
            Some(name)
        }
    }

    fn working_set_mb(handle: HANDLE) -> u64 {
        let mut counters: PROCESS_MEMORY_COUNTERS = unsafe { zeroed() };
        counters.cb = size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
        let ok = unsafe { GetProcessMemoryInfo(handle, &mut counters, counters.cb) };
        if ok == 0 {
            0
        } else {
            (counters.WorkingSetSize as u64) / (1024 * 1024)
        }
    }

    pub(super) fn scan(enabled_categories: &[BloatCategory]) -> Vec<ProcessInfo> {
        let self_pid = std::process::id();
        let mut out = Vec::new();

        for pid in enumerate_pids() {
            if pid == 0 || pid == self_pid {
                continue;
            }
            let handle = match open(pid, PROCESS_QUERY_INFORMATION | PROCESS_VM_READ) {
                Some(h) => h,
                None => continue,
            };
            let name = match module_base_name(handle.0) {
                Some(n) => n,
                None => continue,
            };
            if is_protected_process(&name) {
                continue;
            }
            let category = match classify_bloatware(&name) {
                Some(c) if enabled_categories.contains(&c) => c,
                _ => continue,
            };
            let memory_mb = working_set_mb(handle.0);
            out.push(ProcessInfo {
                pid,
                name,
                memory_mb,
                category: Some(category),
                selected: true,
            });
        }

        sort_by_memory_desc(&mut out);
        out
    }

    pub(super) fn close(pids: &[u32]) -> (usize, Vec<String>) {
        let self_pid = std::process::id();
        let mut closed_count = 0usize;
        let mut closed_names = Vec::new();

        for &pid in pids {
            if pid == 0 || pid == 4 || pid == self_pid {
                continue;
            }
            let handle = match open(
                pid,
                PROCESS_TERMINATE | PROCESS_QUERY_INFORMATION | PROCESS_VM_READ,
            ) {
                Some(h) => h,
                None => continue,
            };
            let name = match module_base_name(handle.0) {
                Some(n) => n,
                None => continue,
            };
            // Re-verify right before terminating.
            if name.trim().is_empty()
                || is_protected_process(&name)
                || classify_bloatware(&name).is_none()
            {
                continue;
            }
            let ok = unsafe { TerminateProcess(handle.0, 0) };
            if ok != 0 {
                closed_count += 1;
                closed_names.push(name);
            }
        }

        (closed_count, closed_names)
    }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    const PROTECTED: &[&str] = &[
        "system",
        "csrss.exe",
        "lsass.exe",
        "winlogon.exe",
        "wininit.exe",
        "services.exe",
        "smss.exe",
        "explorer.exe",
        "dwm.exe",
        "svchost.exe",
        "audiodg.exe",
        "taskmgr.exe",
        "ramjet.exe",
        "steam.exe",
        "steamwebhelper.exe",
        "discord.exe",
        "obs64.exe",
        "nvcontainer.exe",
        "radeonsoftware.exe",
        "valorant.exe",
        "fortniteclient-win64-shipping.exe",
        "robloxplayerbeta.exe",
    ];

    #[test]
    fn protected_processes_are_protected_and_never_bloatware() {
        for &name in PROTECTED {
            assert!(is_protected_process(name), "{name} should be protected");
            assert_eq!(classify_bloatware(name), None, "{name} must not be bloatware");

            let upper = name.to_uppercase();
            assert!(is_protected_process(&upper), "{upper} should be protected");
            assert_eq!(classify_bloatware(&upper), None);

            let mixed: String = name
                .chars()
                .enumerate()
                .map(|(i, c)| {
                    if i % 2 == 0 {
                        c.to_ascii_uppercase()
                    } else {
                        c.to_ascii_lowercase()
                    }
                })
                .collect();
            assert!(is_protected_process(&mixed), "{mixed} should be protected");
            assert_eq!(classify_bloatware(&mixed), None);

            let padded = format!("  {name}  ");
            assert!(is_protected_process(&padded));

            let path = format!("C:\\Windows\\System32\\{name}");
            assert!(is_protected_process(&path), "{path} should be protected");
            assert_eq!(classify_bloatware(&path), None);
        }
    }

    #[test]
    fn empty_or_unknown_names_are_not_bloatware() {
        assert_eq!(classify_bloatware(""), None);
        assert_eq!(classify_bloatware("   "), None);
        assert_eq!(classify_bloatware("notepad.exe"), None);
        assert!(is_protected_process(""));
    }

    #[test]
    fn known_bloatware_maps_to_expected_category() {
        let cases: &[(&str, BloatCategory)] = &[
            ("CompatTelRunner.exe", BloatCategory::Telemetry),
            ("diagtrack.exe", BloatCategory::Telemetry),
            ("SearchApp.exe", BloatCategory::Telemetry),
            ("cortana.exe", BloatCategory::Telemetry),
            ("GameBar.exe", BloatCategory::Telemetry),
            ("gamebarpresencewriter.exe", BloatCategory::Telemetry),
            ("YourPhone.exe", BloatCategory::Telemetry),
            ("PhoneExperienceHost.exe", BloatCategory::Telemetry),
            ("Widgets.exe", BloatCategory::Telemetry),
            ("AdobeUpdater.exe", BloatCategory::Updaters),
            ("AdobeARM.exe", BloatCategory::Updaters),
            ("CCXProcess.exe", BloatCategory::Updaters),
            ("GoogleUpdate.exe", BloatCategory::Updaters),
            ("jusched.exe", BloatCategory::Updaters),
            ("EpicWebHelper.exe", BloatCategory::Updaters),
            ("OriginWebHelperService.exe", BloatCategory::Updaters),
            ("EAApp.exe", BloatCategory::Updaters),
            ("RiotClientServices.exe", BloatCategory::Updaters),
            ("msedge.exe", BloatCategory::Browsers),
            ("chrome.exe", BloatCategory::Browsers),
            ("opera.exe", BloatCategory::Browsers),
            ("ArmouryCrate.exe", BloatCategory::OemBloat),
            ("asus_framework.exe", BloatCategory::OemBloat),
            ("iCUE.exe", BloatCategory::OemBloat),
            ("RazerCentral.exe", BloatCategory::OemBloat),
            ("RazerAppEngine.exe", BloatCategory::OemBloat),
            ("lghub_agent.exe", BloatCategory::OemBloat),
            ("NahimicService.exe", BloatCategory::OemBloat),
            ("DellSupportAssist.exe", BloatCategory::OemBloat),
            ("HPSupportAssistant.exe", BloatCategory::OemBloat),
            ("OneDrive.exe", BloatCategory::CloudSync),
            ("Dropbox.exe", BloatCategory::CloudSync),
            ("GoogleDriveFS.exe", BloatCategory::CloudSync),
            ("iCloudServices.exe", BloatCategory::CloudSync),
        ];
        for &(name, expected) in cases {
            assert!(!is_protected_process(name), "{name} should not be protected");
            assert_eq!(classify_bloatware(name), Some(expected), "{name}");
            assert_eq!(
                classify_bloatware(&name.to_uppercase()),
                Some(expected),
                "{name} uppercase"
            );
            let path = format!("C:/Program Files/Vendor/{name}");
            assert_eq!(classify_bloatware(&path), Some(expected), "{path}");
        }
    }

    #[cfg(not(windows))]
    #[test]
    fn mock_scan_filters_and_sorts_descending() {
        let all = scan_bloatware(BloatCategory::all());
        assert_eq!(all.len(), 6);
        for pair in all.windows(2) {
            assert!(pair[0].memory_mb >= pair[1].memory_mb);
        }
        for p in &all {
            assert!(p.selected);
            assert!(!is_protected_process(&p.name));
            assert_eq!(p.category, classify_bloatware(&p.name));
            assert!(p.category.is_some());
        }

        let browsers = scan_bloatware(&[BloatCategory::Browsers]);
        assert_eq!(browsers.len(), 1);
        assert_eq!(browsers[0].name.to_lowercase(), "msedge.exe");

        let oem = scan_bloatware(&[BloatCategory::OemBloat]);
        assert_eq!(oem.len(), 2);
        assert!(oem[0].memory_mb >= oem[1].memory_mb);

        let none = scan_bloatware(&[]);
        assert!(none.is_empty());

        let two = scan_bloatware(&[BloatCategory::Telemetry, BloatCategory::CloudSync]);
        assert_eq!(two.len(), 2);
        assert!(two
            .iter()
            .all(|p| matches!(p.category, Some(BloatCategory::Telemetry) | Some(BloatCategory::CloudSync))));
    }

    #[test]
    fn webview2_is_protected_and_not_bloatware() {
        assert!(is_protected_process("msedgewebview2.exe"));
        assert!(is_protected_process("C:\\Program Files (x86)\\Microsoft\\EdgeWebView\\msedgewebview2.exe"));
        assert_eq!(classify_bloatware("msedgewebview2.exe"), None);
    }

    #[cfg(not(windows))]
    #[test]
    fn mock_close_is_simulated() {
        let (count, names) = close_bloatware_processes(&[]);
        assert_eq!(count, 0);
        assert!(names.is_empty());

        let (count, names) = close_bloatware_processes(&[6120, 4812]);
        assert_eq!(count, 2);
        assert_eq!(names, vec!["OneDrive.exe".to_string()]);
    }
}

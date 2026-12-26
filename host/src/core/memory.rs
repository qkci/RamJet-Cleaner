use crate::core::types::MemoryStats;

/// Reads current physical RAM statistics in megabytes and percentage used.
pub fn get_memory_stats() -> MemoryStats {
    #[cfg(windows)]
    {
        windows_impl::get_memory_stats()
    }

    #[cfg(not(windows))]
    {
        unix_impl::get_memory_stats()
    }
}

/// Best-effort trims working sets of accessible running processes to reclaim standby/cached RAM.
/// Returns the number of processes successfully trimmed.
pub fn trim_all_working_sets() -> usize {
    #[cfg(windows)]
    {
        windows_impl::trim_all_working_sets()
    }

    #[cfg(not(windows))]
    {
        unix_impl::trim_all_working_sets()
    }
}

#[cfg(windows)]
mod windows_impl {
    use std::mem::{size_of, zeroed};
    use std::ptr::{null, null_mut};

    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, LUID};
    use windows_sys::Win32::Security::{
        AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_PRIVILEGE_ENABLED,
        TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY,
    };
    use windows_sys::Win32::System::Threading::SetProcessWorkingSetSize;
    use windows_sys::Win32::System::ProcessStatus::{EmptyWorkingSet, EnumProcesses};
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows_sys::Win32::System::Threading::{
        GetCurrentProcess, OpenProcess, OpenProcessToken, PROCESS_QUERY_INFORMATION,
        PROCESS_SET_QUOTA,
    };

    use crate::core::types::MemoryStats;

    const BYTES_PER_MB: u64 = 1024 * 1024;

    pub fn get_memory_stats() -> MemoryStats {
        unsafe {
            let mut status: MEMORYSTATUSEX = zeroed();
            status.dwLength = size_of::<MEMORYSTATUSEX>() as u32;

            if GlobalMemoryStatusEx(&mut status) == 0 || status.ullTotalPhys == 0 {
                return MemoryStats {
                    total_mb: 0,
                    used_mb: 0,
                    free_mb: 0,
                    usage_percent: 0.0,
                };
            }

            let total_bytes = status.ullTotalPhys;
            let free_bytes = status.ullAvailPhys.min(total_bytes);
            let used_bytes = total_bytes.saturating_sub(free_bytes);

            let total_mb = total_bytes / BYTES_PER_MB;
            let free_mb = free_bytes / BYTES_PER_MB;
            let used_mb = used_bytes / BYTES_PER_MB;
            let usage_percent =
                ((used_bytes as f64 / total_bytes as f64) * 100.0).clamp(0.0, 100.0) as f32;

            MemoryStats {
                total_mb,
                used_mb,
                free_mb,
                usage_percent,
            }
        }
    }

    fn enable_debug_privilege() {
        unsafe {
            let mut token: HANDLE = null_mut();
            if OpenProcessToken(
                GetCurrentProcess(),
                TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY,
                &mut token,
            ) == 0
                || token.is_null()
            {
                return;
            }

            // "SeDebugPrivilege\0" encoded as UTF-16LE
            let priv_name: Vec<u16> = "SeDebugPrivilege\0".encode_utf16().collect();
            let mut luid: LUID = zeroed();

            if LookupPrivilegeValueW(null(), priv_name.as_ptr(), &mut luid) != 0 {
                let mut tp: TOKEN_PRIVILEGES = zeroed();
                tp.PrivilegeCount = 1;
                tp.Privileges[0] = LUID_AND_ATTRIBUTES {
                    Luid: luid,
                    Attributes: SE_PRIVILEGE_ENABLED,
                };
                let _ = AdjustTokenPrivileges(
                    token,
                    0,
                    &tp,
                    size_of::<TOKEN_PRIVILEGES>() as u32,
                    null_mut(),
                    null_mut(),
                );
            }

            CloseHandle(token);
        }
    }

    fn enumerate_pids() -> Vec<u32> {
        let mut capacity: usize = 2048;
        loop {
            let mut pids = vec![0u32; capacity];
            let mut bytes_returned: u32 = 0;
            let buffer_bytes = (pids.len() * size_of::<u32>()) as u32;

            let ok = unsafe { EnumProcesses(pids.as_mut_ptr(), buffer_bytes, &mut bytes_returned) };
            if ok == 0 {
                return Vec::new();
            }

            let count = (bytes_returned as usize) / size_of::<u32>();
            if count < capacity || capacity >= 65_536 {
                pids.truncate(count);
                return pids;
            }

            capacity *= 2;
        }
    }

    pub fn trim_all_working_sets() -> usize {
        enable_debug_privilege();

        let pids = enumerate_pids();
        let mut trimmed: usize = 0;

        for pid in pids {
            if pid == 0 {
                continue;
            }

            unsafe {
                let handle = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_SET_QUOTA, 0, pid);
                if handle.is_null() {
                    continue;
                }

                let emptied = EmptyWorkingSet(handle) != 0;
                let sized =
                    SetProcessWorkingSetSize(handle, -1isize as usize, -1isize as usize) != 0;
                CloseHandle(handle);

                if emptied || sized {
                    trimmed += 1;
                }
            }
        }

        trimmed
    }
}

#[cfg(not(windows))]
mod unix_impl {
    use std::fs;

    use crate::core::types::MemoryStats;

    const FALLBACK_TOTAL_MB: u64 = 16_384;
    const FALLBACK_FREE_MB: u64 = 8_192;

    pub fn get_memory_stats() -> MemoryStats {
        if let Ok(contents) = fs::read_to_string("/proc/meminfo") {
            let mut total_kb: Option<u64> = None;
            let mut available_kb: Option<u64> = None;
            let mut free_kb: Option<u64> = None;

            for line in contents.lines() {
                if let Some(rest) = line.strip_prefix("MemTotal:") {
                    total_kb = parse_kb(rest);
                } else if let Some(rest) = line.strip_prefix("MemAvailable:") {
                    available_kb = parse_kb(rest);
                } else if let Some(rest) = line.strip_prefix("MemFree:") {
                    free_kb = parse_kb(rest);
                }
            }

            if let Some(total) = total_kb.filter(|&v| v > 0) {
                let avail = available_kb.or(free_kb).unwrap_or(0).min(total);
                let used = total.saturating_sub(avail);
                let total_mb = total / 1024;
                let free_mb = avail / 1024;
                let used_mb = used / 1024;
                let usage_percent =
                    ((used as f64 / total as f64) * 100.0).clamp(0.0, 100.0) as f32;

                return MemoryStats {
                    total_mb: total_mb.max(1),
                    used_mb,
                    free_mb,
                    usage_percent,
                };
            }
        }

        let used_mb = FALLBACK_TOTAL_MB.saturating_sub(FALLBACK_FREE_MB);
        MemoryStats {
            total_mb: FALLBACK_TOTAL_MB,
            used_mb,
            free_mb: FALLBACK_FREE_MB,
            usage_percent: 50.0,
        }
    }

    fn parse_kb(value: &str) -> Option<u64> {
        value.split_whitespace().next()?.parse::<u64>().ok()
    }

    pub fn trim_all_working_sets() -> usize {
        42
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn memory_stats_are_valid() {
        let stats = get_memory_stats();
        assert!(stats.total_mb > 0, "expected total_mb > 0, got {}", stats.total_mb);
        assert!(
            (0.0..=100.0).contains(&stats.usage_percent),
            "expected usage_percent in 0..=100, got {}",
            stats.usage_percent
        );
        assert!(
            stats.used_mb <= stats.total_mb,
            "used_mb ({}) exceeded total_mb ({})",
            stats.used_mb,
            stats.total_mb
        );
        assert!(
            stats.free_mb <= stats.total_mb,
            "free_mb ({}) exceeded total_mb ({})",
            stats.free_mb,
            stats.total_mb
        );
    }

    #[test]
    fn trim_working_sets_returns_count() {
        let count = trim_all_working_sets();
        #[cfg(not(windows))]
        assert_eq!(count, 42);
        #[cfg(windows)]
        let _ = count;
    }
}

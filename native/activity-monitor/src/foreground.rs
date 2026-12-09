use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ForegroundApp {
    pub process_id: u32,
    pub executable: String,
    pub application_id: String,
}

pub trait ForegroundDetector {
    fn current_foreground(&self) -> Result<Option<ForegroundApp>, String>;
}

pub fn extract_executable_name(full_path: &str) -> String {
    let normalized = full_path.trim().replace('/', "\\");
    normalized
        .rsplit('\\')
        .next()
        .unwrap_or("")
        .trim()
        .to_string()
}

pub fn normalize_application_id(executable: &str) -> String {
    let lower = executable.trim().to_ascii_lowercase();
    let stripped = lower.strip_suffix(".exe").unwrap_or(&lower);
    let cleaned: String = stripped
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .collect();
    if cleaned.is_empty() {
        "unknown".to_string()
    } else {
        cleaned
    }
}

#[cfg(windows)]
pub struct WindowsForegroundDetector;

#[cfg(windows)]
unsafe fn lookup_executable_toolhelp(target_pid: u32) -> Option<String> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if snapshot == INVALID_HANDLE_VALUE || snapshot.is_null() {
        return None;
    }

    let mut entry: PROCESSENTRY32W = std::mem::zeroed();
    entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;

    let mut matched: Option<String> = None;
    if Process32FirstW(snapshot, &mut entry) != 0 {
        loop {
            if entry.th32ProcessID == target_pid {
                let nul = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                let raw = String::from_utf16_lossy(&entry.szExeFile[..nul]);
                let exe = extract_executable_name(&raw);
                if !exe.is_empty() {
                    matched = Some(exe);
                }
                break;
            }
            if Process32NextW(snapshot, &mut entry) == 0 {
                break;
            }
        }
    }
    CloseHandle(snapshot);
    matched
}

#[cfg(windows)]
impl ForegroundDetector for WindowsForegroundDetector {
    fn current_foreground(&self) -> Result<Option<ForegroundApp>, String> {
        use windows_sys::Win32::Foundation::{CloseHandle, MAX_PATH};
        use windows_sys::Win32::System::Threading::{
            OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
        };
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, GetWindowThreadProcessId,
        };

        // Safety: standard read-only Win32 foreground window & process executable lookup.
        // Intentionally does NOT read window titles, keystrokes, or window contents.
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return Ok(None);
            }

            let mut process_id: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut process_id);
            if process_id == 0 {
                return Ok(None);
            }

            let mut executable = String::new();
            let process_handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, process_id);
            if !process_handle.is_null() {
                let mut buffer = [0u16; MAX_PATH as usize * 2];
                let mut size = buffer.len() as u32;
                let ok = QueryFullProcessImageNameW(process_handle, 0, buffer.as_mut_ptr(), &mut size);
                CloseHandle(process_handle);
                if ok != 0 && size > 0 {
                    let full_path = String::from_utf16_lossy(&buffer[..size as usize]);
                    executable = extract_executable_name(&full_path);
                }
            }

            // Fallback for elevated / protected processes (e.g., Task Manager, elevated terminals)
            // without requiring higher privileges or reading window titles.
            if executable.is_empty() {
                if let Some(toolhelp_exe) = lookup_executable_toolhelp(process_id) {
                    executable = toolhelp_exe;
                }
            }

            if executable.is_empty() {
                return Ok(Some(ForegroundApp {
                    process_id,
                    executable: "unknown".to_string(),
                    application_id: "unknown".to_string(),
                }));
            }

            let application_id = normalize_application_id(&executable);
            Ok(Some(ForegroundApp {
                process_id,
                executable,
                application_id,
            }))
        }
    }
}

#[cfg(not(windows))]
pub struct WindowsForegroundDetector;

#[cfg(not(windows))]
impl ForegroundDetector for WindowsForegroundDetector {
    fn current_foreground(&self) -> Result<Option<ForegroundApp>, String> {
        Err("Windows foreground detection is only supported on Windows".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_and_normalizes_executable_names() {
        assert_eq!(
            extract_executable_name(r"C:\Program Files\Microsoft VS Code\Code.exe"),
            "Code.exe"
        );
        assert_eq!(normalize_application_id("Code.exe"), "code");
        assert_eq!(
            normalize_application_id("WindowsTerminal.exe"),
            "windowsterminal"
        );
    }
}

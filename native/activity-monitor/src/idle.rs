pub trait IdleDetector {
    fn idle_duration_ms(&self) -> Result<u64, String>;
}

#[cfg(windows)]
pub struct WindowsIdleDetector;

#[cfg(windows)]
impl IdleDetector for WindowsIdleDetector {
    fn idle_duration_ms(&self) -> Result<u64, String> {
        use std::mem::size_of;
        use windows_sys::Win32::System::SystemInformation::GetTickCount;
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

        unsafe {
            let mut info = LASTINPUTINFO {
                cbSize: size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };
            if GetLastInputInfo(&mut info) == 0 {
                return Err("GetLastInputInfo failed".to_string());
            }
            let now_tick = GetTickCount();
            // Unsigned wrapping subtraction handles the ~49.7-day 32-bit GetTickCount rollover cleanly.
            let elapsed = now_tick.wrapping_sub(info.dwTime) as u64;
            Ok(elapsed)
        }
    }
}

#[cfg(not(windows))]
pub struct WindowsIdleDetector;

#[cfg(not(windows))]
impl IdleDetector for WindowsIdleDetector {
    fn idle_duration_ms(&self) -> Result<u64, String> {
        Err("Windows idle detection is only supported on Windows".to_string())
    }
}

pub fn is_idle_at_or_above_threshold(idle_ms: u64, threshold_seconds: u64) -> bool {
    idle_ms >= threshold_seconds.saturating_mul(1000)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_idle_threshold_boundaries() {
        assert!(!is_idle_at_or_above_threshold(59_999, 60));
        assert!(is_idle_at_or_above_threshold(60_000, 60));
        assert!(is_idle_at_or_above_threshold(90_000, 60));
    }
}

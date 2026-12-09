use crate::session::WindowsSystemEvent;

#[cfg(windows)]
pub struct WindowsEventListener {
    hwnd: windows_sys::Win32::Foundation::HWND,
    queue: std::sync::Arc<std::sync::Mutex<Vec<WindowsSystemEvent>>>,
}

#[cfg(windows)]
mod win_impl {
    use super::*;
    use std::sync::{Arc, Mutex, OnceLock};
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::System::RemoteDesktop::{
        WTSRegisterSessionNotification, WTSUnRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, PeekMessageW,
        RegisterClassExW, TranslateMessage, MSG, PBT_APMRESUMEAUTOMATIC,
        PBT_APMRESUMESUSPEND, PBT_APMSUSPEND, PM_REMOVE, WM_POWERBROADCAST, WM_WTSSESSION_CHANGE,
        WNDCLASSEXW, WTS_SESSION_LOCK, WTS_SESSION_UNLOCK,
    };

    static GLOBAL_QUEUE: OnceLock<Arc<Mutex<Vec<WindowsSystemEvent>>>> = OnceLock::new();

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_WTSSESSION_CHANGE => {
                let code = wparam as u32;
                let event = if code == WTS_SESSION_LOCK {
                    Some(WindowsSystemEvent::SessionLock)
                } else if code == WTS_SESSION_UNLOCK {
                    Some(WindowsSystemEvent::SessionUnlock)
                } else {
                    None
                };
                if let (Some(ev), Some(queue)) = (event, GLOBAL_QUEUE.get()) {
                    if let Ok(mut guard) = queue.lock() {
                        guard.push(ev);
                    }
                }
                0
            }
            WM_POWERBROADCAST => {
                let code = wparam as u32;
                let event = if code == PBT_APMSUSPEND {
                    Some(WindowsSystemEvent::PowerSuspend)
                } else if code == PBT_APMRESUMEAUTOMATIC || code == PBT_APMRESUMESUSPEND {
                    Some(WindowsSystemEvent::PowerResume)
                } else {
                    None
                };
                if let (Some(ev), Some(queue)) = (event, GLOBAL_QUEUE.get()) {
                    if let Ok(mut guard) = queue.lock() {
                        guard.push(ev);
                    }
                }
                1
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    impl WindowsEventListener {
        pub fn new() -> Result<Self, String> {
            let queue = GLOBAL_QUEUE
                .get_or_init(|| Arc::new(Mutex::new(Vec::new())))
                .clone();

            unsafe {
                let hinstance = GetModuleHandleW(std::ptr::null());
                let class_name: Vec<u16> = "CompanionMonitorMsgWindow\0".encode_utf16().collect();
                let wc = WNDCLASSEXW {
                    cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                    style: 0,
                    lpfnWndProc: Some(wnd_proc),
                    cbClsExtra: 0,
                    cbWndExtra: 0,
                    hInstance: hinstance,
                    hIcon: std::ptr::null_mut(),
                    hCursor: std::ptr::null_mut(),
                    hbrBackground: std::ptr::null_mut(),
                    lpszMenuName: std::ptr::null(),
                    lpszClassName: class_name.as_ptr(),
                    hIconSm: std::ptr::null_mut(),
                };

                // Ignore "class already exists" if re-created in tests.
                RegisterClassExW(&wc);

                // Use an unshown top-level hidden window (parent = NULL) rather than HWND_MESSAGE
                // because Windows does not deliver WM_POWERBROADCAST broadcasts to message-only windows.
                let hwnd = CreateWindowExW(
                    0,
                    class_name.as_ptr(),
                    class_name.as_ptr(),
                    0,
                    0,
                    0,
                    0,
                    0,
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    hinstance,
                    std::ptr::null(),
                );

                if hwnd.is_null() {
                    return Err("Failed to create Windows message-only window".to_string());
                }

                if WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION) == 0 {
                    eprintln!("[activity-monitor] Warning: WTSRegisterSessionNotification returned 0");
                }

                Ok(Self { hwnd, queue })
            }
        }

        pub fn drain_events(&self) -> Vec<WindowsSystemEvent> {
            unsafe {
                let mut msg = std::mem::zeroed::<MSG>();
                while PeekMessageW(&mut msg, self.hwnd, 0, 0, PM_REMOVE) != 0 {
                    TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }

            match self.queue.lock() {
                Ok(mut guard) => std::mem::take(&mut *guard),
                Err(_) => Vec::new(),
            }
        }
    }

    impl Drop for WindowsEventListener {
        fn drop(&mut self) {
            unsafe {
                if !self.hwnd.is_null() {
                    WTSUnRegisterSessionNotification(self.hwnd);
                    DestroyWindow(self.hwnd);
                }
            }
        }
    }
}

#[cfg(not(windows))]
pub struct WindowsEventListener;

#[cfg(not(windows))]
impl WindowsEventListener {
    pub fn new() -> Result<Self, String> {
        Ok(Self)
    }

    pub fn drain_events(&self) -> Vec<WindowsSystemEvent> {
        Vec::new()
    }
}

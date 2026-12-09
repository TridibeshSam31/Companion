#[cfg(windows)]
mod win_pipe {
    use std::ffi::OsStr;
    use std::io;
    use std::os::windows::ffi::OsStrExt;
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Mutex;

    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_IO_PENDING, GENERIC_READ, GENERIC_WRITE, HANDLE,
        INVALID_HANDLE_VALUE, WAIT_OBJECT_0,
    };
    use windows_sys::Win32::Storage::FileSystem::{
        CreateFileW, ReadFile, WriteFile, FILE_FLAG_OVERLAPPED, OPEN_EXISTING,
    };
    use windows_sys::Win32::System::IO::{GetOverlappedResult, OVERLAPPED};
    use windows_sys::Win32::System::Threading::{CreateEventW, WaitForSingleObject, INFINITE};

    pub struct OverlappedPipe {
        handle: HANDLE,
        write_lock: Mutex<()>,
        closed: AtomicBool,
    }

    // SAFETY: The Win32 HANDLE supports concurrent overlapped ReadFile and WriteFile calls
    // across threads, with writes serialized via write_lock.
    unsafe impl Send for OverlappedPipe {}
    unsafe impl Sync for OverlappedPipe {}

    impl OverlappedPipe {
        pub fn connect(pipe_name: &str) -> io::Result<Self> {
            let wide: Vec<u16> = OsStr::new(pipe_name)
                .encode_wide()
                .chain(std::iter::once(0))
                .collect();

            // Open with FILE_FLAG_OVERLAPPED so simultaneous ReadFile and WriteFile
            // on the same Named Pipe handle never deadlock in Windows kernel I/O.
            let handle = unsafe {
                CreateFileW(
                    wide.as_ptr(),
                    GENERIC_READ | GENERIC_WRITE,
                    0,
                    null(),
                    OPEN_EXISTING,
                    FILE_FLAG_OVERLAPPED,
                    null_mut(),
                )
            };

            if handle == INVALID_HANDLE_VALUE || handle.is_null() {
                return Err(io::Error::last_os_error());
            }

            Ok(Self {
                handle,
                write_lock: Mutex::new(()),
                closed: AtomicBool::new(false),
            })
        }

        pub fn write_all(&self, data: &[u8]) -> io::Result<()> {
            if self.closed.load(Ordering::SeqCst) {
                return Err(io::Error::new(io::ErrorKind::BrokenPipe, "Pipe is closed"));
            }

            let _guard = self
                .write_lock
                .lock()
                .map_err(|_| io::Error::new(io::ErrorKind::Other, "Pipe lock poisoned"))?;

            let event = unsafe { CreateEventW(null(), 1, 0, null()) };
            if event.is_null() {
                return Err(io::Error::last_os_error());
            }

            let mut offset = 0usize;
            while offset < data.len() {
                let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
                ov.hEvent = event;
                let mut written: u32 = 0;

                let remaining = &data[offset..];
                let ok = unsafe {
                    WriteFile(
                        self.handle,
                        remaining.as_ptr(),
                        remaining.len() as u32,
                        &mut written,
                        &mut ov,
                    )
                };

                if ok == 0 {
                    let err = unsafe { GetLastError() };
                    if err != ERROR_IO_PENDING {
                        unsafe { CloseHandle(event) };
                        return Err(io::Error::from_raw_os_error(err as i32));
                    }
                    let wait = unsafe { WaitForSingleObject(event, INFINITE) };
                    if wait != WAIT_OBJECT_0 {
                        unsafe { CloseHandle(event) };
                        return Err(io::Error::last_os_error());
                    }
                    let res = unsafe { GetOverlappedResult(self.handle, &ov, &mut written, 0) };
                    if res == 0 {
                        let res_err = unsafe { GetLastError() };
                        unsafe { CloseHandle(event) };
                        return Err(io::Error::from_raw_os_error(res_err as i32));
                    }
                }

                if written == 0 {
                    unsafe { CloseHandle(event) };
                    return Err(io::Error::new(io::ErrorKind::WriteZero, "Zero bytes written"));
                }
                offset += written as usize;
            }

            unsafe { CloseHandle(event) };
            Ok(())
        }

        pub fn read_lines<F>(&self, mut on_line: F)
        where
            F: FnMut(&str),
        {
            let event = unsafe { CreateEventW(null(), 1, 0, null()) };
            if event.is_null() {
                return;
            }

            let mut line_buf: Vec<u8> = Vec::with_capacity(4096);
            let mut chunk = [0u8; 4096];

            while !self.closed.load(Ordering::SeqCst) {
                let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
                ov.hEvent = event;
                let mut bytes_read: u32 = 0;

                let ok = unsafe {
                    ReadFile(
                        self.handle,
                        chunk.as_mut_ptr(),
                        chunk.len() as u32,
                        &mut bytes_read,
                        &mut ov,
                    )
                };

                if ok == 0 {
                    let err = unsafe { GetLastError() };
                    if err != ERROR_IO_PENDING {
                        break;
                    }
                    let wait = unsafe { WaitForSingleObject(event, INFINITE) };
                    if wait != WAIT_OBJECT_0 {
                        break;
                    }
                    let res = unsafe { GetOverlappedResult(self.handle, &ov, &mut bytes_read, 0) };
                    if res == 0 {
                        break;
                    }
                }

                if bytes_read == 0 {
                    break;
                }

                line_buf.extend_from_slice(&chunk[..bytes_read as usize]);
                while let Some(pos) = line_buf.iter().position(|&b| b == b'\n') {
                    let raw_line = String::from_utf8_lossy(&line_buf[..pos]);
                    let trimmed = raw_line.trim();
                    if !trimmed.is_empty() {
                        on_line(trimmed);
                    }
                    line_buf.drain(..=pos);
                }
            }

            self.closed.store(true, Ordering::SeqCst);
            unsafe { CloseHandle(event) };
        }
    }

    impl Drop for OverlappedPipe {
        fn drop(&mut self) {
            self.closed.store(true, Ordering::SeqCst);
            if !self.handle.is_null() && self.handle != INVALID_HANDLE_VALUE {
                unsafe {
                    CloseHandle(self.handle);
                }
            }
        }
    }
}

#[cfg(windows)]
pub use win_pipe::OverlappedPipe;

#[cfg(not(windows))]
mod unix_stub {
    use std::io;
    use std::os::unix::net::UnixStream;
    use std::io::{BufRead, BufReader, Write};
    use std::sync::Mutex;

    pub struct OverlappedPipe {
        stream: Mutex<UnixStream>,
        read_stream: UnixStream,
    }

    impl OverlappedPipe {
        pub fn connect(pipe_name: &str) -> io::Result<Self> {
            let stream = UnixStream::connect(pipe_name)?;
            let read_stream = stream.try_clone()?;
            Ok(Self {
                stream: Mutex::new(stream),
                read_stream,
            })
        }

        pub fn write_all(&self, data: &[u8]) -> io::Result<()> {
            let mut guard = self.stream.lock().map_err(|_| io::Error::new(io::ErrorKind::Other, "lock"))?;
            guard.write_all(data)?;
            guard.flush()
        }

        pub fn read_lines<F>(&self, mut on_line: F)
        where
            F: FnMut(&str),
        {
            if let Ok(cloned) = self.read_stream.try_clone() {
                let reader = BufReader::new(cloned);
                for line in reader.lines().flatten() {
                    let trimmed = line.trim();
                    if !trimmed.is_empty() {
                        on_line(trimmed);
                    }
                }
            }
        }
    }
}

#[cfg(not(windows))]
pub use unix_stub::OverlappedPipe;

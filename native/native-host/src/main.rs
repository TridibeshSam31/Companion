mod framing;
mod pipe_client;

use std::fs;
use std::io::{self, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;

use framing::{
    read_native_message, validate_inbound_chrome_json, write_native_message, HostStatusMessage,
    PipeAuthConfig,
};
use pipe_client::OverlappedPipe;

fn resolve_auth_config_path() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("COMPANION_AUTH_FILE") {
        let p = PathBuf::from(explicit);
        if p.exists() {
            return Some(p);
        }
    }
    if let Ok(appdata) = std::env::var("APPDATA") {
        // Choose whichever active auth file was updated most recently so upgrades across
        // %APPDATA%\companion and %APPDATA%\COMPANION connect cleanly without stale tokens.
        let candidates = [
            PathBuf::from(&appdata)
                .join("companion")
                .join("browser-ipc-auth.json"),
            PathBuf::from(&appdata)
                .join("COMPANION")
                .join("browser-ipc-auth.json"),
        ];
        let mut best: Option<(std::time::SystemTime, PathBuf)> = None;
        for path in candidates {
            if path.exists() {
                let mtime = fs::metadata(&path)
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
                if best.as_ref().map_or(true, |(prev, _)| mtime >= *prev) {
                    best = Some((mtime, path));
                }
            }
        }
        if let Some((_, chosen)) = best {
            return Some(chosen);
        }
    }
    None
}

fn load_auth_config() -> Option<PipeAuthConfig> {
    let path = resolve_auth_config_path()?;
    let content = fs::read_to_string(path).ok()?;
    serde_json::from_str::<PipeAuthConfig>(&content).ok()
}

fn send_stdout_message(stdout_lock: &Arc<Mutex<io::Stdout>>, json: &str) {
    if let Ok(mut out) = stdout_lock.lock() {
        let _ = write_native_message(&mut *out, json);
    }
}

fn send_disconnected_status(stdout_lock: &Arc<Mutex<io::Stdout>>, reason: &str) {
    let status = HostStatusMessage {
        msg_type: "host_status",
        connected: false,
        reason: reason.to_string(),
    };
    if let Ok(json) = serde_json::to_string(&status) {
        send_stdout_message(stdout_lock, &json);
    }
}

fn connect_pipe_with_auth() -> Option<Arc<OverlappedPipe>> {
    let cfg = load_auth_config()?;
    let pipe = OverlappedPipe::connect(&cfg.pipe_name).ok()?;

    let hello = serde_json::json!({
        "protocol_version": 1,
        "type": "host_hello",
        "auth_token": cfg.auth_token,
    });
    let hello_line = format!("{hello}\n");
    if pipe.write_all(hello_line.as_bytes()).is_err() {
        return None;
    }
    Some(Arc::new(pipe))
}

fn spawn_pipe_reader(
    pipe: Arc<OverlappedPipe>,
    active_pipe: Arc<Mutex<Option<Arc<OverlappedPipe>>>>,
    stdout_lock: Arc<Mutex<io::Stdout>>,
) {
    thread::spawn(move || {
        pipe.read_lines(|line| {
            send_stdout_message(&stdout_lock, line);
        });
        if let Ok(mut guard) = active_pipe.lock() {
            *guard = None;
        }
        send_disconnected_status(&stdout_lock, "companion_disconnected");
    });
}

fn main() {
    let stdout_lock = Arc::new(Mutex::new(io::stdout()));
    let active_pipe: Arc<Mutex<Option<Arc<OverlappedPipe>>>> = Arc::new(Mutex::new(None));

    if let Some(pipe) = connect_pipe_with_auth() {
        if let Ok(mut guard) = active_pipe.lock() {
            *guard = Some(Arc::clone(&pipe));
        }
        spawn_pipe_reader(pipe, Arc::clone(&active_pipe), Arc::clone(&stdout_lock));
    } else {
        send_disconnected_status(&stdout_lock, "companion_not_running");
    }

    let stdin = io::stdin();
    let mut stdin_lock = stdin.lock();

    loop {
        match read_native_message(&mut stdin_lock) {
            Ok(Some(raw)) => {
                let validated = match validate_inbound_chrome_json(&raw) {
                    Ok(v) => v,
                    Err(err) => {
                        eprintln!("[companion-native-host] Rejected browser message: {err}");
                        continue;
                    }
                };

                let current_pipe = active_pipe.lock().ok().and_then(|g| g.clone());
                let line = format!("{validated}\n");
                let mut sent = false;

                if let Some(ref pipe) = current_pipe {
                    if pipe.write_all(line.as_bytes()).is_ok() {
                        sent = true;
                    } else if let Ok(mut guard) = active_pipe.lock() {
                        *guard = None;
                    }
                }

                if !sent {
                    if let Some(new_pipe) = connect_pipe_with_auth() {
                        let send_ok = new_pipe.write_all(line.as_bytes()).is_ok();
                        if send_ok {
                            sent = true;
                            if let Ok(mut guard) = active_pipe.lock() {
                                *guard = Some(Arc::clone(&new_pipe));
                            }
                            spawn_pipe_reader(
                                new_pipe,
                                Arc::clone(&active_pipe),
                                Arc::clone(&stdout_lock),
                            );
                        }
                    }
                }

                if !sent {
                    send_disconnected_status(&stdout_lock, "companion_not_running");
                }
            }
            Ok(None) => {
                let _ = io::stdout().flush();
                break;
            }
            Err(err) => {
                eprintln!("[companion-native-host] Stdin framing error: {err}");
                break;
            }
        }
    }
}

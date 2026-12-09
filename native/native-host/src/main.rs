mod framing;

use std::fs::{self, OpenOptions};
use std::io::{self, BufRead, BufReader, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;

use framing::{
    read_native_message, validate_inbound_chrome_json, write_native_message, HostStatusMessage,
    PipeAuthConfig,
};

fn resolve_auth_config_path() -> Option<PathBuf> {
    if let Ok(explicit) = std::env::var("COMPANION_AUTH_FILE") {
        let p = PathBuf::from(explicit);
        if p.exists() {
            return Some(p);
        }
    }
    if let Ok(appdata) = std::env::var("APPDATA") {
        // Electron app.getPath('userData') uses APPDATA\<package name> ("companion")
        let candidate = PathBuf::from(&appdata)
            .join("companion")
            .join("browser-ipc-auth.json");
        if candidate.exists() {
            return Some(candidate);
        }
        let cap_candidate = PathBuf::from(&appdata)
            .join("COMPANION")
            .join("browser-ipc-auth.json");
        if cap_candidate.exists() {
            return Some(cap_candidate);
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

fn connect_pipe_with_auth() -> Option<fs::File> {
    let cfg = load_auth_config()?;
    let mut pipe = OpenOptions::new()
        .read(true)
        .write(true)
        .open(&cfg.pipe_name)
        .ok()?;

    let hello = serde_json::json!({
        "protocol_version": 1,
        "type": "host_hello",
        "auth_token": cfg.auth_token,
    });
    let hello_line = format!("{hello}\n");
    if pipe.write_all(hello_line.as_bytes()).is_err() || pipe.flush().is_err() {
        return None;
    }
    Some(pipe)
}

fn main() {
    let stdout_lock = Arc::new(Mutex::new(io::stdout()));
    let pipe_writer: Arc<Mutex<Option<fs::File>>> = Arc::new(Mutex::new(None));

    if let Some(pipe) = connect_pipe_with_auth() {
        if let Ok(pipe_reader) = pipe.try_clone() {
            if let Ok(mut guard) = pipe_writer.lock() {
                *guard = Some(pipe);
            }
            let stdout_clone = Arc::clone(&stdout_lock);
            let pipe_writer_clone = Arc::clone(&pipe_writer);
            thread::spawn(move || {
                let reader = BufReader::new(pipe_reader);
                for line in reader.lines() {
                    match line {
                        Ok(text) if !text.trim().is_empty() => {
                            send_stdout_message(&stdout_clone, text.trim());
                        }
                        Ok(_) => {}
                        Err(_) => break,
                    }
                }
                if let Ok(mut guard) = pipe_writer_clone.lock() {
                    *guard = None;
                }
                send_disconnected_status(&stdout_clone, "companion_disconnected");
            });
        }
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

                let mut sent = false;
                if let Ok(mut guard) = pipe_writer.lock() {
                    if let Some(ref mut pipe) = *guard {
                        let line = format!("{validated}\n");
                        if pipe.write_all(line.as_bytes()).is_ok() && pipe.flush().is_ok() {
                            sent = true;
                        } else {
                            *guard = None;
                        }
                    }
                }

                if !sent {
                    if let Some(new_pipe) = connect_pipe_with_auth() {
                        if let Ok(pipe_reader) = new_pipe.try_clone() {
                            if let Ok(mut guard) = pipe_writer.lock() {
                                *guard = Some(new_pipe);
                            }
                            let stdout_clone = Arc::clone(&stdout_lock);
                            let pipe_writer_clone = Arc::clone(&pipe_writer);
                            thread::spawn(move || {
                                let reader = BufReader::new(pipe_reader);
                                for line in reader.lines() {
                                    match line {
                                        Ok(text) if !text.trim().is_empty() => {
                                            send_stdout_message(&stdout_clone, text.trim());
                                        }
                                        Ok(_) => {}
                                        Err(_) => break,
                                    }
                                }
                                if let Ok(mut guard) = pipe_writer_clone.lock() {
                                    *guard = None;
                                }
                                send_disconnected_status(&stdout_clone, "companion_disconnected");
                            });
                            if let Ok(mut guard) = pipe_writer.lock() {
                                if let Some(ref mut pipe) = *guard {
                                    let line = format!("{validated}\n");
                                    if pipe.write_all(line.as_bytes()).is_ok()
                                        && pipe.flush().is_ok()
                                    {
                                        sent = true;
                                    }
                                }
                            }
                        }
                    }
                }

                if !sent {
                    send_disconnected_status(&stdout_lock, "companion_not_running");
                }
            }
            Ok(None) => {
                // Chrome closed stdin cleanly.
                break;
            }
            Err(err) => {
                eprintln!("[companion-native-host] Stdin framing error: {err}");
                break;
            }
        }
    }
}

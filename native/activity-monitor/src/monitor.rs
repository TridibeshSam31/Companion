use serde_json::json;
use std::io::{self, BufRead, Write};
use std::sync::mpsc::{self, Receiver};
use std::thread;
use std::time::{Duration, Instant};

use crate::config::MonitorConfig;
use crate::foreground::{ForegroundDetector, WindowsForegroundDetector};
use crate::idle::{IdleDetector, WindowsIdleDetector};
use crate::protocol::{
    current_utc_timestamp, parse_control_command, ControlCommand, MonitorEvent, MonitorEventType,
};
use crate::session::MonitorSessionState;
use crate::windows_events::WindowsEventListener;

fn emit_event(event: &MonitorEvent) {
    match serde_json::to_string(event) {
        Ok(line) => {
            let stdout = io::stdout();
            let mut handle = stdout.lock();
            if writeln!(handle, "{line}").is_ok() {
                let _ = handle.flush();
            }
        }
        Err(err) => {
            eprintln!("[activity-monitor] Failed to serialize event: {err}");
        }
    }
}

fn spawn_stdin_reader() -> Receiver<ControlCommand> {
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let stdin = io::stdin();
        for line_result in stdin.lock().lines() {
            match line_result {
                Ok(line) => {
                    if line.trim().is_empty() {
                        continue;
                    }
                    match parse_control_command(&line) {
                        Ok(cmd) => {
                            if tx.send(cmd).is_err() {
                                break;
                            }
                        }
                        Err(err) => {
                            eprintln!("[activity-monitor] Ignoring malformed command: {err}");
                        }
                    }
                }
                Err(err) => {
                    eprintln!("[activity-monitor] stdin closed or errored: {err}");
                    let _ = tx.send(ControlCommand::Shutdown);
                    break;
                }
            }
        }
        let _ = tx.send(ControlCommand::Shutdown);
    });
    rx
}

pub fn run_monitor(initial_config: MonitorConfig, start_paused: bool) {
    let mut config = initial_config.sanitized();
    let mut session = MonitorSessionState::new(start_paused);
    let foreground = WindowsForegroundDetector;
    let idle = WindowsIdleDetector;
    let events_listener = match WindowsEventListener::new() {
        Ok(listener) => Some(listener),
        Err(err) => {
            emit_event(&MonitorEvent::new(
                MonitorEventType::MonitorError,
                json!({
                    "code": "windows_event_listener_init",
                    "message": err,
                    "recoverable": true
                }),
            ));
            None
        }
    };

    let cmd_rx = spawn_stdin_reader();
    let started_at = Instant::now();
    let mut last_heartbeat = Instant::now();

    emit_event(&MonitorEvent::new(
        MonitorEventType::MonitorStarted,
        json!({
            "polling_interval_ms": config.polling_interval_ms,
            "heartbeat_interval_ms": config.heartbeat_interval_ms,
            "idle_threshold_seconds": config.idle_threshold_seconds,
            "monitoring_state": session.state().as_str()
        }),
    ));

    loop {
        while let Ok(cmd) = cmd_rx.try_recv() {
            match cmd {
                ControlCommand::Start | ControlCommand::Resume => {
                    session.resume();
                }
                ControlCommand::Pause => {
                    session.pause();
                }
                ControlCommand::UpdateConfig {
                    polling_interval_ms,
                    heartbeat_interval_ms,
                    idle_threshold_seconds,
                } => {
                    config.apply_update(
                        polling_interval_ms,
                        heartbeat_interval_ms,
                        idle_threshold_seconds,
                    );
                }
                ControlCommand::Shutdown => {
                    eprintln!("[activity-monitor] Shutdown command received.");
                    return;
                }
            }
        }

        if let Some(listener) = &events_listener {
            for sys_event in listener.drain_events() {
                for ev in session.handle_system_event(sys_event, current_utc_timestamp()) {
                    emit_event(&ev);
                }
            }
        }

        let mono_ms = started_at.elapsed().as_millis() as u64;
        let idle_ms = match idle.idle_duration_ms() {
            Ok(ms) => ms,
            Err(err) => {
                emit_event(&MonitorEvent::new(
                    MonitorEventType::MonitorError,
                    json!({
                        "code": "idle_poll_failed",
                        "message": err,
                        "recoverable": true
                    }),
                ));
                0
            }
        };

        let fg_app = match foreground.current_foreground() {
            Ok(app) => app,
            Err(err) => {
                emit_event(&MonitorEvent::new(
                    MonitorEventType::MonitorError,
                    json!({
                        "code": "foreground_poll_failed",
                        "message": err,
                        "recoverable": true
                    }),
                ));
                None
            }
        };

        for ev in session.apply_poll_sample(
            fg_app,
            idle_ms,
            config.idle_threshold_seconds,
            mono_ms,
            current_utc_timestamp(),
        ) {
            emit_event(&ev);
        }

        if last_heartbeat.elapsed().as_millis() as u64 >= config.heartbeat_interval_ms {
            last_heartbeat = Instant::now();
            emit_event(&MonitorEvent::new(
                MonitorEventType::Heartbeat,
                json!({
                    "monitoring_state": session.state().as_str(),
                    "uptime_ms": started_at.elapsed().as_millis() as u64
                }),
            ));
        }

        thread::sleep(Duration::from_millis(config.polling_interval_ms));
    }
}

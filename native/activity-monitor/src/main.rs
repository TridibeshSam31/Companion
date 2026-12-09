mod config;
mod foreground;
mod idle;
mod monitor;
mod protocol;
mod session;
mod windows_events;

use config::MonitorConfig;
use monitor::run_monitor;

fn parse_cli_args() -> (MonitorConfig, bool) {
    let mut cfg = MonitorConfig::default();
    let mut start_paused = false;
    let mut args = std::env::args().skip(1);

    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--polling-ms" => {
                if let Some(val) = args.next().and_then(|s| s.parse::<u64>().ok()) {
                    cfg.polling_interval_ms = val;
                }
            }
            "--heartbeat-ms" => {
                if let Some(val) = args.next().and_then(|s| s.parse::<u64>().ok()) {
                    cfg.heartbeat_interval_ms = val;
                }
            }
            "--idle-seconds" => {
                if let Some(val) = args.next().and_then(|s| s.parse::<u64>().ok()) {
                    cfg.idle_threshold_seconds = val;
                }
            }
            "--paused" => {
                start_paused = true;
            }
            _ => {}
        }
    }

    (cfg.sanitized(), start_paused)
}

fn main() {
    let (cfg, start_paused) = parse_cli_args();
    run_monitor(cfg, start_paused);
}

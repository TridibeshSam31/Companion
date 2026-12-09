use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub const PROTOCOL_VERSION: u32 = 1;

static EVENT_SEQ: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MonitorEventType {
    MonitorStarted,
    ForegroundChanged,
    IdleStarted,
    IdleEnded,
    WorkstationLocked,
    WorkstationUnlocked,
    SystemSuspended,
    SystemResumed,
    Heartbeat,
    MonitorError,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MonitorEvent {
    pub protocol_version: u32,
    pub event_id: String,
    #[serde(rename = "type")]
    pub event_type: MonitorEventType,
    pub timestamp: String,
    pub payload: Value,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "command", rename_all = "snake_case")]
pub enum ControlCommand {
    Start,
    Pause,
    Resume,
    Shutdown,
    UpdateConfig {
        polling_interval_ms: Option<u64>,
        heartbeat_interval_ms: Option<u64>,
        idle_threshold_seconds: Option<u64>,
    },
}

pub fn parse_control_command(line: &str) -> Result<ControlCommand, String> {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return Err("Empty control line".to_string());
    }
    let value: Value = serde_json::from_str(trimmed)
        .map_err(|err| format!("Malformed JSON control message: {err}"))?;
    let version = value.get("protocol_version").and_then(|v| v.as_u64());
    if let Some(v) = version {
        if v != u64::from(PROTOCOL_VERSION) {
            return Err(format!("Unsupported protocol_version: {v}"));
        }
    }
    serde_json::from_value::<ControlCommand>(value)
        .map_err(|err| format!("Invalid control command schema: {err}"))
}

pub fn next_event_id() -> String {
    let seq = EVENT_SEQ.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    let ms = current_epoch_millis();
    format!("evt-{pid}-{ms}-{seq}")
}

pub fn current_epoch_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

pub fn current_utc_timestamp() -> String {
    format_utc_millis(current_epoch_millis())
}

/// Converts Unix epoch milliseconds to RFC 3339 / ISO-8601 UTC string (YYYY-MM-DDTHH:MM:SS.sssZ)
/// using Howard Hinnant's civil-from-days algorithm without external date crates.
pub fn format_utc_millis(epoch_millis: u128) -> String {
    let total_secs = (epoch_millis / 1000) as i64;
    let millis = (epoch_millis % 1000) as u32;
    let days = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);

    let hour = secs_of_day / 3_600;
    let minute = (secs_of_day % 3_600) / 60;
    let second = secs_of_day % 60;

    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let mut year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = mp + if mp < 10 { 3 } else { -9 };
    if month <= 2 {
        year += 1;
    }

    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z")
}

impl MonitorEvent {
    pub fn new(event_type: MonitorEventType, payload: Value) -> Self {
        Self {
            protocol_version: PROTOCOL_VERSION,
            event_id: next_event_id(),
            event_type,
            timestamp: current_utc_timestamp(),
            payload,
        }
    }

    pub fn with_timestamp(
        event_type: MonitorEventType,
        timestamp: String,
        payload: Value,
    ) -> Self {
        Self {
            protocol_version: PROTOCOL_VERSION,
            event_id: next_event_id(),
            event_type,
            timestamp,
            payload,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_known_utc_timestamps() {
        assert_eq!(format_utc_millis(0), "1970-01-01T00:00:00.000Z");
        // 2026-12-09T09:00:00.123Z
        assert_eq!(
            format_utc_millis(1_796_806_800_123),
            "2026-12-09T09:00:00.123Z"
        );
    }

    #[test]
    fn parses_valid_commands_and_rejects_malformed_lines() {
        assert_eq!(
            parse_control_command(r#"{"protocol_version":1,"command":"pause"}"#),
            Ok(ControlCommand::Pause)
        );
        assert!(parse_control_command(r#"{"protocol_version":99,"command":"pause"}"#).is_err());
        assert!(parse_control_command("not-json").is_err());
    }
}

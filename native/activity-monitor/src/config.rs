use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MonitorConfig {
    pub polling_interval_ms: u64,
    pub heartbeat_interval_ms: u64,
    pub idle_threshold_seconds: u64,
}

impl Default for MonitorConfig {
    fn default() -> Self {
        Self {
            polling_interval_ms: 1000,
            heartbeat_interval_ms: 15_000,
            idle_threshold_seconds: 60,
        }
    }
}

impl MonitorConfig {
    pub fn sanitized(self) -> Self {
        Self {
            polling_interval_ms: self.polling_interval_ms.clamp(250, 10_000),
            heartbeat_interval_ms: self.heartbeat_interval_ms.clamp(5_000, 120_000),
            idle_threshold_seconds: self.idle_threshold_seconds.clamp(10, 3_600),
        }
    }

    pub fn apply_update(
        &mut self,
        polling_interval_ms: Option<u64>,
        heartbeat_interval_ms: Option<u64>,
        idle_threshold_seconds: Option<u64>,
    ) {
        if let Some(val) = polling_interval_ms {
            self.polling_interval_ms = val;
        }
        if let Some(val) = heartbeat_interval_ms {
            self.heartbeat_interval_ms = val;
        }
        if let Some(val) = idle_threshold_seconds {
            self.idle_threshold_seconds = val;
        }
        *self = self.clone().sanitized();
    }
}

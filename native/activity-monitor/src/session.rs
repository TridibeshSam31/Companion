use serde_json::json;

use crate::foreground::ForegroundApp;
use crate::idle::is_idle_at_or_above_threshold;
use crate::protocol::{MonitorEvent, MonitorEventType};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MonitoringState {
    Active,
    Idle,
    Locked,
    Suspended,
    Paused,
}

impl MonitoringState {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Idle => "idle",
            Self::Locked => "locked",
            Self::Suspended => "suspended",
            Self::Paused => "paused",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowsSystemEvent {
    SessionLock,
    SessionUnlock,
    PowerSuspend,
    PowerResume,
}

pub struct MonitorSessionState {
    state: MonitoringState,
    current_app: Option<ForegroundApp>,
    idle_started_at_ms: Option<u64>,
}

impl MonitorSessionState {
    pub fn new(paused: bool) -> Self {
        Self {
            state: if paused {
                MonitoringState::Paused
            } else {
                MonitoringState::Active
            },
            current_app: None,
            idle_started_at_ms: None,
        }
    }

    pub fn state(&self) -> MonitoringState {
        self.state
    }

    #[cfg(test)]
    pub fn current_app(&self) -> Option<&ForegroundApp> {
        self.current_app.as_ref()
    }

    pub fn pause(&mut self) {
        self.state = MonitoringState::Paused;
        self.current_app = None;
        self.idle_started_at_ms = None;
    }

    pub fn resume(&mut self) {
        self.state = MonitoringState::Active;
        self.current_app = None;
        self.idle_started_at_ms = None;
    }

    pub fn handle_system_event(
        &mut self,
        event: WindowsSystemEvent,
        timestamp: String,
    ) -> Vec<MonitorEvent> {
        let mut out = Vec::new();
        match event {
            WindowsSystemEvent::SessionLock => {
                if self.state != MonitoringState::Locked {
                    self.state = MonitoringState::Locked;
                    self.current_app = None;
                    self.idle_started_at_ms = None;
                    out.push(MonitorEvent::with_timestamp(
                        MonitorEventType::WorkstationLocked,
                        timestamp,
                        json!({}),
                    ));
                }
            }
            WindowsSystemEvent::SessionUnlock => {
                if self.state == MonitoringState::Locked {
                    // Establish a fresh foreground baseline on next sample after unlock.
                    self.state = MonitoringState::Active;
                    self.current_app = None;
                    self.idle_started_at_ms = None;
                    out.push(MonitorEvent::with_timestamp(
                        MonitorEventType::WorkstationUnlocked,
                        timestamp,
                        json!({}),
                    ));
                }
            }
            WindowsSystemEvent::PowerSuspend => {
                if self.state != MonitoringState::Suspended {
                    self.state = MonitoringState::Suspended;
                    self.current_app = None;
                    self.idle_started_at_ms = None;
                    out.push(MonitorEvent::with_timestamp(
                        MonitorEventType::SystemSuspended,
                        timestamp,
                        json!({}),
                    ));
                }
            }
            WindowsSystemEvent::PowerResume => {
                if self.state == MonitoringState::Suspended {
                    self.state = MonitoringState::Active;
                    self.current_app = None;
                    self.idle_started_at_ms = None;
                    out.push(MonitorEvent::with_timestamp(
                        MonitorEventType::SystemResumed,
                        timestamp,
                        json!({}),
                    ));
                }
            }
        }
        out
    }

    pub fn apply_poll_sample(
        &mut self,
        foreground: Option<ForegroundApp>,
        idle_ms: u64,
        idle_threshold_seconds: u64,
        monotonic_now_ms: u64,
        timestamp: String,
    ) -> Vec<MonitorEvent> {
        if matches!(
            self.state,
            MonitoringState::Paused | MonitoringState::Locked | MonitoringState::Suspended
        ) {
            return Vec::new();
        }

        let mut events = Vec::new();
        let is_idle = is_idle_at_or_above_threshold(idle_ms, idle_threshold_seconds);

        if is_idle {
            if self.state != MonitoringState::Idle {
                self.state = MonitoringState::Idle;
                self.current_app = None;
                self.idle_started_at_ms = Some(monotonic_now_ms.saturating_sub(idle_ms));
                events.push(MonitorEvent::with_timestamp(
                    MonitorEventType::IdleStarted,
                    timestamp,
                    json!({
                        "idle_seconds": idle_ms / 1000,
                        // Preserve the full measured input-idle span so the main process
                        // can close foreground accounting at the last real input, rather
                        // than at this later polling-detection moment.
                        "idle_milliseconds": idle_ms,
                        "threshold_seconds": idle_threshold_seconds
                    }),
                ));
            }
            return events;
        }

        // User is below idle threshold (active)
        if self.state == MonitoringState::Idle {
            let idle_duration_seconds = self
                .idle_started_at_ms
                .map(|started| monotonic_now_ms.saturating_sub(started) / 1000)
                .unwrap_or(0);
            self.state = MonitoringState::Active;
            self.idle_started_at_ms = None;
            self.current_app = None;
            events.push(MonitorEvent::with_timestamp(
                MonitorEventType::IdleEnded,
                timestamp.clone(),
                json!({
                    "idle_duration_seconds": idle_duration_seconds
                }),
            ));
        }

        if let Some(app) = foreground {
            // Match continuous application usage by normalized identity & executable,
            // NOT splitting when multi-process Chromium/Electron apps shift child PIDs.
            let changed = match &self.current_app {
                Some(prev) => {
                    prev.application_id != app.application_id
                        || prev.executable != app.executable
                }
                None => true,
            };
            if changed {
                self.current_app = Some(app.clone());
                events.push(MonitorEvent::with_timestamp(
                    MonitorEventType::ForegroundChanged,
                    timestamp,
                    json!({
                        "process_id": app.process_id,
                        "executable": app.executable,
                        "application_id": app.application_id,
                    }),
                ));
            }
        }

        events
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_app(pid: u32, exe: &str, app_id: &str) -> ForegroundApp {
        ForegroundApp {
            process_id: pid,
            executable: exe.to_string(),
            application_id: app_id.to_string(),
        }
    }

    #[test]
    fn emits_only_meaningful_foreground_changes() {
        let mut session = MonitorSessionState::new(false);
        let code = sample_app(101, "Code.exe", "code");
        let chrome = sample_app(202, "chrome.exe", "chrome");

        let ev1 = session.apply_poll_sample(
            Some(code.clone()),
            500,
            60,
            1_000,
            "2026-12-09T09:00:00.000Z".into(),
        );
        assert_eq!(ev1.len(), 1);
        assert_eq!(ev1[0].event_type, MonitorEventType::ForegroundChanged);
        assert_eq!(session.current_app().map(|a| a.application_id.as_str()), Some("code"));

        // Same foreground app does not emit duplicate event
        let ev2 = session.apply_poll_sample(
            Some(code.clone()),
            1_500,
            60,
            2_000,
            "2026-12-09T09:00:01.000Z".into(),
        );
        assert!(ev2.is_empty());

        // Child window / multi-process PID shift within same application does not split interval
        let same_app_diff_pid = sample_app(999, "Code.exe", "code");
        let ev_pid_shift = session.apply_poll_sample(
            Some(same_app_diff_pid),
            1_700,
            60,
            2_500,
            "2026-12-09T09:00:01.500Z".into(),
        );
        assert!(ev_pid_shift.is_empty());

        // Switching to Chrome emits foreground_changed
        let ev3 = session.apply_poll_sample(
            Some(chrome),
            200,
            60,
            3_000,
            "2026-12-09T09:00:02.000Z".into(),
        );
        assert_eq!(ev3.len(), 1);
        assert_eq!(ev3[0].payload["application_id"], "chrome");
    }

    #[test]
    fn avoids_duplicate_idle_events_and_resumes_foreground() {
        let mut session = MonitorSessionState::new(false);
        let code = sample_app(101, "Code.exe", "code");

        session.apply_poll_sample(
            Some(code.clone()),
            500,
            60,
            10_000,
            "2026-12-09T09:00:00.000Z".into(),
        );

        let idle1 = session.apply_poll_sample(
            Some(code.clone()),
            61_000,
            60,
            71_000,
            "2026-12-09T09:01:01.000Z".into(),
        );
        assert_eq!(idle1.len(), 1);
        assert_eq!(idle1[0].event_type, MonitorEventType::IdleStarted);

        // Staying idle emits nothing
        let idle2 = session.apply_poll_sample(
            Some(code.clone()),
            65_000,
            60,
            75_000,
            "2026-12-09T09:01:05.000Z".into(),
        );
        assert!(idle2.is_empty());

        // Returning input emits idle_ended + fresh foreground_changed
        let active_again = session.apply_poll_sample(
            Some(code),
            100,
            60,
            80_000,
            "2026-12-09T09:01:10.000Z".into(),
        );
        assert_eq!(active_again.len(), 2);
        assert_eq!(active_again[0].event_type, MonitorEventType::IdleEnded);
        assert_eq!(
            active_again[1].event_type,
            MonitorEventType::ForegroundChanged
        );
    }

    #[test]
    fn handles_lock_unlock_and_sleep_wake_transitions() {
        let mut session = MonitorSessionState::new(false);
        let code = sample_app(101, "Code.exe", "code");

        session.apply_poll_sample(
            Some(code.clone()),
            100,
            60,
            1_000,
            "2026-12-09T09:00:00.000Z".into(),
        );

        let locked = session.handle_system_event(
            WindowsSystemEvent::SessionLock,
            "2026-12-09T09:10:00.000Z".into(),
        );
        assert_eq!(locked.len(), 1);
        assert_eq!(locked[0].event_type, MonitorEventType::WorkstationLocked);

        // Polling while locked emits nothing
        let during_lock = session.apply_poll_sample(
            Some(code.clone()),
            0,
            60,
            2_000,
            "2026-12-09T09:10:05.000Z".into(),
        );
        assert!(during_lock.is_empty());

        let unlocked = session.handle_system_event(
            WindowsSystemEvent::SessionUnlock,
            "2026-12-09T09:15:00.000Z".into(),
        );
        assert_eq!(unlocked.len(), 1);
        assert_eq!(
            unlocked[0].event_type,
            MonitorEventType::WorkstationUnlocked
        );

        // Fresh baseline established after unlock
        let after_unlock = session.apply_poll_sample(
            Some(code.clone()),
            0,
            60,
            3_000,
            "2026-12-09T09:15:01.000Z".into(),
        );
        assert_eq!(after_unlock.len(), 1);
        assert_eq!(
            after_unlock[0].event_type,
            MonitorEventType::ForegroundChanged
        );

        let suspended = session.handle_system_event(
            WindowsSystemEvent::PowerSuspend,
            "2026-12-09T09:20:00.000Z".into(),
        );
        assert_eq!(suspended[0].event_type, MonitorEventType::SystemSuspended);
        assert!(session
            .apply_poll_sample(Some(code.clone()), 0, 60, 4_000, "t".into())
            .is_empty());

        let resumed = session.handle_system_event(
            WindowsSystemEvent::PowerResume,
            "2026-12-09T10:00:00.000Z".into(),
        );
        assert_eq!(resumed[0].event_type, MonitorEventType::SystemResumed);
    }

    #[test]
    fn paused_state_suppresses_all_poll_emissions() {
        let mut session = MonitorSessionState::new(true);
        let code = sample_app(101, "Code.exe", "code");
        let events = session.apply_poll_sample(
            Some(code),
            0,
            60,
            1_000,
            "2026-12-09T09:00:00.000Z".into(),
        );
        assert!(events.is_empty());
    }
}

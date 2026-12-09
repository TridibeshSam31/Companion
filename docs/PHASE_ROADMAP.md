# COMPANION — Phase Roadmap

> **Status:** **Phase 0 and Phase 1** are implemented in this repository. Phases 2–4 are planning specifications and must **not** be started without explicit approval.

---

## Phase 0 — Desktop Foundation & Interactive Prototype (COMPLETED)
- Hardened Electron dual-window architecture (Floating Pet + Singleton Dashboard).
- System tray integration and display-boundary clamping on Windows.
- Custom animated SVG/CSS orange cat pet and 6-section React + Tailwind dashboard.
- Daily review invitation interaction UI (`Show me` / `Later`).

---

## Phase 1 — Local Persistence & Windows Activity Intelligence (CURRENT)
- Native Rust Windows sidecar (`native/activity-monitor/`) detecting foreground executable/PID (`GetForegroundWindow`, `GetWindowThreadProcessId`, `QueryFullProcessImageNameW`), idle state (`GetLastInputInfo`), lock/unlock (`WTSRegisterSessionNotification`), and sleep/wake (`WM_POWERBROADCAST`).
- Versioned JSON Lines protocol (`protocol_version: 1`) over stdio (`docs/PROTOCOL.md`).
- Local SQLite persistence (`activity_sessions`, `applications`, `activity_events`, `user_settings`, `schema_migrations`) with versioned migrations and crash recovery.
- Deterministic `SessionEngine` calculating durations from timestamps without spanning lock/sleep/pause/crash intervals.
- Enhanced orange cat mascot with 5 states (`happy`, `curious`, `sleeping`, `concerned`, `resting`), persisted position, reduced-motion support, and pet context menu.
- Live activity dashboard (`Overview`, `Activity`, `Applications`, `Insights`, `Settings`) wired to real SQLite state with pause/resume/threshold controls and full UX states.

---

## Phase 2 — Browser Context & Session Aggregation (FUTURE)
- Optional local browser extension (Chrome/Edge) reporting active domain category only (opt-in allowlist/denylist).
- Local session stitching, idle detection refinement, and accurate multi-monitor awareness.
- Historical day-by-day calendar navigation inside `Overview` and `Activity`.

---

## Phase 3 — Scheduled Reflection & AI Insights (FUTURE)
- Configurable evening review reminder (e.g., 10:00 PM) triggered natively with pet animation + notification prompt.
- Opt-in AI/LLM reflection synthesis generating structured insights strictly from local aggregated category summaries (with explicit user review of payload before sending if cloud LLM is chosen, or local model support).

---

## Phase 4 — Packaging, Auto-Update & Release Polish (FUTURE)
- Signed Windows installer (`electron-builder` NSIS/MSIX).
- Crash reporting (opt-in), startup launch preference, accessibility audit, and performance profiling.

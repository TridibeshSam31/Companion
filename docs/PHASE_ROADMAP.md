# COMPANION — Phase Roadmap

> **Status:** **Phases 0, 1, 2, and 3** are implemented in this repository. **Phase 4** is planned and must **not** be started without explicit approval.

---

## Phase 0 — Desktop Foundation & Interactive Prototype (COMPLETED)
- Hardened Electron dual-window architecture (`contextIsolation`, `sandbox`, `nodeIntegration: false`, strict CSP), TrayManager, and animated orange cat mascot.

## Phase 1 — Local Persistence & Windows Activity Intelligence (COMPLETED)
- Rust Windows sidecar (`native/activity-monitor/`), JSON Lines protocol, SQLite v1 persistence, crash recovery, and deterministic `SessionEngine`.

## Phase 2 — Browser Intelligence, Domain Tracking & Classification (COMPLETED)
- Chrome MV3 extension (`extension/`), Rust Native Messaging Host (`native/native-host/` with `OverlappedPipe`), authenticated Named Pipe, parent-child domain attribution, 4-tier classification, and explicit goal mappings.

## Phase 3 — Personal Intelligence, AI Insights & Daily Review Engine (CURRENT — COMPLETED)
- Deterministic daily & weekly analytics (`src/main/services/analytics/`) and SQLite v3 tables (`daily_reports`, `weekly_reports`, `report_recommendations`, `ai_settings`).
- Configurable 22:00 local Daily Review scheduler with missed-report recovery, Windows notification adapter, and duplicate prevention.
- Provider-independent opt-in AI insights (`src/main/services/ai/`), Windows DPAPI credential storage (`safeStorage`), evidence/tone validation, and top-3 recommendation ranking with feedback tracking.
- Context-aware pet (`celebrating` goal milestones + review/error messages), dedicated `Daily Review` page, weekly/multi-day `Insights` page, and opt-in AI & privacy controls in `Settings`.

---

## Phase 4 — Packaging, Auto-Update & Release Polish (FUTURE)
- Signed Windows installer (`electron-builder` NSIS/MSIX) registering Chrome Native Messaging Host cleanly during setup/uninstall.
- Auto-update, Chrome Web Store publishing, accessibility audit, and performance profiling.

# COMPANION — Phase Roadmap

> **Status:** **Phases 0, 1, 2, 3, and 4** are implemented in this repository (Phase 4 Private Beta packaged; pending external code-signing, release artifact upload, and Chrome Web Store submission before wide public release).

---

## Phase 0 — Desktop Foundation & Interactive Prototype (COMPLETED)
- Hardened Electron dual-window architecture (`contextIsolation`, `sandbox`, `nodeIntegration: false`, strict CSP), TrayManager, and animated orange cat mascot.

## Phase 1 — Local Persistence & Windows Activity Intelligence (COMPLETED)
- Rust Windows sidecar (`native/activity-monitor/`), JSON Lines protocol, SQLite v1 persistence, crash recovery, and deterministic `SessionEngine`.

## Phase 2 — Browser Intelligence, Domain Tracking & Classification (COMPLETED)
- Chrome MV3 extension (`extension/`), Rust Native Messaging Host (`native/native-host/` with `OverlappedPipe`), authenticated Named Pipe, parent-child domain attribution, 4-tier classification, and explicit goal mappings.

## Phase 3 — Personal Intelligence, AI Insights & Daily Review Engine (COMPLETED)
- Deterministic daily & weekly analytics (`src/main/services/analytics/`) and SQLite v3 tables (`daily_reports`, `weekly_reports`, `report_recommendations`, `ai_settings`).
- Configurable 22:00 local Daily Review scheduler with missed-report recovery, Windows notification adapter, and duplicate prevention.
- Provider-independent opt-in AI insights (`src/main/services/ai/`), Windows DPAPI credential storage (`safeStorage`), evidence/tone validation, and top-3 recommendation ranking with feedback tracking.
- Context-aware pet (`celebrating` goal milestones + review/error messages), dedicated `Daily Review` page, weekly/multi-day `Insights` page, and opt-in AI & privacy controls in `Settings`.

---

## Phase 4 — Packaging, Onboarding, Diagnostics, Auto-Update & Release Engineering (COMPLETED FOR PRIVATE BETA)
- Unsigned Windows x64 NSIS installer (`electron-builder`) with bundled Rust sidecars, SQLite WASM/migrations, unpacked + ZIP Chrome extension (`0.4.0 Beta`), upgrade data continuity (`%APPDATA%\companion`), and clean HKCU uninstaller script (`build/installer.nsh`).
- Guided First-Run Onboarding wizard (`OnboardingModal`), rotated/scrubbed local crash & diagnostic logging (`DiagnosticsManager`), sanitized JSON export, and single-flight auto-update boundary (`UpdateService` + pre-update SQLite backups).
- Remaining pre-public-GA external steps: Authenticode code signing, publishing release artifacts for `electron-updater`, and submitting the extension `.zip` to the Chrome Web Store.

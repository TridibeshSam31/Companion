# COMPANION — Phase Roadmap

> **Status:** **Phases 0–5** are implemented (`v0.5.0` Internal Beta Release Candidate packaged); external human beta soak, code signing, release hosting, and Chrome Web Store submission remain before public launch.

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

---

## Phase 5 — Private Beta Validation & Product Hardening (COMPLETED — `v0.5.0` RC)
- Tracking accuracy fixes: hidden top-level window for `WM_POWERBROADCAST` delivery (`windows_events.rs`), Modern Standby S0ix wall-clock sleep recovery (`monitor.rs`), Electron `powerMonitor` defense-in-depth, parent-browser + child-domain Goal double-counting elimination, and child browser crash recovery.
- Resource optimization & stability: removed 60fps DWM GPU compositing on passively `idle`/`sleeping` transparent Pet SVGs, paused hidden Dashboard 5s SQLite polling, skipped eager Kokoro warm-up when voice is muted/disabled, fixed packaged `isDev` flag, and bounded `CatDialogueManager` ID sets.
- UX & AI hardening: Onboarding wizard step-reset race guard, packaged Settings extension wording, AI validator `hours`/`hrs` check, and complete Phase 5 validation/backlog/feedback documentation.

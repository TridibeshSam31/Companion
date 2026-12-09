# COMPANION — Architecture Overview (Phase 1)

## 1. Multi-Process & Sidecar Architecture

```
Windows Operating System (Win32 APIs)
        │
        ▼
Rust Activity Monitor Sidecar (native/activity-monitor/)
  - GetForegroundWindow + GetWindowThreadProcessId + QueryFullProcessImageNameW
  - GetLastInputInfo (idle threshold)
  - WTSRegisterSessionNotification (lock/unlock)
  - WM_POWERBROADCAST (sleep/wake)
        │
        │ Versioned JSON Lines Protocol over stdio (docs/PROTOCOL.md)
        ▼
Electron Main Process (src/main/)
  ├── ActivityMonitorService (sidecar lifecycle, recovery, pause/resume)
  ├── SessionEngine (deterministic timestamp & monotonic interval state machine)
  ├── CompanionSqliteDatabase (sql.js WASM SQLite + migrations + atomic disk writes)
  ├── PetStateManager (monitoring state -> neutral pet mood mapping)
  ├── DashboardWindowManager (singleton focus/restore)
  ├── PetWindowManager (transparent, non-focusable, persisted workArea position)
  ├── TrayManager (native tray icon + quick actions)
  └── Validated IPC Router (src/main/ipc/index.ts)
        │
        │ contextBridge (window.companionApi)
        ▼
Sandboxed Preload (src/preload/index.ts) ──► React Renderer (src/renderer/)
                                               ├── Dashboard (index.html)
                                               └── Floating Pet (pet.html)
```

## 2. Directory Responsibilities
- `native/activity-monitor/` — Rust Windows activity sidecar crate (`config.rs`, `protocol.rs`, `foreground.rs`, `idle.rs`, `session.rs`, `windows_events.rs`, `monitor.rs`, `main.rs`).
- `src/shared/` — Shared TypeScript interfaces, IPC channel constants, runtime validators, and duration helpers.
- `src/main/database/` — Versioned SQLite migrations and `CompanionSqliteDatabase` (`sql.js` with atomic temp-file rename persistence).
- `src/main/monitoring/` — Protocol validator, deterministic `SessionEngine`, and `ActivityMonitorService`.
- `src/main/pet/` — `PetStateManager` mapping real monitoring/idle/lock/error state to neutral pet states.
- `src/main/windows/` & `src/main/tray/` — Dual-window lifecycle, display clamping, and system tray.
- `src/preload/` — Single-file CJS preload bundle exposing narrow typed `window.companionApi`.
- `src/renderer/` — React UI (`app/`, `components/`, `layouts/`, `features/`, `lib/`, `mock-data/`, `styles/`, `types/`).

## 3. SQLite Persistence & Crash Recovery
- Stored locally at `path.join(app.getPath('userData'), 'companion.db')`.
- Tables: `activity_sessions`, `applications`, `activity_events`, `user_settings`, `schema_migrations`.
- On startup, `recoverUnfinishedSessions` closes any `ended_at IS NULL` rows left from an unexpected crash using their last `updated_at` (`end_reason = 'recovery'`), ensuring zero downtime inflation and zero negative durations.

## 4. Build Pipeline
- **Rust Sidecar:** `scripts/build-rust.mjs` compiles `native/activity-monitor` and stages `dist/native/companion-activity-monitor.exe`.
- **Electron Main & Preload:** `scripts/build-electron.mjs` bundles `dist/main/index.js`, `dist/preload/index.js`, and copies `dist/main/sql-wasm.wasm`.
- **Renderer:** `vite build` compiles `dist/renderer/index.html` and `dist/renderer/pet.html` with strict production CSP.

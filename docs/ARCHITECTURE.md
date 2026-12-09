# COMPANION — Architecture Overview (Phase 2)

## 1. Multi-Process & Browser Intelligence Architecture

```
Windows Operating System (Win32 APIs)          Chrome MV3 Extension (extension/)
        │                                               │ tabs / windows / idle
        ▼                                               ▼
Rust Activity Monitor (native/activity-monitor)  Rust Native Host (native/native-host)
        │ JSON Lines (stdio)                            │ Authenticated Named Pipe
        └──────────────────────┬────────────────────────┘
                               ▼
                 Electron Main Process (src/main/)
                   ├── ActivityMonitorService (sidecar + pipe lifecycle, recovery)
                   ├── SessionEngine (foreground/idle/lock/sleep intervals)
                   ├── BrowserSessionEngine (parent-child domain attribution)
                   ├── ClassificationEngine (override -> rule -> default -> unknown)
                   ├── CompanionSqliteDatabase (sql.js v2 schema + atomic writes)
                   ├── PetStateManager (state -> neutral pet mood)
                   ├── DashboardWindowManager & PetWindowManager
                   └── Validated IPC Router (src/main/ipc/index.ts)
                               │ contextBridge (window.companionApi)
                               ▼
                   Sandboxed Preload -> React Renderer (src/renderer/)
```

---

## 2. Parent-Child Browser Session Attribution (No Double Counting)
- `activity_sessions` tracks foreground Windows applications (`Code.exe`, `chrome.exe`, etc.).
- `browser_sessions` attaches website intervals (`github.com`, `youtube.com`) to the currently active browser `activity_session` via `parent_activity_session_id` (`FOREIGN KEY ... ON DELETE CASCADE`).
- **Time invariant:**
  - `TodayActivitySummary.activeSeconds` sums `activity_sessions` **only** (`Chrome 60m + VS Code 30m = 90m`, never `90m + 60m`).
  - `BrowserSessionEngine` ensures child domain intervals can only start while a browser parent interval is active, clamps child end times when the parent closes (`application_changed`, `idle_threshold`, `workstation_locked`, `system_suspend`, `tracking_paused`, `application_shutdown`), and rejects background-tab/incognito/excluded-domain activity.
  - `getCategoryBreakdown()` splits each browser session's duration across its child domain categories plus any unattributed remainder so category totals equal `activeSeconds`.

---

## 3. SQLite Schema (Version 2)
Stored locally at `path.join(app.getPath('userData'), 'companion.db')` with `PRAGMA foreign_keys = ON`:
- **Phase 1 tables:** `activity_sessions`, `applications`, `activity_events`, `user_settings`, `schema_migrations`
- **Phase 2 additions:**
  - `user_settings.browser_tracking_enabled`
  - `browser_sessions` (`id`, `browser_name`, `domain`, `parent_activity_session_id`, `started_at`, `ended_at`, `duration_seconds`, `end_reason`, `created_at`)
  - `domain_rules` (`id`, `domain_pattern`, `display_name`, `category`, `is_enabled`, `created_at`, `updated_at`)
  - `browser_connections` (`id`, `browser_name`, `connection_status`, `connected_at`, `disconnected_at`)
  - `activity_classifications` (`id`, `target_type`, `target_identifier`, `category`, `confidence`, `classification_source`, `created_at`, `updated_at`)
  - `goals` & `goal_mappings` (exclusive `target_type + target_identifier` unique index so an interval never double-counts across multiple goals)

---

## 4. Build Pipeline
- **Rust Sidecars (`scripts/build-rust.mjs`):** Builds `companion-activity-monitor.exe` and `companion-native-host.exe` into `dist/native/`.
- **Electron Main & Preload (`scripts/build-electron.mjs`):** Bundles `dist/main/index.js`, `dist/preload/index.js`, and copies `dist/main/sql-wasm.wasm`.
- **Renderer (`vite build`):** Compiles `dist/renderer/index.html` and `dist/renderer/pet.html` with strict CSP.
- **Chrome Extension (`scripts/build-extension.mjs`):** Bundles `extension/dist/{background.js,popup.js,popup.html,popup.css,manifest.json,icons/*}`.

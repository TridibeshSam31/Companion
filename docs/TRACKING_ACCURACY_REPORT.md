# COMPANION — Phase 5 Tracking Accuracy Audit & Validation Report

**Target Release:** `0.5.0` Beta RC  
**Audit Scope:** Rust monitor (`native/activity-monitor/src/`), `SessionEngine`, `BrowserSessionEngine`, `CompanionSqliteDatabase`, and `DailyAggregationService`

---

## 1. Defects Identified & Resolved During Audit

1. **`P1` Windows Sleep/Wake Broadcast Drop (`HWND_MESSAGE`):**
   - *Cause:* [`windows_events.rs`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/native/activity-monitor/src/windows_events.rs) created its hidden listener window with `HWND_MESSAGE`. On Windows, message-only windows never receive top-level `WM_POWERBROADCAST` sleep/resume notifications, and S0ix Modern Standby machines can freeze monotonic clocks differently across sleep.
   - *Fix:* Switched `WindowsEventListener` to an unshown hidden top-level window (`parent = null_mut()`), added wall-clock jump detection in [`monitor.rs`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/native/activity-monitor/src/monitor.rs) (`>= max(30s, 15x poll)` synthesizes `PowerSuspend` at last poll timestamp + `PowerResume`), and wired Electron `powerMonitor` (`suspend`, `resume`, `lock-screen`, `unlock-screen`) into `ActivityMonitorService` in [`src/main/index.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/index.ts).
2. **`P1` Goal Dual-Mapping Double Counting (`chrome` + `github.com`):**
   - *Cause:* Both `CompanionSqliteDatabase.getGoals()` and `computeGoalProgressForWindow()` summed `mappedApplications` and `mappedDomains` independently even when both a parent browser (`chrome`) and child domain (`github.com`) belonged to the same Goal.
   - *Fix:* Subtracted same-goal attributed child domain seconds from parent browser totals in [`sqlite-database.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/database/sqlite-database.ts) and [`goal-progress.service.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/analytics/goal-progress.service.ts).
3. **`P2` Crash Recovery Lost Open Child Browser Intervals:**
   - *Cause:* `recoverUnfinishedSessions()` recovered parent `activity_sessions` up to `updated_at`, while closing orphaned open `browser_sessions` at `started_at` (`0s`).
   - *Fix:* Bounded recovered open `browser_sessions` against their recovered parent activity session end time without exceeding parent duration.

---

## 2. Scenario A–E Validation Matrix (Expected vs Actual)

| Scenario | Test Method | Expected Behavior | Actual Measured Result | Status |
|---|---|---|---|---|
| **A: Foreground App Duration (`10m` / `600s`)** | Deterministic timestamp simulation (`phase5-validation-and-accuracy.test.ts`) + live 32s packaged `COMPANION.exe` wall-clock run | Exact elapsed foreground time recorded (`600s` simulated; live packaged matches wall clock within poll cadence) | Deterministic: `600s` expected vs `600s` recorded; Live packaged (`task-2557`): `32s` expected vs `32s` recorded (`companion` + `antigravity-ide`) | **VERIFIED (Deterministic + Short Live)**; Full 10m human workstation test pending external beta |
| **B: Dashboard Closed / Tray Continuation** | Live packaged `COMPANION.exe` (`task-2557` & `task-2297`) after `window.close()` | Monitoring & SQLite persistence continue identically while Dashboard window is closed to tray | `32s` continuous tray window logged `32s` delta (`activeSeconds: 13s → 45s`, `lastHeartbeatAt` updated) | **VERIFIED (Live Packaged)** |
| **C: Windows Lock / Unlock Exclusion** | Deterministic `workstation_locked` (`300s`) simulation | `300s` recorded in `lockedSeconds` (`5m`), `0s` added to active applications | `lockedSeconds: 300`, `activeSeconds` excluded lock span cleanly | **VERIFIED (Deterministic)**; Live interactive Ctrl+Alt+Del OS test requires human beta |
| **D: System Sleep / Wake Recovery** | Fixed `HWND_MESSAGE` + S0ix wall jump detector + `powerMonitor` + deterministic `14,400s` (`4h`) sleep simulation | Sleep span excluded completely from `activeSeconds` even when monotonic clock freezes | Deterministic `14,400s` sleep gave `0s` active attribution; S0ix + `WM_POWERBROADCAST` fixes compiled into `companion-activity-monitor.exe` | **VERIFIED (Deterministic + Binary Fix)**; Physical sleep/wake hardware test requires human beta |
| **E: Browser + Desktop Switching & No Double Counting** | Live Chrome Native Host integration + deterministic `600s` Chrome (`300s github.com`, `180s youtube.com`, `120s` unattributed) mapped to single goal with `chrome` + `github.com` | Browser active `600s`, Categories `300s` learning + `180s` entertainment + `120s` neutral, Goal `600s` (never `900s`) | Exact match: `browserActiveSeconds: 600`, Goal `trackedSecondsToday: 600` (`10m`) | **VERIFIED (Deterministic + Pipe Integration)**; Full multi-tab browsing human QA pending beta |

---

## 3. Remaining Known Precision Boundary
- **Idle Threshold Lookback (`60s`):** When a user stops input at `T`, `IdleStarted` fires at `T + 60s` once `GetLastInputInfo()` reaches `idle_threshold_seconds`. Those initial `60s` remain credited to the foreground interval prior to idle detection (documented deterministic trade-off to avoid rewriting past intervals across midnight boundaries).
- **External Human Validation Required:** Interactive 10-minute foreground app stopwatch comparison, physical OS lock/unlock, and physical S0/S3 sleep/wake testing remain on the private beta human test protocol.

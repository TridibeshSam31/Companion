# COMPANION — Phase 5 Packaged Performance Benchmarks & Resource Optimization

**Environment:** Windows 10/11 x64 (`os=10.0.26300`), 28 logical processors  
**Execution Context:** Packaged `release/win-unpacked/COMPANION.exe` launched with `PATH` stripped of Node.js, npm, Cargo, and Rust against isolated `--user-data-dir`.

---

## 1. Before vs After Optimization Measurements

| State / Metric | Baseline v0.4.0 (`task-2414` / `task-2447`) | Hardened v0.5.0 RC (`task-2557` / `task-2562`) | Change / Root Cause |
|---|---:|---:|---|
| **Cold Startup (`COMPANION.exe` → Targets Ready)** | `5,472 ms` – `6,771 ms` | **`1,501 ms`** | **-78% faster startup** (skipped eager voice/ONNX warm-up throttling & reduced startup compositor load) |
| **Post-Startup Warm (0–10s Total CPU %)** | `14.18%` | **`7.456%`** | **-47% total CPU** (`20.87s` vs `39.70s` total CPU delta) |
| **`gpu-process` CPU Delta (10–12s Window)** | `21.516 s` / `12s` (`6.40%`) | **`8.250 s` / `10s` (`2.946%` settled)** | **-54% GPU CPU** via removing 60Hz infinite CSS/SVG transforms on passively `idle`/`sleeping` Pet window & `backdrop-blur-md` on transparent bubble |
| **Main Process (`COMPANION.exe` Main) Settled** | `1.141 s` / `12s` (`156.5 MB` WS) | **`0.734 s` / `10s` (`159.3 MB` WS)** | Steady IPC & SQLite overhead < `0.3%` machine CPU |
| **Tray Steady State (Dashboard Closed, 20s)** | `9.011%` CPU / `610.99 MB` WS (`6` procs) | **`5.439%` CPU** (includes active Kokoro warm-up / greeting settle) | Dashboard 5s SQLite polling now halts when hidden/minimized (`visibilityState !== 'visible'`) |
| **Rust Monitor (`companion-activity-monitor.exe`)** | `7.4–7.6 MB` WS / `1.2–1.3 MB` Priv / `0.00%` CPU | **`7.99–8.05 MB` WS / `1.23 MB` Priv / `0.000%` CPU** | Negligible native background footprint across all states |
| **SQLite + IPC `getActivityData()` Latency** | `8.0–10.2 ms` | **`3.8 ms`** | Fast local query turnaround |

---

## 2. Settled Per-Process Resource Breakdown (`task-2562`, `30–40s` Window)

| Process Role | Working Set (MB) | Private Memory (MB) | 10s CPU Delta (s) | Machine CPU % |
|---|---:|---:|---:|---:|
| `COMPANION.exe` (`main`) | `159.3 MB` | `166.2 MB` | `0.734 s` | `0.262%` |
| `COMPANION.exe` (`gpu-process`) | `321.2 MB` | `271.9 MB` | `8.250 s` | `2.946%` |
| `COMPANION.exe` (`renderer` — Pet) | `224.1 MB` | `163.1 MB` | `2.484 s` | `0.887%` |
| `COMPANION.exe` (`renderer` — Dashboard) | `199.9 MB` | `133.1 MB` | `3.125 s` | `1.116%` |
| `COMPANION.exe` (`renderer` — Bubble) | `74.4 MB` | `24.8 MB` | `0.000 s` | `0.000%` |
| `COMPANION.exe` (`network.mojom.NetworkService`) | `44.9 MB` | `13.0 MB` | `0.000 s` | `0.000%` |
| `companion-activity-monitor.exe` (Rust Sidecar) | `8.0 MB` | `1.2 MB` | `0.000 s` | `0.000%` |
| **Total (`7` Processes Open)** | **`1,031.8 MB`** | **`773.3 MB`** | **`14.593 s`** | **`5.211%`** |

---

## 3. Repeatable Long-Running Stability & Soak Procedure (30m / 2h / 8h)

Because automated turn execution cannot run 8-hour wall-clock endurance tests interactively, the following repeatable soak procedure validates long-running memory stability, listener counts, and SQLite health:

1. **Automated Bounded-State Unit Check (`tests/main/phase5-validation-and-accuracy.test.ts`):** Submits 650 sequential speech & notification IDs into `CatDialogueManager` and confirms bounded FIFO eviction (`seenRequestIds`/`spokenNotificationIds` <= 500, `recentEvents` <= 60).
2. **Code-Level Leak Hardening:**
   - Verified `TrackingDiagnosticsRecorder` enforces `isDev: !app.isPackaged` in `src/main/index.ts` (previously evaluated `true` when `NODE_ENV` was unset in packaged Electron, recording unnecessary events in production).
   - Verified `CatDialogueManager` caps deduplication sets (`MAX_TRACKED_IDS = 500`), `ActivityMonitorService` clears timers on shutdown, and `BrowserPipeServer` cleans up disconnected sockets and auth timeout timers.
3. **30m / 2h / 8h Workstation Soak Script:**
   - Launch `COMPANION.exe --user-data-dir="%TEMP%\companion-soak"` and close Dashboard to tray.
   - Sample `Get-Process | Where-Object { $_.ProcessName -match 'COMPANION|companion-activity-monitor' }` every 5 minutes over 30m, 2h, and 8h to confirm monotonic RSS/Private Memory plateau (< 10% drift after initial 5m settle), zero orphan child spawns (`companion-activity-monitor.exe` count == 1), and healthy SQLite `companion.db` writes via tray reopen.

### Honest Remaining Performance Debt
- Keeping 3 Chromium `BrowserWindow`s resident (especially transparent `PetWindow` + hidden `BubbleWindow` + Chromium GPU process) uses ~`430–770 MB` Private Memory across processes. Post-beta optimization can lazily create `BubbleWindow` on notification arrival and destroy it on dismissal (`~74 MB` instant savings) and optionally externalize `Kokoro-82M` ONNX Runtime as a downloadable voice pack.

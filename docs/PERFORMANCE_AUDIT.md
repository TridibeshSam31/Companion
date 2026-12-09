# COMPANION — Phase 4 Packaged Performance & Resource Audit

All metrics below were measured directly from the installed Windows x64 NSIS binary (`COMPANION.exe` `0.4.0`, running offline from Node/npm/Cargo/Rust stripped `PATH` against an isolated `--user-data-dir` on a 28-logical-processor Windows workstation).

---

## 1. Packaged Artifact Footprints

| Artifact | Path | Measured Size |
|---|---|---|
| NSIS Setup Installer | `release/COMPANION-Setup-0.4.0-win-x64.exe` | `270,268,162` bytes (~257.7 MB) |
| Blockmap | `release/COMPANION-Setup-0.4.0-win-x64.exe.blockmap` | `270,966` bytes |
| Main Electron Executable | `release/win-unpacked/COMPANION.exe` | `190,557,184` bytes (~181.7 MB) |
| ASAR Bundle | `release/win-unpacked/resources/app.asar` | `199,769,125` bytes (~190.5 MB) |
| Activity Monitor Sidecar | `release/win-unpacked/resources/bin/companion-activity-monitor.exe` | `379,904` bytes (~371 KB) |
| Native Messaging Host | `release/win-unpacked/resources/bin/companion-native-host.exe` | `344,576` bytes (~337 KB) |
| Chrome Extension Package | `release/win-unpacked/resources/extension-package/companion-chrome-extension-0.4.0-beta.zip` | `176,175` bytes (~172 KB) |

---

## 2. Measured Startup, IPC & Database Latency

| Metric | Observed Measurement | Notes |
|---|---|---|
| Cold Startup Time (Launch 1) | `5,472 ms` | Time from `COMPANION.exe` spawn to Dashboard, Floating Pet, and Bubble targets ready on isolated userData. |
| Cold IPC + SQLite Snapshot (`getAppState` + `getActivityData`) | `8.00 ms` | Measured inside Chromium renderer over `contextBridge` IPC after first launch settle. |
| Warm Restart `getActivityData` (Launch 2) | `9.30 ms` | Includes SQLite v8 schema query + recent session/summary projection. |
| Diagnostic Log Size (2 launches + update check) | `3,022` bytes (`10` lines) | Verified rotation limit (`512 KB x 4` files) & `14`-day pruning in automated tests. |

---

## 3. Process Count, CPU & Memory Usage (8-Second Tray Monitoring Window)

Measured via `Get-Process` over an 8-second continuous background monitoring period after closing the Dashboard window to the system tray (28 logical processors; Kokoro neural TTS engine warming up on initial launch):

| Process | PID | CPU Delta (8s) | Machine CPU % | Working Set (MB) | Private Memory (MB) |
|---|---:|---:|---:|---:|---:|
| `COMPANION.exe` (Main / Kokoro warm-up) | 17516 | `5.2656 s` | `2.35%` | `184.12 MB` | `146.32 MB` |
| `COMPANION.exe` (GPU / Compositor) | 23404 | `2.4688 s` | `1.10%` | `132.24 MB` | `75.31 MB` |
| `COMPANION.exe` (Renderer — Pet/Bubble) | 39436 | `0.8594 s` | `0.38%` | `162.17 MB` | `169.86 MB` |
| `COMPANION.exe` (Renderer — Hidden/Helper) | 4280 | `0.0000 s` | `0.00%` | `74.30 MB` | `23.95 MB` |
| `COMPANION.exe` (Network Utility) | 31736 | `0.0156 s` | `0.01%` | `46.74 MB` | `13.38 MB` |
| `companion-activity-monitor.exe` (Rust Sidecar) | 35748 | `0.0000 s` | `0.00%` | `7.36 MB` | `1.30 MB` |
| **Total (6 Processes)** | — | **`8.6094 s`** | **`3.84%`** | **`606.93 MB`** | **`430.12 MB`** |

---

## 4. Assessment & Future Optimization Opportunities

- **Native Tracking Efficiency:** The Rust activity monitor consumes `7.36 MB` working set (`1.30 MB` private) and `0.00%` measurable CPU during steady 1-second foreground/idle polling — negligible background overhead.
- **Size & First-Run Warm-Up Trade-Off:** Bundling `onnxruntime-node` and `@huggingface/transformers` inside the installer increases setup size (`~257.7 MB`) and produces the brief `2.35%` main-process CPU spike observed while warming Kokoro-82M. Post-beta optimization can make neural TTS an optional downloadable voice pack if a sub-100 MB installer is desired.

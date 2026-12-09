# COMPANION — Phase 4 Production QA Report

**Version tested:** `0.4.0` Beta (`release/COMPANION-Setup-0.4.0-win-x64.exe`)  
**Environment:** Windows 10/11 x64 (`os=10.0.26300`)

---

## 1. Automated Verification Pipeline (`npm run check`)

- **TypeScript (`tsc --noEmit`):** Strict mode verified across renderer (`tsconfig.json`), main/preload (`tsconfig.electron.json`), and Chrome extension (`extension/tsconfig.json`).
- **ESLint (`eslint src extension/src tests scripts`):** 0 errors, 0 warnings.
- **Rust Sidecar & Native Host (`cargo test`):** 10 / 10 passed (`companion-activity-monitor` 8/8, `companion-native-host` 2/2).
- **Vitest Suite (`tests/`):** 13 test files, 66 tests passed covering:
  - Phase 1 Rust sidecar + SQLite v1–v8 migrations + session recovery + Windows binary integration (`windows-native-host-integration.test.ts`).
  - Phase 2 Chrome Native Messaging Named Pipe + parent-child domain attribution + 4-tier classification (`browser-tracking-and-classification.test.ts`).
  - Phase 3 deterministic analytics + DPAPI credentials + OpenAI consent adapter + missed daily review recovery (`phase3-intelligence-and-reports.test.ts`).
  - Cat interaction, Single Speech Authority (`CatDialogueManager`), SAPI5 lifecycle & Kokoro WAV synthesis (`cat-notification-and-sound.test.ts`, `cat-interaction-ui.test.tsx`).
  - Phase 4 `DiagnosticsManager` scrubbing/rotation/pruning, `UpdateService` single-flight/pre-update SQLite backup/404 header sanitization, `onboardingCompleted`/`crashReportingOptIn` persistence, extension ZIP verification (`phase4-release-diagnostics-update.test.ts`, `phase4-onboarding-settings.test.tsx`, `production-build.test.ts`).

---

## 2. Live Packaged NSIS Application QA Results

Tested using the actual NSIS installer (`COMPANION-Setup-0.4.0-win-x64.exe /S /D=...`) installed to a clean directory and launched with `PATH` stripped of Node.js, npm, Cargo, and Rust (`--user-data-dir` isolated):

| Test Case | Outcome | Evidence |
|---|---|---|
| Clean NSIS Silent Installation (`/S /D=...`) | **VERIFIED** | Exit code `0`; staged `COMPANION.exe`, `Uninstall COMPANION.exe`, `resources/bin/*.exe`, `resources/extension/`, and `resources/extension-package/*.zip`. |
| Launch Without Node/Rust/Dev Tools (`isPackaged: true`) | **VERIFIED** | Cold launch `5,472 ms`; Dashboard, Floating Pet, and Bubble targets initialized cleanly (`hasRequire: false`, `hasProcess: false`, `hasCompanionBridge: true`). |
| First-Run Onboarding Experience | **VERIFIED** | Launch 1 (`onboardingCompleted: false`) displayed the Onboarding modal; `completeOnboarding(...)` persisted settings cleanly across reload and restart. |
| Sidecar Activity Monitoring in Packaged App | **VERIFIED** | Spawned `resources/bin/companion-activity-monitor.exe`; `monitoringStatus: "active"`; attributed live foreground windows and persisted `todayActiveSeconds` (`3s` → `19s`) across close-to-tray and restart. |
| Dashboard Reload Speech Silence | **VERIFIED** | `Page.reload` inside Dashboard renderer did **not** replay Cat startup greetings (`speechEventsCountAfterReload: 0`). |
| Close Dashboard to System Tray | **VERIFIED** | Closing Dashboard kept `COMPANION.exe` + `companion-activity-monitor.exe` active in tray and recording sessions. |
| Restart Continuity & Onboarding Suppression | **VERIFIED** | Launch 2 restored `onboardingCompleted: true`, suppressed onboarding modal (`onboardingModalVisible: false`), preserved SQLite sessions (`sessionsCount: 2`), and kept Cat non-intrusive (`dashboardAutoOpenedOnLaunch2: false`). |
| Auto-Update Boundary & Error Handling | **VERIFIED** | `getUpdateStatus()` reported configured feed; failed 404 check returned safe error state without crashing or interrupting monitoring; `UpdateService` further hardened to strip HTTP `Headers:`/`set-cookie`. |
| Diagnostics Log Hygiene | **VERIFIED** | Created `userData/logs/companion.log` (`3,022` bytes, `10` lines) with zero leaked API keys or raw session tokens. |
| Clean Uninstallation (`Uninstall COMPANION.exe /S _?=...`) | **VERIFIED** | Exit code `0`; `COMPANION.exe` and `resources/` removed completely while `userData/companion.db` remained preserved (`deleteAppDataOnUninstall: false`). |

---

## 3. Items Requiring Interactive / External Release Action

1. **Interactive Visual / Audio Human Walkthrough:** Interactive NSIS wizard GUI, live Windows desktop Cat dragging across multi-monitor DPI edges, SAPI5/Kokoro audible speaker quality check, and interactive tray right-click menu inspection should be performed on a target Windows desktop before wide distribution.
2. **Code Signing & Release Hosting:** Sign installer/executables with an Authenticode certificate, and publish `COMPANION-Setup-0.4.0-win-x64.exe` + `latest.yml` + `.blockmap` (or set `COMPANION_UPDATE_URL`) before promoting from Private Beta to Public Release.
3. **Chrome Web Store Submission:** Load unpacked from `resources/extension/` (or install beta ZIP) for internal beta; upload `dist/extension/companion-chrome-extension-0.4.0-beta.zip` to the Chrome Web Store Developer Dashboard and publish the final extension ID before end-user rollout.

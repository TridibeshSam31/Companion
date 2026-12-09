# COMPANION — Phase 4 Production Readiness Audit Report

**Audit Date:** 2026-12-09  
**Target Version:** `0.4.0` (`0.4.0-beta.1` beta release target)  
**Platform:** Windows 10 / Windows 11 (x64)

---

## 1. Existing Architecture Verification

- **Electron Main & Preload:** Uses `esbuild` (`scripts/build-electron.mjs`) targeting `dist/main/index.js` and single-file CJS `dist/preload/index.js`, staging `sql-wasm.wasm` next to `dist/main/index.js`.
- **Renderer:** Uses Vite (`vite.config.ts`) building `index.html`, `pet.html`, and `bubble.html` into `dist/renderer/` with strict production CSP (`script-src 'self'; media-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'`).
- **Rust Sidecars:** `native/activity-monitor` (`companion-activity-monitor.exe`) and `native/native-host` (`companion-native-host.exe`) compile cleanly via Cargo into `dist/native/`.
- **Chrome MV3 Extension:** `extension/` builds into `extension/dist/` via `scripts/build-extension.mjs` (`tabs`, `storage`, `nativeMessaging`, `idle`, `incognito: "not_allowed"`).
- **Security Posture:** All `BrowserWindow`s enforce `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`, navigation blocking, IPC sender frame verification, and strict IPC payload validators.

---

## 2. Production Gaps & Risks Identified

| Area | Current Gap / Defect | Risk | Priority | Remediation |
|---|---|---|---|---|
| **Packaging & Installer** | No `electron-builder` config, no Windows `.ico` icon, no NSIS installer, `extraResources` not configured for `dist/native/*.exe` or `extension/dist`, native node addons (`onnxruntime-node`, `sharp`) need `asarUnpack`. | **Critical** | P0 | Add multi-res `build/icon.ico`, `electron-builder` NSIS x64 config, `extraResources`, and `asarUnpack`. |
| **Packaged Model Cache Path** | `KokoroNeuralVoiceEngine` uses default `@huggingface/transformers` cache inside `node_modules/.cache`, which fails on read-only `app.asar` / `Program Files` installs. | **High** | P0 | Configure `@huggingface/transformers` `env.cacheDir` inside writable `app.getPath('userData')/models/kokoro`. |
| **User Data Upgrade Continuity** | Changing `productName` to `COMPANION` moves default `app.getPath('userData')` from `%APPDATA%\companion` to `%APPDATA%\COMPANION`, risking silent loss of existing `companion.db` across upgrades; `native-host` picks `%APPDATA%\companion\browser-ipc-auth.json` first if both exist. | **High** | P0 | Preserve canonical `%APPDATA%\companion` userData path (unless `--user-data-dir` passed) and update `native-host` to choose newest valid auth file across candidate paths. |
| **First-Run Onboarding** | No first-launch onboarding flow exists; new users are dropped straight into Overview without explanation of desktop tracking, browser extension separation, Cat companion, or opt-in AI. | **High** | P1 | Add SQLite Migration v8 (`onboarding_completed`, `crash_reporting_opt_in`) and a skippable multi-step onboarding modal shown once on first run and re-openable from Settings. |
| **Chrome Extension Beta Distribution** | `extension/dist/` is an unpacked directory only; no `.zip` distribution package (`manifest.json` lacks explicit `"version_name"` for beta), limited troubleshooting/reconnect guidance when native host is missing. | **Medium** | P1 | Output versioned beta `.zip` alongside `extension/dist/`, ensure numeric `0.4.0` + `"version_name": "0.4.0 Beta"`, and add explicit troubleshooting/manifest check steps in Settings/Websites. |
| **Auto-Update Infrastructure** | No update service exists (`electron-updater` not installed). | **Medium** | P1 | Implement `UpdateService` wrapping `electron-updater` with non-interrupting checks, single-flight guard, pre-update SQLite backup, graceful unconfigured/offline handling, and UI controls in Settings. |
| **Crash Reporting & Diagnostics** | Diagnostics exist only in-memory in `dev` mode (`TrackingDiagnosticsRecorder`, `CatDialogueManager`); no `uncaughtException`/`unhandledRejection`/`render-process-gone` handlers, no rotated file logs, no user export. | **High** | P1 | Implement `DiagnosticsManager` with secret/PII scrubbing, rotating `userData/logs/` (retention-capped), unhandled error listeners, opt-in crash reporting preference, and JSON diagnostic export in Settings. |
| **Dependency Vulnerabilities** | `npm audit --omit=dev` reports 4 `high` advisories: `tar <=8.0.1` (transitive via `onnxruntime-node`) and `sharp <=0.35.5-rc.1` (transitive via `@huggingface/transformers`, no upstream fix; unused image-processing path in COMPANION). | **Medium** | P1 | Evaluate `npm audit fix` for `tar`; document `sharp` non-reachability & mitigation cleanly in Security Audit. |
| **NSIS Uninstall Cleanup** | Uninstaller needs optional/documented handling of Chrome Native Messaging HKCU registration (`com.companion.native_host`) while preserving user SQLite data by default unless user deletes it. | **Medium** | P2 | Provide clean uninstaller NSIS macro + documented uninstall guide. |
| **Release Docs & QA** | No beta release notes, install/uninstall/troubleshooting docs, privacy notice, performance baselines, or packaged installer QA results exist. | **High** | P2 | Author complete beta release documentation, benchmark packaged app resources, and run full packaged installer QA. |

---

## 3. Prioritized Execution Plan

1. **Dependencies & Build Tooling:** Install `electron-builder` and `electron-updater`; run safe `npm audit fix` where compatible; generate crisp Windows `.ico`/`.png` application icons.
2. **Packaged Path & Runtime Hardening:** Fix `KokoroNeuralVoiceEngine` `cacheDir`, ensure `userData` continuity across upgrades, update `native-host` auth file selection, register `uncaughtException`/`unhandledRejection` crash hooks, and harden external link handling.
3. **NSIS Production Packaging Config:** Configure `electron-builder` (`nsis` target, `extraResources` for Rust binaries & extension package, `asarUnpack`, semantic versioning).
4. **Onboarding, Diagnostics, Auto-Update & Extension Beta:** Implement Migration v8, `DiagnosticsManager` (log rotation + redaction + export), `UpdateService` (`electron-updater` boundary + pre-update SQLite backup), First-Run Onboarding UI, and Extension ZIP packaging + Chrome troubleshooting flow.
5. **Security, Performance & Packaged Installer QA:** Run `npm run check`, package the Windows NSIS installer, install and run the packaged app without Node/Rust/Vite dev dependencies, measure real CPU/RAM/SQLite metrics, test uninstallation, and complete Beta Release Docs.

# COMPANION — Phase 4 Production Security & Dependency Audit

**Version:** `0.4.0` (Beta)  
**Target OS:** Windows 10 / Windows 11 (x64)

---

## 1. Electron & Renderer Hardening Verification

All `BrowserWindow` instances created by COMPANION (`DashboardWindowManager`, `PetWindowManager`, `BubbleWindowManager`) enforce hardened isolation in [`src/main/windows/security.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/windows/security.ts):

- `contextIsolation: true` (verified at runtime in packaged `COMPANION.exe`: `window.companionApi` is an isolated `contextBridge` object).
- `nodeIntegration: false` (verified at runtime in packaged renderer: `typeof require === 'undefined'`, `typeof process === 'undefined'`).
- `sandbox: true` with single-file CommonJS bundled preload ([`dist/preload/index.cjs`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/scripts/build-electron.mjs)).
- `webSecurity: true`, `allowRunningInsecureContent: false`.
- Strict Production CSP (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; media-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`).
- `setWindowOpenHandler` denies all renderer popups; `will-navigate` blocks unexpected off-origin navigation.
- External URL handling (`isAllowedExternalUrl` / `openSafeExternalUrl`) strictly enforces `https:` URLs only (`http:`, `file:`, `javascript:`, `ms-msdt:`, and custom URI schemes are rejected).

---

## 2. IPC, Persistence, Credentials & Telemetry Security

- **IPC Validation ([`src/main/ipc/index.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/ipc/index.ts)):** Every `ipcMain.handle` route checks `senderFrame.url` and validates argument types, strings, dates, bounds, and enums before accessing SQLite or triggering native commands.
- **SQLite Ownership:** Renderer processes have **zero** direct access to SQLite (`sql.js` WASM + `companion.db`), filesystem APIs, or child process spawning.
- **API Key Encryption ([`src/main/services/ai/credential-store.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/ai/credential-store.ts)):** OpenAI API keys are encrypted via Electron `safeStorage` (Windows DPAPI) and stored as base64 ciphertext (`ai_settings.encrypted_api_key_b64`). Plaintext storage is rejected, and keys are never echoed back to the renderer (`hasApiKey: boolean` only).
- **Browser Native Pipe ([`src/main/browser/named-pipe-server.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/browser/named-pipe-server.ts)):** Protected by a per-launch 32-byte CSPRNG `authToken` validated with constant-time `timingSafeEqual` inside a user-scoped Windows Named Pipe (`\\.\pipe\companion-browser-ipc`).
- **Diagnostic & Updater Scrubbing:** [`DiagnosticsManager`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/diagnostics/diagnostics-manager.ts) redacts API tokens (`sk-...`), `Bearer` tokens, `auth_token` fields, and URL query strings/fragments before writing local logs (`userData/logs/`) or exporting JSON bundles. [`UpdateService`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/update/update-service.ts) strips raw HTTP `Headers:` / `set-cookie` payloads from updater failures.
- **Privacy Boundaries:** Zero keylogging, zero screenshots, zero clipboard monitoring, zero microphone access, and zero automatic background uploading of crash reports or AI metrics without explicit user opt-in.

---

## 3. Dependency Vulnerability Audit (`npm audit`)

Ran `npm audit --omit=dev` (production runtime dependency graph) and `npm audit`:

| Package | Severity | Path / Origin | Remediation Status & Assessment |
|---|---|---|---|
| `sharp <=0.35.5-rc.1` | High | `kokoro-js -> @huggingface/transformers -> sharp` | No upstream non-breaking fix yet; COMPANION performs **zero** image processing through `@huggingface/transformers` or `sharp` (text/phoneme TTS path only). |
| `tar <=8.0.1` | High | `onnxruntime-node -> tar` | Install/build-time archive utility inside upstream `onnxruntime-node`; COMPANION never unpacks untrusted tarballs at runtime. |
| `electron <=42.11.15` | Moderate / Low / High | `electron@34.5.8` (resolved in lockfile) | Major Chromium bump (to Electron 42+) deferred beyond Phase 4 stability release; strict sandbox, `contextIsolation`, `nodeIntegration: false`, and strict local CSP mitigate untrusted web content exposure (no arbitrary browsing). |
| Dev-only advisories | Low–Moderate | `vitest`, `tinypool`, `esbuild` | Excluded from packaged production `app.asar` (`devDependencies` not shipped to end users). |

---

## 4. Known Packaging Security Caveat

- **Authenticode Code Signing:** No commercial EV/OV code-signing certificate is configured for this public beta release (`COMPANION-Setup-0.4.0-win-x64.exe`, `COMPANION.exe`, `companion-activity-monitor.exe`, and `companion-native-host.exe` are unsigned). Windows SmartScreen will display an "Unknown publisher" prompt on clean machines until signed prior to wide public distribution.

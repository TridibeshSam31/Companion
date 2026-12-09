# COMPANION — Phase 5 Security & Dependency Follow-Up

**Audit Date:** 2026-12-09  
**Target Release:** `0.5.0` Beta RC

---

## 1. Dependency Vulnerability Re-Audit (`npm audit` & `npm ls`)

1. **`tar <= 8.0.1` (`tar@7.5.24` via `onnxruntime-node@1.21.0` and `electron-builder@26.18.1`):**
   - `npm audit fix` (safe non-breaking mode) could **not** bump `tar@7.5.24` because upstream `onnxruntime-node` and `app-builder-lib` declare `^7.5.x` while upstream patched `node-tar` fixes are `>=8.0.2` (semver major breaking change; `latest: 8.1.6`).
   - **Risk & Exposure Assessment:** COMPANION **never** parses or extracts external `.tar` archives at runtime; `node-tar` is only present transitively inside `onnxruntime-node` / packaging tooling. Risk at runtime: **Negligible**; kept pinned safely to avoid breaking native ONNX/electron-builder packaging.
2. **`sharp <= 0.35.5-rc.1` (`sharp@0.34.5` via `@huggingface/transformers@3.8.1` → `kokoro-js@1.2.1`):**
   - `npm audit` confirms **no upstream fix available** cleanly within `@huggingface/transformers <=4.2.0`.
   - **Risk & Exposure Assessment:** `sharp` image decoding (`libvips`, `libheif`, `librsvg`) is never invoked by COMPANION's text-to-speech pipeline (`KokoroNeuralVoiceEngine` passes short UTF-8 text strings only). Risk: **Low / Non-reachable attack surface**.
3. **`electron@34.5.8` (`<= 42.11.15` advisories) & Dev-Only `vitest`/`tinypool`:**
   - Upgrading Electron from `34.x` to `42.x` or `vitest` to `5.x` requires breaking major dependency upgrades outside a stabilization RC.
   - **Mitigation:** COMPANION loads strictly local bundled HTML/JS (`app.asar` / localhost Vite HMR in dev only) with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP, `setWindowOpenHandler -> deny`, and HTTPS-only external navigation (`isAllowedExternalUrl`). No untrusted remote web origins run inside Electron `BrowserWindow`s.

---

## 2. Runtime & Secret Hardening Follow-Up

- **Updater Error Header Scrubbing:** [`update-service.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/update/update-service.ts) now strips `Headers:` / `set-cookie` payloads returned by GitHub HTTP 404 responses before surfacing status text to UI or logs.
- **Packaged Diagnostics Mode Fix:** [`index.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/index.ts) explicitly passes `isDev: !app.isPackaged` into `ActivityMonitorService`, preventing in-memory dev diagnostic trace accumulation inside packaged production installs when `NODE_ENV` is unset.
- **Named Pipe & Native Host Auth:** Confirmed 32-byte CSPRNG `authToken` (`timingSafeEqual`), 3-second unauthenticated socket timeout, 4x `MAX_BROWSER_MESSAGE_BYTES` buffer drop guard, and `0o600` auth config permissions inside user-scoped AppData.
- **DPAPI & SQLite Backups:** Confirmed `ai_settings.encrypted_api_key_b64` encrypts strictly through Electron `safeStorage` (Windows DPAPI) and `createPreUpdateBackup()` snapshots `companion.db` under `userData/backups/` prior to `quitAndInstall()`.
- **Remaining Signing Gate:** Authenticode signing (`CSC_LINK` / `CSC_KEY_PASSWORD`) remains an external release infrastructure task before wide public rollout.

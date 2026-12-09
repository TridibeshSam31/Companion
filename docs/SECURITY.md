# COMPANION — Security & Privacy Architecture

## 1. Electron Security Configuration
Every `BrowserWindow` created in `src/main/windows/` enforces the following hardened `webPreferences`:

| Setting | Value | Rationale |
| --- | --- | --- |
| `contextIsolation` | `true` | Isolates preload and renderer JavaScript execution contexts. |
| `nodeIntegration` | `false` | Prevents renderer scripts from accessing Node.js APIs. |
| `sandbox` | `true` | Enables Chromium OS-level renderer sandboxing. |
| `webSecurity` | `true` | Enforces same-origin policy and web security checks. |
| `allowRunningInsecureContent` | `false` | Blocks mixed HTTP content inside HTTPS/file contexts. |

### Preload Sandboxing Note
Because `sandbox: true` restricts preload scripts from calling `require()` on relative local modules, `scripts/build-electron.mjs` bundles `src/preload/index.ts` and `src/preload/api.ts` into a single CommonJS output (`dist/preload/index.js`) with only `electron` marked external.

### Exceptions
**None.** Phase 0 has zero exceptions to `contextIsolation`, `nodeIntegration`, or `sandbox`.

---

## 2. Navigation & Popup Restrictions
- `webContents.setWindowOpenHandler(() => ({ action: 'deny' }))` prevents any `window.open()` or `target="_blank"` popups inside Electron windows.
- `will-navigate` listeners block navigation away from the local Vite dev server (`http://localhost:5173`) in dev mode or local `file://` renderer pages in production.

---

## 3. Content Security Policy (CSP)
Both `src/renderer/index.html` and `src/renderer/pet.html` include meta CSP headers, and the main process additionally attaches response headers via `session.defaultSession.webRequest.onHeadersReceived` for production file/local responses:
- Production CSP:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`
- Development CSP (when `VITE_DEV_SERVER_URL` is active): permits `'unsafe-inline'` / `http://localhost:5173` / `ws://localhost:5173` solely for Vite React refresh and HMR.

---

## 4. IPC Validation
All IPC channels are declared in `src/shared/ipc.ts` and validated in `src/main/ipc/index.ts`:
- Channel names are closed string unions (`IpcChannel`).
- Every handler checks `event.senderFrame?.url` against `isAllowedNavigationUrl` and validates input arguments at runtime (`isValidNavSection`, `isValidBoolean`, `isValidPetMoveDelta`, `isValidPetMood`) before mutating window state.
- Raw `ipcRenderer` is never exposed to the renderer; only explicit, narrow async/event methods are exposed on `window.companionApi`.

---

## 5. Privacy Guarantees
COMPANION strictly forbids:
- Keystroke logging or input monitoring.
- Screen captures or screenshot storage.
- Clipboard inspection or history capture.
- Reading private messages, emails, or document contents.
- Covert telemetry or network calls (Phase 0 performs **zero** network telemetry or persistence).

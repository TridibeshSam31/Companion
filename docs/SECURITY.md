# COMPANION — Security & Privacy Architecture (Phase 2)

## 1. Electron Security Configuration
Every `BrowserWindow` created in `src/main/windows/` enforces:

| Setting | Value | Rationale |
| --- | --- | --- |
| `contextIsolation` | `true` | Isolates preload and renderer JavaScript execution contexts. |
| `nodeIntegration` | `false` | Prevents renderer scripts from accessing Node.js APIs. |
| `sandbox` | `true` | Enables Chromium OS-level renderer sandboxing. |
| `webSecurity` | `true` | Enforces same-origin policy and web security checks. |
| `allowRunningInsecureContent` | `false` | Blocks mixed HTTP content inside HTTPS/file contexts. |

- Renderer processes **never** have direct access to SQLite, Named Pipes, registry keys, filesystem APIs, `child_process`, or Windows APIs.

---

## 2. IPC, Sidecar, & Named Pipe Security
- **Renderer IPC (`src/main/ipc/index.ts`):** Every handler validates `event.senderFrame?.url` against `isAllowedNavigationUrl` and strictly validates payload shapes/enums (categories, goal inputs, domain patterns, 32-char Chrome Extension IDs).
- **Navigation & CSP:** `setWindowOpenHandler(() => ({ action: 'deny' }))`, `will-navigate` guards, and strict production CSP (`script-src 'self'; object-src 'none'; frame-ancestors 'none'`).
- **Rust Activity Sidecar (`src/main/monitoring/protocol.ts`):** Versioned JSON Lines schema validation (`protocol_version === 1`).
- **Chrome Native Messaging & Windows Named Pipe (`src/main/browser/`):**
  - Chrome Native Messaging manifest restricts connections to explicit `chrome-extension://<32-char-id>/` origins only (`allowed_origins`).
  - `BrowserPipeServer` listens on a user-scoped Named Pipe (`\\.\pipe\companion-browser-<sha256_16>`) rather than any localhost HTTP port.
  - Each session generates a fresh 32-byte CSPRNG secret (`authToken`) written to `browser-ipc-auth.json` (`0600`) and verified with `crypto.timingSafeEqual` on the mandatory `host_hello` handshake frame.
  - Messages over `32,768` bytes (`MAX_BROWSER_MESSAGE_BYTES`) or containing paths/queries/full URLs in `domain` are rejected by `parseBrowserEvent`.

---

## 3. Privacy Guarantees (Non-Negotiable)
COMPANION **never** collects:
- Keystrokes, screenshots, clipboard contents, passwords, or private messages.
- Full browser URLs, query parameters, URL fragments, page titles, search queries, form inputs, or webpage DOM contents.
- Incognito browser activity (`manifest.json` sets `"incognito": "not_allowed"`, and extension/domain checks explicitly ignore incognito tabs/windows).
- Restricted browser internal pages (`chrome://`, `edge://`, `about:`, `file://`, `chrome-extension://`).
- Cloud telemetry or remote uploads (100% local SQLite storage in `companion.db`).

Users can toggle Windows tracking, toggle browser tracking independently, pause/resume tracking, exclude individual domains (or domains matching patterns), register/unregister the native host, and permanently clear local `browser_sessions` at any time.

# COMPANION — Security & Privacy Architecture (Phase 1)

## 1. Electron Security Configuration
Every `BrowserWindow` created in `src/main/windows/` enforces:

| Setting | Value | Rationale |
| --- | --- | --- |
| `contextIsolation` | `true` | Isolates preload and renderer JavaScript execution contexts. |
| `nodeIntegration` | `false` | Prevents renderer scripts from accessing Node.js APIs. |
| `sandbox` | `true` | Enables Chromium OS-level renderer sandboxing. |
| `webSecurity` | `true` | Enforces same-origin policy and web security checks. |
| `allowRunningInsecureContent` | `false` | Blocks mixed HTTP content inside HTTPS/file contexts. |

- Renderer processes **never** have direct access to SQLite, filesystem APIs, `child_process`, or Windows APIs. All SQLite queries and Rust sidecar spawning occur exclusively in the Electron main process.

---

## 2. Navigation, CSP & IPC Validation
- `setWindowOpenHandler(() => ({ action: 'deny' }))` and `will-navigate` guards block arbitrary popups and external URLs.
- Production HTML enforces `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, and `frame-ancestors 'none'`.
- All IPC handlers in `src/main/ipc/index.ts` check `event.senderFrame?.url` against `isAllowedNavigationUrl` and validate payloads with `isValidNavSection`, `isValidBoolean`, `isValidPetMoveDelta`, `isValidPetMood`, and `isValidMonitorSettingsUpdate`.
- All Rust sidecar JSON Lines events are validated by `parseSidecarEventLine` (`protocol_version === 1`, valid ISO-8601 timestamp, schema checks per event type). Malformed lines are safely rejected.

---

## 3. Privacy Guarantees (Non-Negotiable)
COMPANION **never** collects:
- Keystrokes or input buffers.
- Screenshots or screen pixel buffers.
- Clipboard contents or clipboard history.
- Passwords, private messages, emails, or document bodies.
- Window titles or full browser URLs (omitted in Phase 1).
- Cloud telemetry or external uploads (100% local SQLite storage in `companion.db`).

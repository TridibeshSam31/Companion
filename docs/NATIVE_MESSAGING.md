# COMPANION — Chrome Native Messaging & Browser Protocol (Phase 2)

## 1. Architecture Overview

```
Chrome MV3 Extension (extension/src/background/service-worker.ts)
        │  chrome.runtime.connectNative("com.companion.native_host")
        │  4-byte little-endian length-prefixed UTF-8 JSON (Chrome stdio)
        ▼
Native Messaging Host (native/native-host / dist/native/companion-native-host.exe)
        │  1. Reads %APPDATA%\companion\browser-ipc-auth.json (pipeName + 64-hex authToken)
        │  2. Connects to \\.\pipe\companion-browser-<hash>
        │  3. Sends hello frame + verifies authToken (timingSafeEqual)
        │  Newline-delimited JSON (protocol_version: 1)
        ▼
Electron Main Process — BrowserPipeServer (src/main/browser/named-pipe-server.ts)
        │  Validates via parseBrowserEvent() -> Domain only, max 32 KiB
        ▼
BrowserSessionEngine -> SQLite (browser_sessions, browser_connections)
```

---

## 2. Framing Details

- **Chrome ↔ Native Host:** Standard Chrome Native Messaging binary framing: 4-byte unsigned little-endian length prefix (`u32::from_le_bytes`) followed by UTF-8 JSON payload, strictly bounded to `32,768` bytes (`MAX_BROWSER_MESSAGE_BYTES`).
- **Native Host ↔ Electron Main:** Newline-delimited JSON (NDJSON) over a user-scoped Windows Named Pipe (`\\.\pipe\companion-browser-<sha256_16>`). No unauthenticated localhost HTTP/WebSocket ports are opened.

---

## 3. Authenticated Named Pipe Handshake

1. `BrowserPipeServer.start()` generates a fresh 32-byte cryptographic random hex secret (`authToken`) per app launch and writes `{ pipeName, authToken, pid, updatedAt }` to `browser-ipc-auth.json` inside Electron's `userData` directory.
2. When `companion-native-host.exe` connects, its **first message** must be:
   ```json
   {
     "protocol_version": 1,
     "type": "host_hello",
     "auth_token": "<64-hex-token>"
   }
   ```
3. `BrowserPipeServer` checks the token using constant-time `crypto.timingSafeEqual`. Unauthenticated sockets are disconnected immediately (or after a 3s timeout).
4. Once authenticated, Electron pushes live `companion_status` snapshots (`tracking_enabled`, `browser_tracking_enabled`, `paused`, `today_browser_seconds`, `excluded_domains`) to the extension and accepts validated `BrowserEvent` messages + popup control actions (`open_dashboard`, `pause`, `resume`).
5. If Electron is closed or unreachable, the host returns `{ "type": "companion_status", "connected": false, "tracking_enabled": false, ... }` to Chrome so the extension accurately displays **Unavailable** and never fabricates recorded sessions.

---

## 4. Browser Event Protocol (`protocol_version: 1`)

Every event follows:
```json
{
  "protocol_version": 1,
  "event_id": "ext-1733734800000-2",
  "type": "browser_domain_changed",
  "timestamp": "2026-12-09T09:00:00.000Z",
  "payload": {
    "browser": "chrome",
    "domain": "github.com",
    "window_focused": true,
    "tab_active": true
  }
}
```

Supported event `type` values (`src/shared/browser-protocol.ts`):
- `browser_connected`
- `browser_disconnected`
- `browser_domain_changed` (payload `domain` must pass `isValidNormalizedDomain` — full URLs, paths, and query parameters are rejected)
- `browser_focus_lost`
- `browser_focus_gained`
- `browser_idle_started`
- `browser_idle_ended`
- `browser_tracking_paused`
- `browser_tracking_resumed`
- `browser_error`

---

## 5. Chrome Native Messaging Registration (Windows)

### Manifest Schema (`com.companion.native_host.json`)
```json
{
  "name": "com.companion.native_host",
  "description": "COMPANION Browser Native Messaging Host",
  "path": "C:\\path\\to\\companion-native-host.exe",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://<32-char-lowercase-a-p-id>/"
  ]
}
```

### Registry Key (Current User, no Admin required)
- Key: `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.companion.native_host`
- Default (`REG_SZ`) value: absolute path to `com.companion.native_host.json`.

### Development vs. Production Registration
- **Never invent a production Chrome Extension ID.**
- **Development (unpacked extension):**
  1. Run `npm run build` (builds `extension/dist/` and `dist/native/companion-native-host.exe`).
  2. Open `chrome://extensions`, enable Developer mode, click **Load unpacked**, and select `extension/dist`.
  3. Copy the 32-character Extension ID from Chrome.
  4. Either paste it into **Settings → Browser Domain Tracking & Native Messaging → Register Host** inside COMPANION, or run:
     ```bash
     npm run register:native-host -- --extension-id <32-char-id>
     ```
- **Production / Installer:** Write the published Chrome Web Store (or fixed-key CRX) Extension ID manifest into the install directory and point `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.companion.native_host` (or `HKLM`) to it during setup; remove the registry key during uninstallation (`reg delete "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.companion.native_host" /f`).

# COMPANION — Rust ↔ Electron JSON Lines Protocol (`v1`)

## 1. Transport & Framing
- **Transport:** Line-delimited JSON (`NDJSON` / JSON Lines) over `stdin` / `stdout`.
- **Direction:**
  - **Sidecar → Electron (`stdout`):** Strictly one valid JSON event object per line (`\n`). Diagnostic logs go to `stderr` only and never mix into `stdout`.
  - **Electron → Sidecar (`stdin`):** Strictly one valid JSON control command per line (`\n`).
- **Protocol Version:** `protocol_version: 1` (required on every event and command).

---

## 2. Sidecar → Electron Events (`stdout`)

Every event shares the common envelope:
```json
{
  "protocol_version": 1,
  "event_id": "evt-1234-1796806800000-1",
  "type": "foreground_changed",
  "timestamp": "2026-12-09T09:00:00.000Z",
  "payload": {}
}
```

### Supported `type` Values

| `type` | `payload` Schema | Semantics |
| --- | --- | --- |
| `monitor_started` | `{ polling_interval_ms, heartbeat_interval_ms, idle_threshold_seconds, monitoring_state }` | Emitted once when sidecar enters main loop. |
| `foreground_changed` | `{ process_id: number, executable: string, application_id: string }` | Emitted only when foreground application changes and user is active. |
| `idle_started` | `{ idle_seconds: number, threshold_seconds: number }` | Emitted once when `GetLastInputInfo` crosses threshold. |
| `idle_ended` | `{ idle_duration_seconds: number }` | Emitted when user input resumes after idle state. |
| `workstation_locked` | `{}` | Emitted on `WTS_SESSION_LOCK`. Stops active accounting. |
| `workstation_unlocked` | `{}` | Emitted on `WTS_SESSION_UNLOCK`. Resets foreground baseline. |
| `system_suspended` | `{}` | Emitted on `PBT_APMSUSPEND`. Closes active interval before sleep. |
| `system_resumed` | `{}` | Emitted on `PBT_APMRESUMEAUTOMATIC` / `PBT_APMRESUMESUSPEND`. |
| `heartbeat` | `{ monitoring_state: string, uptime_ms: number }` | Periodic liveness signal (default every 15s). |
| `monitor_error` | `{ code: string, message: string, recoverable: boolean }` | Non-fatal or fatal sidecar diagnostic event. |

---

## 3. Electron → Sidecar Commands (`stdin`)

```json
{"protocol_version":1,"command":"pause"}
{"protocol_version":1,"command":"resume"}
{"protocol_version":1,"command":"start"}
{"protocol_version":1,"command":"shutdown"}
{"protocol_version":1,"command":"update_config","polling_interval_ms":1000,"heartbeat_interval_ms":15000,"idle_threshold_seconds":60}
```

---

## 4. Resilience & Privacy Guarantees
- Malformed JSON lines, unknown `protocol_version`, invalid timestamps, or invalid payloads are logged and rejected without crashing Electron.
- Duplicate `event_id` messages are ignored idempotently by the `SessionEngine` and `activity_events` unique index.
- The protocol intentionally omits window titles, URLs, keystrokes, screenshots, and clipboard contents.

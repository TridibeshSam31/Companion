# COMPANION — Troubleshooting Guide

---

## 1. Chrome Extension Shows "Disconnected" or "Unavailable"
- Ensure **COMPANION** is running in your Windows System Tray (look for the orange Cat icon near the clock).
- Open **Settings → Browser Extension** inside COMPANION and verify **Browser domain tracking** is enabled.
- Verify the unpacked extension is enabled in `chrome://extensions`.
- Restart Chrome once after installing/re-registering the extension so Chrome initializes the Native Messaging host (`companion-native-host.exe`).

## 2. Activity Tracking Paused or Sidecar Error
- Check the System Tray menu or top status pill in Dashboard to verify tracking is not paused.
- Open **Settings → Diagnostics & Updates** and review **Tracking & Sidecar Diagnostics** (`monitoringStatus`, `lastHeartbeatAt`, `lastPersistError`).
- Verify `<InstallDir>\resources\bin\companion-activity-monitor.exe` was not quarantined by third-party antivirus software.

## 3. Cat Voice Is Silent or Sounds Robotic
- Check **Settings → Cat & Sounds** and verify neither **Mute all** nor **Quiet hours** is active, and **Enable Cat voice** is on.
- Click **Preview / Test voice**. Wait a few seconds on initial launch while Kokoro-82M caches weights under `%APPDATA%\companion\models\`; if offline before initial download, COMPANION automatically falls back to Windows SAPI5.

## 4. Exporting Logs for a Bug Report
- Open **Settings → Diagnostics & Updates** and click **Export Diagnostics JSON**.
- Save and share the JSON bundle — all API keys (`sk-...`), auth tokens, and URL query strings are automatically scrubbed before export.
- Raw rotated logs live at `%APPDATA%\companion\logs\companion.log`.

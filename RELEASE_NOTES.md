# COMPANION v0.4.0 Beta — Release Notes

**Release Date:** December 9, 2026  
**Platform:** Windows 10 / Windows 11 (x64)

---

## Highlights in `0.4.0` Beta

### Desktop Packaging & Windows Release Engineering
- **Standalone Windows NSIS Installer (`COMPANION-Setup-0.4.0-win-x64.exe`):** Bundles Electron runtime, Vite renderer, compiled Rust `companion-activity-monitor.exe` and `companion-native-host.exe` sidecars, SQLite WASM/migrations, and Chrome extension distribution package. Runs cleanly without Node.js, npm, or Rust installed.
- **Upgrade Continuity:** Preserves local user databases under `%APPDATA%\companion\companion.db` across v0.3.x → v0.4.0 upgrades and creates automatic backups before applying updates.
- **First-Run Onboarding Wizard:** Introduces desktop monitoring, separate Chrome extension setup, floating Cat notifications, local storage path, pause controls, optional AI consent, and opt-in diagnostics preferences on initial launch.
- **Diagnostics & Safe Export:** Rotated, secret-scrubbed local diagnostic logs (`userData/logs/companion.log`, capped at 4 files × 512 KB, 14-day retention) with one-click sanitized JSON diagnostic export in **Settings → Diagnostics & Updates**.
- **Safe Auto-Update Boundary:** Single-flight update checker (`UpdateService`) that checks GitHub/configured `HTTPS` feeds without interrupting active monitoring and gracefully handles offline/unconfigured/404 feeds.
- **Clean Uninstaller:** Removes executables, resources, and the `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.companion.native_host` registry entry while preserving `%APPDATA%\companion\companion.db` by default.

### Core Companion Features Included
- **Rust Activity Monitor:** Foreground executable tracking, idle threshold detection, lock/unlock & sleep/wake transitions, independent of dashboard window visibility.
- **Chrome MV3 Beta Extension (`0.4.0 Beta`):** Normalized domain-only browser attribution via authenticated Named Pipe (`OverlappedPipe`).
- **Analytics, Daily Review & Opt-In AI:** Deterministic daily/weekly reports, configurable 22:00 local review + missed recovery, DPAPI-encrypted optional OpenAI insights, and interactive animated orange Cat (`Milo`) with offline neural TTS (`Kokoro-82M`) and Windows SAPI5 fallback.

---

## Known Beta Limitations
- **Unsigned Beta Installer:** Windows Defender SmartScreen will show an "Unknown publisher" notice until Authenticode code signing is added prior to GA.
- **Chrome Web Store Pending:** Install the Chrome extension unpacked from `resources/extension/` (or **Settings → Open Extension Folder**) during private beta until Chrome Web Store review completes.
- **Auto-Update Hosting:** Update checking becomes active once releases are published to `TridibeshSam31/Companion` GitHub Releases (or a custom `HTTPS` feed is supplied via `COMPANION_UPDATE_URL`).

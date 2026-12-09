# COMPANION v0.5.0 Beta Release Candidate — Release Notes

**Release Date:** December 9, 2026  
**Platform:** Windows 10 / Windows 11 (x64)

---

## What's Fixed & Improved in `0.5.0` Beta RC (Phase 5 Hardening)

### Tracking Accuracy & Recovery
- **Windows Sleep & Modern Standby Recovery:** Fixed a Win32 `HWND_MESSAGE` limitation in `companion-activity-monitor.exe` so `WM_POWERBROADCAST` sleep/wake events deliver reliably, added S0ix wall-clock sleep gap detection in `monitor.rs`, and wired Electron `powerMonitor` (`suspend` / `resume` / `lock-screen` / `unlock-screen`) into `ActivityMonitorService`.
- **Goal Mapping Anti-Double-Counting:** Fixed Goal calculation in both SQLite (`getGoals`) and `DailyAggregationService` (`computeGoalProgressForWindow`) so mapping both a browser (e.g., Chrome) and a domain (e.g., `github.com`) to the same goal counts matching domain intervals once instead of twice.
- **Crash Recovery:** Recovering interrupted sessions now preserves elapsed duration on open child `browser_sessions` up to their recovered parent browser session end timestamp.

### Performance, Battery & Stability
- **Lower Idle GPU & Cold Startup Overhead:** Removed 60fps CSS/SVG gradient animations during passive `idle`/`sleeping` Pet states and `backdrop-blur-md` inside transparent windows, paused hidden Dashboard polling when not visible, and skipped eager Kokoro-82M warm-up when Cat voice is muted or disabled (measured cold launch improved from `5.5–6.8s` to `1.50s` and `gpu-process` CPU cut by >50%).
- **Long-Running Stability & Clean Packaged Telemetry:** Fixed `TrackingDiagnosticsRecorder.isDev` reporting `true` inside packaged builds and bounded `CatDialogueManager` tracking ID sets for multi-hour tray sessions.

### Onboarding, AI Guardrails & Release Polish
- Fixed `OnboardingModal` resetting steps back to Step 1 during background state refreshes.
- Expanded `insight-validator.ts` to catch hallucinated `hours` / `hrs` duration claims alongside `minutes`.
- Cleaned GitHub 404 header dumps in `UpdateService`, fixed `Settings` extension folder copy and dynamic version display, and added the privacy-first beta feedback template.

---

## Known Beta Limitations
- **Unsigned Beta Installer:** SmartScreen prompts on unknown publisher until EV/OV Authenticode signing is configured.
- **Chrome Web Store Pending:** Load the unpacked extension via **Settings → Open Extension Folder** (`resources/extension`) until Chrome Web Store review completes.
- **Auto-Update Feed:** Requires publishing release assets (`COMPANION-Setup-0.5.0-win-x64.exe`, `latest.yml`, `.blockmap`) to `TridibeshSam31/Companion` GitHub Releases or setting `COMPANION_UPDATE_URL`.

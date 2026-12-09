# COMPANION — Known Issues (`0.5.0` Beta RC)

1. **Windows SmartScreen Warning (Unsigned Beta):** Installers and sidecar binaries are unsigned during private beta; SmartScreen displays "Windows protected your PC" until Authenticode signing is applied.
2. **Chrome Extension Manual Beta Load:** Until Chrome Web Store publication completes, install via Developer Mode **Load unpacked** pointing to `<InstallDir>\resources\extension`.
3. **Auto-Update Release Hosting:** Update checks report cleanly when no published GitHub Release or `COMPANION_UPDATE_URL` feed exists yet.
4. **Idle Detection Lookback (`60s`):** By design, `GetLastInputInfo()` enters `idle` once threshold reaches `idleThresholdSeconds` (default `60s`), leaving those initial `60s` on the preceding active span.
5. **Chromium Multi-Process Memory Footprint (~74–320 MB per resident renderer/GPU process):** Keeping Dashboard + Pet + hidden Bubble windows resident totals ~0.6–1.0 GB WorkingSet when Dashboard is open (`companion-activity-monitor.exe` itself uses ~8 MB WS / 1.2 MB Private). Lazy Bubble window lifecycle and external neural TTS packs are queued in the post-beta backlog.
6. **Electron `34.5.8` & Transitive Advisories (`sharp`, `tar`):** See [docs/SECURITY_FOLLOWUP.md](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/docs/SECURITY_FOLLOWUP.md) for risk analysis and safe remediation posture.

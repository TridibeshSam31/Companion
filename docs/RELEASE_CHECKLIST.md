# COMPANION — Windows Public Beta Release Checklist

## Build & Automated Verification
- [x] `npm run typecheck` passes (renderer, Electron main/preload, Chrome extension)
- [x] `npm run lint` passes (0 errors/warnings)
- [x] `npm run test:rust` passes (`companion-activity-monitor` 8/8 + `companion-native-host` 2/2)
- [x] `npm run test` passes (13 test files, 66/66 Vitest specs)
- [x] `npm run dist:win` builds `release/COMPANION-Setup-0.4.0-win-x64.exe`, `release/latest.yml`, `release/COMPANION-Setup-0.4.0-win-x64.exe.blockmap`, and `release/win-unpacked/`

## Packaged Runtime & Packaging QA
- [x] Silent NSIS install & uninstall (`COMPANION-Setup-0.4.0-win-x64.exe /S /D=...`, `Uninstall COMPANION.exe /S _?=...`) verified
- [x] Zero dev-tool dependency launch verified with Node/npm/Cargo stripped from `PATH`
- [x] First-run Onboarding modal verified & `onboarding_completed` persisted cleanly
- [x] Real activity sidecar + background close-to-tray + SQLite continuity across restarts verified
- [x] Diagnostics bundle generation, log rotation, secret redaction & safe URL rules verified

## External / Human Pre-Public Release Gates
- [ ] Code-sign `COMPANION.exe`, `companion-activity-monitor.exe`, `companion-native-host.exe`, and `COMPANION-Setup-0.4.0-win-x64.exe` with EV/OV Authenticode certificate (`CSC_LINK` / `CSC_KEY_PASSWORD`)
- [ ] Upload `COMPANION-Setup-0.4.0-win-x64.exe`, `latest.yml`, and `.blockmap` to GitHub Releases (`TridibeshSam31/Companion`) or configured `COMPANION_UPDATE_URL`
- [ ] Submit `dist/extension/companion-chrome-extension-0.4.0-beta.zip` to Chrome Web Store Developer Dashboard and record live store Extension ID
- [ ] Complete interactive visual/speaker QA on clean target Windows 10 & Windows 11 machines

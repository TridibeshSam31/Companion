# COMPANION — Development & Verification Guide (Phase 2)

## 1. Prerequisites & Build Commands
- **Windows 10 / 11** (x64)
- **Node.js 20+** and **npm 10+**
- **Rust toolchain** (`cargo` / `rustc`, MSVC or MinGW64 GNU toolchain; `scripts/build-rust.mjs` auto-detects both)

```bash
npm install
npm run typecheck             # Strict TypeScript across renderer, electron main/preload, and extension
npm run lint                  # ESLint across src, extension/src, tests, scripts
npm run test:rust             # Rust unit tests (companion-activity-monitor + companion-native-host)
npm run test                  # Vitest suite (SQLite v2, BrowserSessionEngine, Pipe Auth, Extension, React UI, Build)
npm run build                 # Build Rust sidecars + Electron main/preload + Vite renderer + Chrome extension
npm run build:extension       # Build Chrome MV3 extension bundle -> extension/dist/
npm run dev                   # Launch Vite + Electron dev mode
npm start                     # Full production build & launch COMPANION
```

---

## 2. Chrome Extension & Native Host Setup (Windows Development)
1. Run `npm run build` so both `dist/native/companion-native-host.exe` and `extension/dist/` are built.
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top right) -> click **Load unpacked** -> select the `extension/dist` folder.
4. Copy the 32-character Extension ID shown on the COMPANION extension card.
5. Register the Native Messaging Host for your user account (`HKCU`) using either:
   - The COMPANION app: **Settings -> Browser Domain Tracking & Native Messaging -> Register Host**, or
   - CLI:
     ```bash
     npm run register:native-host -- --extension-id <your-32-char-id>
     ```
6. Reload the extension once in Chrome; click the extension icon to verify **Connected** status.

---

## 3. Manual Windows Integration Scenarios
Verify on an interactive Windows desktop with COMPANION + Chrome running:
1. **Browser domain switching without double counting:** Focus Chrome on `github.com`, switch to `youtube.com`, then `docs.google.com`, then switch foreground focus to Visual Studio Code (`Code.exe`). Verify `Activity` shows Chrome parent interval with nested domain segments summing ≤ Chrome active time, and total Active Computer Time equals Chrome + VS Code only.
2. **Background tabs & Incognito exclusion:** Open a background `reddit.com` tab while viewing `github.com`, and open an Incognito window; verify neither background tabs nor Incognito appear in SQLite `browser_sessions`.
3. **Pause/Resume:** Pause tracking via tray/pet/header/extension popup, browse several sites, then resume; verify paused intervals are not recorded.
4. **Lock/Unlock:** Press `Win + L`, unlock Windows; verify browser sessions closed at lock and resumed cleanly after unlock.
5. **Disconnect/Restart recovery:** Quit COMPANION while Chrome is open (extension shows **Unavailable**), then restart COMPANION; verify reconnect and crash/shutdown recovery without orphaned open rows.

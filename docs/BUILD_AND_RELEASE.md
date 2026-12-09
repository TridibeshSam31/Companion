# COMPANION — Build & Windows Release Engineering Guide

---

## 1. Development Prerequisites

- Windows 10 / 11 (x64)
- Node.js `22+` & npm `10+`
- Rust toolchain (`cargo` / `rustc` MSVC target)

---

## 2. Build & Verification Pipeline

```bash
npm install
npm run check      # typecheck + lint + Rust cargo tests + Vitest suite + production builds
npm run dist:dir   # build unpacked release/win-unpacked/ directory
npm run dist:win   # build full Windows x64 NSIS installer + latest.yml + blockmap
```

### Build Stages (`npm run build`)
1. `build:icons` — Generates multi-resolution `build/icon.ico` (16/24/32/48/64/128/256) and `build/icon.png` via [`scripts/generate-icons.mjs`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/scripts/generate-icons.mjs).
2. `build:rust` — Compiles `companion-activity-monitor.exe` and `companion-native-host.exe` in release mode and stages them into `dist/native/`.
3. `build:electron` — Bundles main process (`dist/main/index.cjs`) and sandboxed preload (`dist/preload/index.cjs`) with `electron-updater` marked external.
4. `build:renderer` — Builds React + Vite + Tailwind CSS multi-page bundles (`index.html`, `pet.html`, `bubble.html`) with strict CSP meta tags into `dist/renderer/`.
5. `build:extension` — Bundles Manifest V3 Chrome extension into `extension/dist/` and stages deterministic beta archive `dist/extension/companion-chrome-extension-0.4.0-beta.zip`.

---

## 3. Code Signing & Auto-Update Activation

- **Authenticode Code Signing:** Configure standard `electron-builder` environment variables (`CSC_LINK` / `CSC_KEY_PASSWORD` or `WIN_CSC_LINK`) before running `npm run dist:win` in CI.
- **GitHub Releases Auto-Update:** `electron-builder` embeds `resources/app-update.yml` referencing the repository's GitHub remote (`TridibeshSam31/Companion`). Publishing a GitHub Release with `COMPANION-Setup-0.4.0-win-x64.exe`, `latest.yml`, and `COMPANION-Setup-0.4.0-win-x64.exe.blockmap` activates `UpdateService` automatically.
- **Custom HTTPS Update Feed:** Alternatively set `COMPANION_UPDATE_URL=https://...` in the runtime environment to target a generic HTTPS update server hosting `latest.yml`.

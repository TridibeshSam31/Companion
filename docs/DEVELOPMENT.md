# COMPANION — Development & Verification Guide (Phase 3)

## 1. Prerequisites & Build Commands
- **Windows 10 / 11** (x64)
- **Node.js 20+**, **npm 10+**, and **Rust toolchain** (`cargo`/`rustc` via MSVC or MinGW64)

```bash
npm install
npm run typecheck             # Strict TypeScript across renderer, electron main/preload, and extension
npm run lint                  # ESLint across src, extension/src, tests, scripts
npm run test:rust             # Rust unit tests (companion-activity-monitor + companion-native-host)
npm run test                  # Full Vitest suite (Phase 1, 2, 3 + Windows Rust E2E)
npm run build                 # Build Rust sidecars + Electron main/preload + Vite renderer + Chrome extension
npm run check                 # Runs all five checks sequentially
npm run dev                   # Launch Vite + Electron dev mode
npm start                     # Full production build & launch COMPANION
```

## 2. Phase 3 Test Coverage
- **Analytics, Validation, AI & Scheduling ([phase3-intelligence-and-reports.test.ts](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/phase3-intelligence-and-reports.test.ts)):**
  - Midnight interval clipping, local day/week bounds, deterministic daily/weekly aggregations, incomplete week handling, evidence/tone insight validation, top-3 recommendation suppression of dismissed items, DPAPI refusal without encryption, consented OpenAI adapter test, 429 retry & fallback to `ai_failed`, AI report deletion, and startup missed-report recovery.
- **Dashboard & Pet UI ([dashboard-and-pet.test.tsx](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/renderer/dashboard-and-pet.test.tsx)):**
  - All 6 pet states (including `celebrating`), `Daily Review` rendering & recommendation status feedback, `Insights` multi-day/weekly rendering, and `Settings` review schedule + AI opt-in consent controls.
- **Real Windows Binaries ([windows-native-host-integration.test.ts](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/windows-native-host-integration.test.ts)):**
  - Spawns real `companion-activity-monitor.exe` and `companion-native-host.exe` (`OverlappedPipe`) against `BrowserPipeServer` + SQLite.

# COMPANION — Development & Verification Guide (Phase 1)

## 1. Prerequisites & Build Commands
- **Windows 10 / 11** (x64)
- **Node.js 20+** and **npm 10+**
- **Rust toolchain** (`cargo` / `rustc`, MSVC or MinGW64 GNU toolchain; `scripts/build-rust.mjs` auto-detects both)

```bash
npm install
npm run test:rust   # Run Rust unit tests (native/activity-monitor)
npm run test        # Run Vitest suite (SQLite, SessionEngine, Protocol, Electron, React UI, Build)
npm run typecheck   # Strict TypeScript checks across renderer, main, preload, shared, and tests
npm run lint        # ESLint verification
npm run build       # Build Rust sidecar + Electron main/preload + Vite renderer
npm run dev         # Build & launch Vite + Electron dev mode
npm start           # Full production build & launch COMPANION
```

## 2. Automated Test Coverage
- **Rust (`native/activity-monitor/src/*.rs`):** Foreground executable normalization, idle threshold boundaries, JSON Lines protocol parsing, application switching, idle start/end deduplication, lock/unlock, sleep/wake, and pause suppression.
- **SQLite & SessionEngine (`tests/main/sqlite-and-session-engine.test.ts`):** Versioned migrations, persistence across reopen, crash recovery (`end_reason = 'recovery'`), timestamp-based durations, duplicate `event_id` deduplication, out-of-order event guarding, lock/sleep/pause transitions.
- **ActivityMonitorService & Electron (`tests/main/activity-monitor-service.test.ts`, `tests/main/electron-architecture.test.ts`):** Sidecar spawning, chunked stdout parsing, pause/resume/shutdown lifecycle, PetStateManager mapping, security/CSP/IPC validation, singleton dashboard, pet clamping, tray actions.
- **React UI (`tests/renderer/dashboard-and-pet.test.tsx`):** Real activity integration across pages, zero demo data leakage, loading/empty/paused/unavailable/error states, Goal CRUD, all 5 pet states, click/drag/right-click context menu.

## 3. Manual Windows Integration Verification Checklist
Execute on an interactive Windows 10/11 desktop session (`npm start`):
1. Start COMPANION; verify `Monitoring: Active` in header and transparent floating cat visible without taskbar entry.
2. Open Visual Studio Code; confirm `Visual Studio Code` (`Code.exe`) appears as active app in `Activity`.
3. Switch to Chrome, then back to Visual Studio Code; confirm previous interval closes and new interval opens cleanly.
4. Leave mouse/keyboard untouched for >60 seconds; verify pet enters `sleeping` state and `Idle Time` increments separately from `Active Time`.
5. Resume input; verify `Idle` interval closes and active foreground tracking resumes.
6. Lock Windows (`Win + L`), wait briefly, and unlock; verify `Locked` interval is recorded separately and active tracking resumes cleanly.
7. Put Windows to sleep and wake; verify sleep duration does not inflate active application time.
8. Pause tracking from header or pet right-click menu, use apps, then Resume tracking; verify paused period is not recorded and pet shows wake-up reaction.
9. Restart COMPANION (`Quit` from tray, then `npm start`); verify today's historical sessions and persisted pet position reload from `companion.db`.

# COMPANION — Development & Verification Guide

## 1. Local Development Workflow
1. Install dependencies:
   ```bash
   npm install
   ```
2. Launch Vite + Electron together:
   ```bash
   npm run dev
   ```
   This builds `dist/main/index.js` and `dist/preload/index.js`, starts Vite at `http://localhost:5173`, and launches Electron pointing at the dev server.

## 2. Quality Gates
Run all checks before committing or completing a milestone:
```bash
npm run typecheck   # Strict tsc check for renderer, shared, main, preload, and tests
npm run lint        # ESLint flat config verification
npm run test        # Vitest unit & React component test suite
npm run build       # Production build for Electron + Vite renderer
```

## 3. Automated vs. Manual Testing Scope
- **Automated (Vitest + jsdom + mocked Electron APIs):**
  - Window factory security options (`contextIsolation`, `nodeIntegration`, `sandbox`, popup/navigation blocking).
  - Dashboard singleton focus/restore behavior and duplicate-window prevention.
  - Pet-to-dashboard click flow and display work-area clamping math.
  - Tray menu structure and action wiring (`Open Dashboard`, `Show Pet`, `Hide Pet`, `Settings`, `Quit`).
  - IPC runtime argument validation and rejection of malformed payloads.
  - React dashboard navigation, Goal CRUD, application category overrides, Settings pet visibility controls, daily review notification UI, and explicit DEMO data labels.
- **Manual Windows Desktop Verification Checklist:**
  - Confirm `npm run dev` and `npm start` launch cleanly on Windows 10/11.
  - Confirm the floating pet renders with a truly transparent background (no dark box) and no taskbar entry.
  - Drag the floating pet across the screen and near monitor edges; verify smooth movement and no keyboard focus stealing from an active editor.
  - Click the floating pet once (opens dashboard), move dashboard behind another window, and click the pet again (focuses existing dashboard without opening a second window).
  - Right-click the Windows system tray icon and verify `Open Dashboard`, `Show Pet`, `Hide Pet`, `Settings`, and `Quit` (clean process exit).
  - Verify `Alt+Tab` does not list the floating pet window and that the pet remains visible above standard application windows.

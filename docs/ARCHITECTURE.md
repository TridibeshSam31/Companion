# COMPANION — Architecture Overview (Phase 0)

## 1. Process Model
COMPANION uses Electron's multi-process architecture with strict boundary isolation:

```
┌────────────────────────────────────────────────────────────────┐
│ Electron Main Process (src/main/)                              │
│  - Single-instance lock & lifecycle (index.ts)                 │
│  - Dashboard BrowserWindow singleton (dashboard-window.ts)     │
│  - Floating Pet BrowserWindow (pet-window.ts)                  │
│  - System Tray manager (tray-manager.ts)                       │
│  - Daily Review Invitation coordinator (notification-manager)  │
│  - Validated IPC router (ipc/index.ts)                         │
└──────────────────────────┬─────────────────────────────────────┘
                           │ contextBridge (IPC)
          ┌────────────────┴────────────────┐
          ▼                                 ▼
┌──────────────────────┐         ┌──────────────────────┐
│ Preload (sandboxed)  │         │ Preload (sandboxed)  │
│ src/preload/index.ts │         │ src/preload/index.ts │
└──────────┬───────────┘         └──────────┬───────────┘
           ▼                                ▼
┌──────────────────────┐         ┌──────────────────────┐
│ Dashboard Renderer   │         │ Pet Renderer         │
│ src/renderer/        │         │ src/renderer/        │
│ index.html           │         │ pet.html             │
│ (React + Tailwind)   │         │ (React + SVG Pet)    │
└──────────────────────┘         └──────────────────────┘
```

## 2. Directory Responsibilities
- `src/shared/` — Shared TypeScript interfaces, IPC channel constants, runtime validators, and category metadata consumed by both Electron and React.
- `src/main/` — Window creation, Windows work-area clamping, tray icon generation and menu actions, single-instance locking, notification invitation coordination, and IPC handlers.
- `src/preload/` — Single-file bundled CommonJS preload script exposing a narrow `window.companionApi` object via `contextBridge`.
- `src/renderer/` — React UI split into `app/`, `components/`, `layouts/`, `features/`, `lib/`, `mock-data/`, `styles/`, and `types/`.
- `tests/` — Vitest unit and component tests covering main-process window/tray/IPC logic and renderer interactive flows.

## 3. Window Architecture

### Floating Pet Window (`pet-window.ts`)
- `transparent: true`, `frame: false`, `resizable: false`, `alwaysOnTop: true`, `skipTaskbar: true`.
- `focusable: false` on creation so hovering/dragging does not steal keyboard focus from the user's active editor or terminal.
- Positioned in the bottom-right corner of the primary display's `workArea` on startup, and clamped to the nearest display `workArea` whenever dragged or moved via IPC.
- Clicking the pet triggers `companion:open-dashboard`, which restores/focuses the existing dashboard or creates it if closed.

### Dashboard Window (`dashboard-window.ts`)
- Enforced singleton (`getDashboardWindow()`): repeated clicks on the pet, tray `Open Dashboard`, or notification `Show me` focus and restore the existing window instead of spawning duplicates.
- Supports deep-linking to a specific section (e.g., tray `Settings` navigates the dashboard directly to `settings`).
- Dark background (`#0b0c10`) matching the UI to avoid white flashes during startup.

## 4. State Management
Phase 0 uses lightweight React state (`CompanionStateContext` backed by `useState`/`useCallback`) plus main-process window state (`petVisible`, active notification dismissal) synchronized over typed IPC events. No Redux or external state libraries are used.
- Goals and application category overrides live in memory for the current session and derive updated category totals dynamically from the centralized mock dataset.

## 5. Build Pipeline
- **Renderer:** `vite build` compiles `src/renderer/index.html` and `src/renderer/pet.html` to `dist/renderer/` with relative `./` asset paths.
- **Electron:** `scripts/build-electron.mjs` bundles `src/main/index.ts` -> `dist/main/index.js` and `src/preload/index.ts` -> `dist/preload/index.js` via `esbuild` (CommonJS, `external: ['electron']`). Bundling preload as a single CJS file ensures `sandbox: true` functions without relative `require()` failures.

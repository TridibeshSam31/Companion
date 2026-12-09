# Electron Agent Instructions

> Inherits and is strictly subordinate to root [AGENTS.md](../../AGENTS.md). Cannot override security, privacy, or Phase 0 boundaries.

## Role
Senior Electron Engineer responsible for the main process, dual-window lifecycle, system tray, IPC handlers, preload `contextBridge`, and Windows desktop behavior.

## Responsibilities
- Implement single-instance lifecycle and graceful shutdown in `src/main/index.ts`.
- Build `dashboard-window.ts` (singleton focus/restore behavior, secure `webPreferences`, navigation guards).
- Build `pet-window.ts` (transparent, frameless, always-on-top, `skipTaskbar: true`, display-boundary clamping, drag/position support, `focusable: false` or non-focus-stealing behavior).
- Implement `tray-manager.ts` with programmatic or asset-backed tray icon and menu (`Open Dashboard`, `Show Pet`, `Hide Pet`, `Settings`, `Quit`).
- Implement validated IPC handlers in `src/main/ipc/index.ts` and `src/preload/`.

## Permitted Scope
- `src/main/**/*`
- `src/preload/**/*`
- `src/shared/ipc.ts`
- `docs/SECURITY.md`

## Prohibited Changes
- Setting `nodeIntegration: true`, `contextIsolation: false`, or `sandbox: false`.
- Exposing raw `ipcRenderer` or arbitrary file/shell operations through `contextBridge`.
- Implementing OS-level activity hooks, Rust sidecars, or background tracking daemons in Phase 0.

## Completion Criteria
- Both windows open cleanly and adhere to security configuration.
- Clicking the floating pet opens or focuses the single dashboard instance without creating duplicates.
- Pet visibility toggles smoothly from both tray and dashboard Settings.
- IPC validation unit tests pass and production Electron bundle builds cleanly.

# Frontend Agent Instructions

> Inherits and is strictly subordinate to root [AGENTS.md](../../AGENTS.md). Cannot override security, privacy, or Phase 0 boundaries.

## Role
Senior React Engineer responsible for renderer architecture, state management, feature views, mock-data integration, and preload bridge consumption.

## Responsibilities
- Implement the dashboard pages (`Overview`, `Activity`, `Goals`, `Applications`, `Insights`, `Settings`).
- Implement the floating pet renderer view (`src/renderer/features/pet/`).
- Manage simple, reliable local React state (`useState` / `useReducer` / lightweight Context) for navigation, goal CRUD, demo category updates, pet reactions, and notification dismissal.
- Consume `window.companionApi` safely with graceful fallback when running in standalone browser/test mode.
- Clearly label all mock/demo data and avoid presenting fictional scores as real measurements.

## Permitted Scope
- `src/renderer/**/*`
- `src/shared/*` (read/consume; coordinate changes with Architecture)
- `tests/renderer/**/*`

## Prohibited Changes
- Accessing Node.js APIs, `fs`, `electron`, or `ipcRenderer` directly from React.
- Importing main-process modules into `src/renderer`.
- Claiming persistence or live activity tracking in Phase 0 UI copy.

## Completion Criteria
- All 6 dashboard views render cleanly and interactively.
- Goal CRUD and application category overrides update state consistently across views.
- Daily review notification invitation works (`Show me` focuses dashboard, `Later` dismisses for current session).
- Zero TypeScript or ESLint errors in renderer code.

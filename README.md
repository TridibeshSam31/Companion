# COMPANION

> **Phase 1 — Local Windows Activity Intelligence, SQLite Persistence & Desktop Pet Companion**

![Status](https://img.shields.io/badge/Phase-1%20Local%20Monitoring-orange) ![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-blue) ![Stack](https://img.shields.io/badge/Stack-Rust%20%2B%20Electron%20%2B%20SQLite%20%2B%20React-1f2937)

**COMPANION** is a Windows-first, local-first desktop productivity and accountability application built around an expressive animated orange cat (`Milo`) that lives on your desktop, understands foreground application transitions and idle/lock/sleep states locally, and stores your sessions strictly on your own machine.

---

## Key Features (Phase 1)

- **Native Rust Windows Sidecar (`native/activity-monitor/`):**
  - Detects foreground executable name & PID (`GetForegroundWindow`, `GetWindowThreadProcessId`, `QueryFullProcessImageNameW`) without capturing window titles, keystrokes, screenshots, clipboard, or browser URLs.
  - Tracks inactivity via `GetLastInputInfo` (configurable threshold, default `60s`), workstation lock/unlock (`WTSRegisterSessionNotification`), and system sleep/wake (`WM_POWERBROADCAST`).
  - Streams versioned JSON Lines events (`protocol_version: 1`) over stdio; diagnostic logs go to `stderr` only.
- **Deterministic Session Engine & Local SQLite Persistence (`src/main/database/`, `src/main/monitoring/`):**
  - Persists `activity_sessions`, `applications`, `activity_events`, `user_settings`, and `schema_migrations` locally in `companion.db`.
  - Runs versioned migrations, deduplicates `event_id`s, closes unfinished sessions safely on crash recovery (`end_reason = 'recovery'`), and never counts idle, locked, sleep, or paused intervals as active time.
- **Enhanced Floating Virtual Cat Pet (`src/renderer/features/pet/`):**
  - Custom illustrated orange tabby cat SVG with 5 neutral states (`happy`, `curious`, `sleeping`, `concerned`, `resting`) mapped from real monitoring state.
  - Smooth breathing, blinking, tail/ear/hover/click animations with `prefers-reduced-motion` support.
  - Transparent, frameless, always-on-top, non-focus-stealing window with persisted desktop position and right-click context menu (`Open Dashboard`, `Pause/Resume Tracking`, `Hide Pet`, `Settings`).
- **Refined Dark Dashboard (`src/renderer/`):**
  - Live monitoring status pill & quick Pause/Resume controls in header.
  - Real SQLite-backed `Overview`, `Activity`, `Applications`, and factual `Insights` pages with full loading, empty, paused, unavailable, recovery, and error states.
  - Privacy-first `Settings` page with persisted tracking toggle, pause/resume, idle threshold selector, and pet visibility toggle.

---

## Quick Start & Commands

```bash
npm install
npm run test:rust   # Run Rust unit tests for native/activity-monitor
npm run test        # Run Vitest unit, SQLite, SessionEngine, and React UI tests
npm run typecheck   # Strict TypeScript verification
npm run lint        # ESLint verification
npm run build       # Build Rust sidecar + Electron main/preload + Vite renderer
npm run dev         # Launch Vite + Electron dev mode
npm start           # Build all artifacts and launch COMPANION on Windows
```

---

## Documentation Index

- [AGENTS.md](./AGENTS.md) — Root engineering, security, privacy, and phase-boundary rules
- [docs/PROTOCOL.md](./docs/PROTOCOL.md) — Versioned Rust ↔ Electron JSON Lines protocol specification
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Multi-process architecture, SQLite schema, SessionEngine, and build pipeline
- [docs/PRODUCT_SPEC.md](./docs/PRODUCT_SPEC.md) — Product vision and Phase 1 specification
- [docs/PHASE_ROADMAP.md](./docs/PHASE_ROADMAP.md) — Phase 0 through Phase 4 roadmap
- [docs/SECURITY.md](./docs/SECURITY.md) — Electron hardening, IPC validation, CSP, and privacy guarantees
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) — Build scripts, automated tests, and Windows integration checklist

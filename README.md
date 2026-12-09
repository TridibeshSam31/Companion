# COMPANION

> **Phase 2 — Windows Activity Monitor, Chrome MV3 Domain Intelligence, Classification & Local SQLite Persistence**

![Status](https://img.shields.io/badge/Phase-2%20Browser%20Intelligence-orange) ![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-blue) ![Stack](https://img.shields.io/badge/Stack-Rust%20%2B%20Chrome%20MV3%20%2B%20Electron%20%2B%20SQLite%20%2B%20React-1f2937)

**COMPANION** is a Windows-first, local-first desktop productivity and accountability application built around an expressive animated orange cat (`Milo`) that lives on your desktop, understands foreground applications, idle/lock/sleep states, and optional browser domain activity under explicit user control, storing all data exclusively on your own machine.

---

## Key Features (Phases 0–2)

- **Native Rust Windows Sidecar (`native/activity-monitor/`):**
  - Detects foreground executable name & PID (`GetForegroundWindow`, `GetWindowThreadProcessId`, `QueryFullProcessImageNameW`), idle duration (`GetLastInputInfo`), workstation lock/unlock (`WTSRegisterSessionNotification`), and system sleep/wake (`WM_POWERBROADCAST`).
- **Chrome MV3 Extension & Native Messaging (`extension/`, `native/native-host/`):**
  - Tracks active, focused, non-incognito normalized hostnames only (no full URLs, query parameters, page titles, or webpage content).
  - Bridges over 4-byte LE Native Messaging framing and an authenticated Windows Named Pipe (`BrowserPipeServer` with per-launch 32-byte CSPRNG token).
- **Parent-Child Session Attribution, Classification & Goal Mapping (`src/main/database/`, `src/main/monitoring/`):**
  - Stores `activity_sessions`, `browser_sessions`, `domain_rules`, `activity_classifications`, `goals`, and `goal_mappings` in local SQLite (`companion.db`) without double-counting Chrome + website durations.
  - 4-tier classification priority (`user_override` → `user_rule` → illustrative `default_rule` → `unknown`) across 6 categories and exclusive app/domain goal mappings.
- **Floating Virtual Cat (`Milo`) & Dark Desktop Dashboard (`src/renderer/`):**
  - Custom animated SVG orange tabby cat with 5 neutral moods (`happy`, `curious`, `sleeping`, `concerned`, `resting`), persisted position, reduced-motion support, and context menu.
  - Full `Overview`, `Activity` (unified timeline + filters), `Websites`, `Applications`, `Goals`, `Insights` (factual summary), and `Settings` views.

---

## Quick Start & Commands

```bash
npm install
npm run check       # Runs typecheck, lint, Rust tests, Vitest suite, and all production builds
npm run dev         # Launch Vite + Electron dev mode
npm start           # Full production build & launch COMPANION
```

See [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) for loading the unpacked Chrome extension (`extension/dist`) and registering the Windows Native Messaging Host.

---

## Documentation Index

- [AGENTS.md](./AGENTS.md) — Root engineering, security, privacy, and phase-boundary rules
- [docs/PROTOCOL.md](./docs/PROTOCOL.md) — Rust Activity Sidecar ↔ Electron JSON Lines protocol
- [docs/NATIVE_MESSAGING.md](./docs/NATIVE_MESSAGING.md) — Chrome Native Messaging, Named Pipe auth, and HKCU registry setup
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Multi-process architecture, SQLite v2 schema, parent-child attribution, and build pipeline
- [docs/PRODUCT_SPEC.md](./docs/PRODUCT_SPEC.md) — Product vision and Phase 2 specification
- [docs/PHASE_ROADMAP.md](./docs/PHASE_ROADMAP.md) — Phase 0 through Phase 4 roadmap
- [docs/SECURITY.md](./docs/SECURITY.md) — Electron hardening, IPC/pipe security, CSP, and privacy guarantees
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) — Build scripts, automated tests, and Windows integration checklist

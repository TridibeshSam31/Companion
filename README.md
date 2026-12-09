# COMPANION

> **Phase 0 Foundation** — A Windows-first desktop productivity & accountability application featuring a cozy, expressive animated virtual orange cat that lives on your desktop.

![Status](https://img.shields.io/badge/Phase-0%20Foundation-orange) ![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-blue) ![Stack](https://img.shields.io/badge/Stack-Electron%20%2B%20React%20%2B%20TypeScript-1f2937)

> **Important Phase 0 Notice:** All activity metrics, application usage breakdowns, hourly timelines, pet observations, and daily insights displayed in Phase 0 are **DEMO / MOCK DATA**. Phase 0 does **not** perform real Windows activity monitoring, browser tracking, persistent database storage, or AI/LLM report generation.

---

## Key Features (Phase 0)

- **Floating Virtual Cat Pet:** Transparent, frameless, always-on-top desktop window (`skipTaskbar: true`, display-boundary clamped, draggable, non-focus-stealing). Custom SVG + CSS animated orange cat with idle breathing, blinking, tail sway, happy, curious, and sleeping states.
- **Singleton Desktop Dashboard:** Cozy dark-mode Electron window with warm orange accents, rounded cards, and six sections:
  - **Overview:** Greeting, date, active/goal-aligned/idle/entertainment time, category breakdown, hourly timeline, daily goal progress, and pet observations.
  - **Activity:** Application-wise breakdown, category breakdown (`productive`, `learning`, `entertainment`, `communication`, `unknown`), hourly timeline, and session list.
  - **Goals:** In-memory demo CRUD (create, edit, delete, daily target minutes, mark completed).
  - **Applications:** Mock applications (`Visual Studio Code`, `Chrome`, `YouTube`, `Discord`, `Terminal`) with interactive demo category reassignment.
  - **Insights:** Explicitly labeled demo daily summary, positive observations, improvement areas, and suggested actions.
  - **Settings:** General settings, live pet visibility toggle, notification preferences, privacy controls UI (honestly marked as unimplemented placeholders for future phases), appearance, and About page.
- **System Tray:** `Open Dashboard`, `Show Pet`, `Hide Pet`, `Settings`, and `Quit` with an owned programmatic tray icon.
- **Daily Review Notification Invitation UI:** Warm interactive prompt (*"Hey! I've been keeping track of your progress today. Would you like to see how you've been doing?"*) with `Show me` (opens/focuses dashboard) and `Later` (dismisses for the current demo session).
- **Hardened Electron Security:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, validated `contextBridge` IPC, navigation/popup guards, and strict Content Security Policy.

---

## Quick Start

### Prerequisites
- Windows 10 or Windows 11 (recommended target platform)
- Node.js 20+ (verified with Node v22.14.0)
- npm 10+

### Install & Run
```bash
npm install
npm run dev
```

### Verification Commands
```bash
npm run typecheck   # Strict TypeScript checks (renderer + electron)
npm run lint        # ESLint across src, tests, and scripts
npm run test        # Vitest unit & component tests
npm run build       # Production build (dist/main, dist/preload, dist/renderer)
npm start           # Build and launch Electron in production mode
```

---

## Documentation Index

- [AGENTS.md](./AGENTS.md) — Root engineering, security, privacy, and phase-boundary rules
- [docs/PRODUCT_SPEC.md](./docs/PRODUCT_SPEC.md) — Product vision, audience, and Phase 0 specification
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Process model, IPC contracts, window lifecycle, and state design
- [docs/PHASE_ROADMAP.md](./docs/PHASE_ROADMAP.md) — Phase 0 through Phase 4 roadmap (future phases unimplemented)
- [docs/SECURITY.md](./docs/SECURITY.md) — Electron threat model, CSP, IPC validation, and privacy guarantees
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) — Local workflow, build pipeline, and manual Windows verification checklist

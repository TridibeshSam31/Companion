# COMPANION — Phase Roadmap

> **Status:** Only **Phase 0** is implemented in this repository. Phases 1–4 are planning specifications and must **not** be started without explicit approval.

---

## Phase 0 — Desktop Foundation & Interactive Prototype (CURRENT)
- Hardened Electron dual-window architecture (Floating Pet + Singleton Dashboard).
- System tray integration and display-boundary clamping on Windows.
- Custom animated SVG/CSS orange cat pet with mood states.
- Full 6-section React + Tailwind dashboard (`Overview`, `Activity`, `Goals`, `Applications`, `Insights`, `Settings`).
- Centralized, explicitly labeled `DEMO` data layer and in-memory Goal CRUD / category overrides.
- Daily review invitation interaction UI (`Show me` / `Later`).
- Automated test suite, strict TypeScript checks, ESLint, and production build.

---

## Phase 1 — Local Persistence & Opt-In Windows Activity Intelligence (FUTURE)
- Introduce local SQLite persistence (goals, user settings, app category rules, daily summaries).
- Introduce a lightweight native Windows foreground-window collector (e.g., Rust sidecar) strictly adhering to privacy rules (window title/process metadata only when opted in; **no** keylogging, screenshots, clipboard, or content capture).
- Enforce privacy controls: pause/resume tracking, app/title exclusion rules, and local data deletion.
- Replace in-memory goal CRUD with persisted goal tracking against measured active/idle time.

---

## Phase 2 — Browser Context & Session Aggregation (FUTURE)
- Optional local browser extension (Chrome/Edge) reporting active domain category only (opt-in allowlist/denylist).
- Local session stitching, idle detection refinement, and accurate multi-monitor awareness.
- Historical day-by-day calendar navigation inside `Overview` and `Activity`.

---

## Phase 3 — Scheduled Reflection & AI Insights (FUTURE)
- Configurable evening review reminder (e.g., 10:00 PM) triggered natively with pet animation + notification prompt.
- Opt-in AI/LLM reflection synthesis generating structured insights strictly from local aggregated category summaries (with explicit user review of payload before sending if cloud LLM is chosen, or local model support).

---

## Phase 4 — Packaging, Auto-Update & Release Polish (FUTURE)
- Signed Windows installer (`electron-builder` NSIS/MSIX).
- Crash reporting (opt-in), startup launch preference, accessibility audit, and performance profiling.

# COMPANION

> **Version `0.4.0` Beta — Windows Packaging, Onboarding, Diagnostics & Release Engineering**

![Status](https://img.shields.io/badge/Release-0.4.0%20Beta-orange) ![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-blue) ![Stack](https://img.shields.io/badge/Stack-Rust%20%2B%20Chrome%20MV3%20%2B%20Electron%20%2B%20SQLite%20%2B%20React-1f2937)

**COMPANION** is a Windows-first, local-first desktop productivity and digital-habits companion built around an expressive animated orange cat (`Milo`). It combines real Windows foreground/idle/lock/sleep telemetry, opt-in Chrome domain attribution, deterministic daily and weekly analytics, a configurable evening Daily Review with missed-report recovery, and optional DPAPI-secured AI insights grounded strictly in measured evidence.

---

## Key Features (Phases 0–3)

- **Native Windows Activity & Browser Intelligence (`native/`, `extension/`, `src/main/`):**
  - Rust sidecar tracking foreground executable/PID, idle state (`GetLastInputInfo`), lock/unlock, and sleep/wake.
  - Chrome MV3 extension + Rust Native Messaging Host (`OverlappedPipe`) + authenticated Windows Named Pipe tracking active, focused, non-incognito normalized hostnames only without double-counting Chrome + domains.
- **Deterministic Daily & Weekly Aggregation (`src/main/services/analytics/`):**
  - Calculates active/idle/locked/unknown/app/website totals, switches, longest session, idle counts, time-of-day blocks, explicit goal completion, and honest incomplete-week metrics cleanly in SQLite (`companion.db` v3).
- **Daily Review Scheduler & Missed-Report Recovery (`src/main/services/review/`):**
  - Configurable local review schedule (default `22:00`), Windows desktop notification + friendly pet invitation (`Show me` → **Daily Review**; `Later` → dismisses for that evening), duplicate prevention, and automatic startup recovery of missed previous-day reviews.
- **Opt-In Evidence-Validated AI Insights (`src/main/services/ai/`):**
  - Requires explicit consent; encrypts API keys via Windows DPAPI (`safeStorage`); sends aggregated metrics only (never raw URLs or logs); rejects shaming or unsupported claims; and tracks top-3 recommendation feedback (`Accept` / `Done` / `Dismiss`).
- **Context-Aware Pet (`Milo`) & Dark Desktop Dashboard (`src/renderer/`):**
  - Six states (`happy`, `curious`, `celebrating`, `sleeping`, `concerned`, `resting`) with subtle context messages.
  - Full `Overview`, `Activity`, `Websites`, `Goals`, `Applications`, `Daily Review`, `Insights`, and `Settings` views.

- **Phase 4 Packaging, Onboarding & Diagnostics (`src/main/diagnostics/`, `src/main/services/update/`, `src/renderer/features/onboarding/`):**
  - Windows x64 NSIS installer (`npm run dist:win`), guided First-Run Onboarding modal, rotated/secret-scrubbed diagnostic logs & JSON export, Chrome MV3 beta `.zip`, and pre-update SQLite backup hooks.

---

## Quick Start & Commands

```bash
npm install
npm run check       # Runs typecheck, lint, Rust tests, Vitest suite, and all production builds
npm run dev         # Launch Vite + Electron dev mode
npm start           # Full production build & launch COMPANION
npm run dist:win    # Build Windows x64 unpacked app and NSIS setup installer
```

---

## Documentation Index

- [AGENTS.md](./AGENTS.md) — Root engineering, security, privacy, and phase-boundary rules
- [RELEASE_NOTES.md](./RELEASE_NOTES.md) — v0.4.0 Beta release notes and limitations
- [docs/INSTALL_GUIDE.md](./docs/INSTALL_GUIDE.md) & [docs/UNINSTALL_GUIDE.md](./docs/UNINSTALL_GUIDE.md) — Setup, extension load, and removal
- [docs/BUILD_AND_RELEASE.md](./docs/BUILD_AND_RELEASE.md) & [docs/RELEASE_CHECKLIST.md](./docs/RELEASE_CHECKLIST.md) — Packaging, signing, and release gates
- [docs/SECURITY_AUDIT.md](./docs/SECURITY_AUDIT.md), [docs/PERFORMANCE_AUDIT.md](./docs/PERFORMANCE_AUDIT.md), & [docs/QA_REPORT.md](./docs/QA_REPORT.md) — Phase 4 verification reports
- [docs/PRIVACY.md](./docs/PRIVACY.md), [docs/KNOWN_ISSUES.md](./docs/KNOWN_ISSUES.md), [docs/TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md), & [docs/BETA_FEEDBACK_TEMPLATE.md](./docs/BETA_FEEDBACK_TEMPLATE.md) — Beta user documentation
- [docs/INTELLIGENCE_AND_AI.md](./docs/INTELLIGENCE_AND_AI.md) — Phase 3 aggregation, scheduler, opt-in AI consent, and validation
- [docs/PROTOCOL.md](./docs/PROTOCOL.md) — Rust Activity Sidecar ↔ Electron JSON Lines protocol
- [docs/NATIVE_MESSAGING.md](./docs/NATIVE_MESSAGING.md) — Chrome Native Messaging, Overlapped Named Pipe auth, and HKCU registry setup
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Multi-process architecture, SQLite schema, and modules
- [docs/PRODUCT_SPEC.md](./docs/PRODUCT_SPEC.md) — Product vision and specification
- [docs/PHASE_ROADMAP.md](./docs/PHASE_ROADMAP.md) — Phase 0 through Phase 4 roadmap
- [docs/SECURITY.md](./docs/SECURITY.md) — Electron hardening, IPC/pipe/DPAPI security, CSP, and privacy guarantees
- [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) — Build scripts, automated tests, and verification guide

# COMPANION — Phase Roadmap

> **Status:** **Phases 0, 1, and 2** are implemented in this repository. Phases 3–4 are future specifications and must **not** be started without explicit approval.

---

## Phase 0 — Desktop Foundation & Interactive Prototype (COMPLETED)
- Hardened Electron dual-window architecture (Floating Pet + Singleton Dashboard), TrayManager, and Windows display clamping.
- Custom animated SVG/CSS orange cat pet and 6-section React + Tailwind dark dashboard.
- Daily review invitation interaction UI (`Show me` / `Later`).

## Phase 1 — Local Persistence & Windows Activity Intelligence (COMPLETED)
- Native Rust Windows sidecar (`native/activity-monitor/`) for foreground executable/PID, idle (`60s` default), lock/unlock, and sleep/wake events.
- Versioned JSON Lines protocol (`docs/PROTOCOL.md`), SQLite v1 persistence (`companion.db`), deterministic `SessionEngine`, and crash recovery.
- Enhanced orange cat mascot (`happy`, `curious`, `sleeping`, `concerned`, `resting`), persisted position, and context menu.

## Phase 2 — Browser Intelligence, Domain Tracking & Classification (CURRENT — COMPLETED)
- Chrome Manifest V3 extension (`extension/`) tracking focused, active, non-incognito normalized hostnames only + companion popup UI.
- Rust Native Messaging Host (`native/native-host/`) + 32-byte token-authenticated Windows Named Pipe (`BrowserPipeServer`) + HKCU registry registration.
- SQLite v2 migrations (`browser_sessions`, `domain_rules`, `browser_connections`, `activity_classifications`, `goals`, `goal_mappings`), parent-child attribution (`BrowserSessionEngine` without double counting), 4-tier classification engine, and exclusive goal mapping.
- Dashboard `Websites` page, unified `Activity` timeline with nested browser domains & filters, `Applications` classification & browser domain inspector, persisted `Goals` with mappings, and `Settings` browser privacy/exclusion/clear-history controls.

---

## Phase 3 — Scheduled Reflection & AI Insights (FUTURE)
- Configurable evening review reminder (e.g., 10:00 PM) triggered natively with pet animation + notification prompt.
- Opt-in AI/LLM reflection synthesis generating structured daily insights strictly from local aggregated summaries (never automatic without user consent).

## Phase 4 — Packaging, Auto-Update & Release Polish (FUTURE)
- Signed Windows installer (`electron-builder` NSIS/MSIX) automatically registering the Native Messaging Host and removing it on uninstall.
- Auto-update, accessibility audit, and release hardening.

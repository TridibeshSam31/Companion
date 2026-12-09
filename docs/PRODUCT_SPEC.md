# COMPANION — Product Specification (Phase 1)

## 1. Product Vision
COMPANION is a Windows-first, local-first desktop productivity and accountability application built around an expressive orange cat mascot (`Milo`) that lives on the user's desktop. Intended for **students and developers**, COMPANION observes desktop application transitions and idle/lock/sleep periods transparently with user control, storing all data exclusively on the user's machine.

## 2. Phase 1 Scope
1. **Real Windows Activity Intelligence (Rust Sidecar):**
   - Polls foreground executable & PID (~1s), idle duration (`GetLastInputInfo`, default 60s), workstation lock/unlock, and sleep/wake events.
   - Emits minimal state-change JSON Lines events over stdio.
2. **Local SQLite Persistence & Session Engine:**
   - Stores sessions, detected applications, raw protocol events, and user settings locally in SQLite with versioned migrations and crash recovery.
3. **Enhanced Cat Character & Floating Pet UX:**
   - Improved illustrated orange tabby SVG with 5 neutral states (`happy`, `curious`, `sleeping`, `concerned`, `resting`), reduced-motion support, persisted position across monitors, and right-click quick menu.
4. **Refined Dashboard & Real Activity Integration:**
   - Header monitoring status pill + Pause/Resume button.
   - Real SQLite data on `Overview`, `Activity`, `Applications`, `Insights` (factual only), and `Settings` (persisted tracking controls & idle threshold).
   - Full UX state handling (loading, empty, paused, unavailable, starting, recovering, error).

## 3. Out of Scope for Phase 1
- Chrome/Edge browser extensions or browser URL/domain tracking.
- AI/LLM reflection synthesis or 10 PM scheduled reports.
- Cloud backends, authentication, PostgreSQL, Redis, or multi-device sync.
- Goal-to-application automatic classification.

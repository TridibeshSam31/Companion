# COMPANION — Product Specification (Phase 0)

## 1. Product Vision
COMPANION is a Windows-first desktop productivity and accountability application built around an expressive virtual pet that lives on the user's desktop. Designed for **students and developers**, COMPANION pairs calm visual warmth with clear daily structure—offering a friendly accountability partner rather than intrusive surveillance software.

## 2. Target Audience
- **Students:** Managing study blocks, lecture notes, coding assignments, and rest without guilt-inducing charts.
- **Developers:** Balancing deep coding sessions, documentation research, terminal workflows, and communication without heavyweight time-tracking friction.

## 3. Phase 0 Scope
Phase 0 delivers the complete desktop shell, visual identity, interactive dashboard, floating pet experience, and centralized demo data layer so the product UX and Electron architecture can be validated before any native tracking or AI backend is introduced.

### Included in Phase 0
1. **Floating Pet Window:** Transparent, frameless, always-on-top orange cat character on the desktop. Clicking opens/focuses the dashboard; dragging moves the pet safely within display bounds.
2. **Main Dashboard Window:** Independent singleton desktop window with six navigation views (`Overview`, `Activity`, `Goals`, `Applications`, `Insights`, `Settings`).
3. **System Tray:** Native tray menu for `Open Dashboard`, `Show Pet`, `Hide Pet`, `Settings`, and `Quit`.
4. **Demo Data Layer:** Clearly marked mock data representing realistic student/developer sessions across `Visual Studio Code`, `Chrome`, `YouTube`, `Discord`, and `Terminal`.
5. **Interactive Demo Flows:**
   - Create, edit, toggle completion, and delete daily goals in memory.
   - Reassign mock application categories and observe category breakdowns update.
   - Toggle pet visibility from tray or dashboard Settings.
   - Trigger and interact with the daily review invitation UI (`Show me` / `Later`).

### Explicitly Excluded from Phase 0
- Real foreground window or process tracking (Rust or Windows APIs).
- Browser extensions or domain tracking.
- Local SQLite or cloud database persistence.
- Scheduled 10 PM background jobs or LLM-generated daily reports.
- Real privacy toggle enforcement (Phase 0 privacy switches are UI previews clearly marked as inactive until Phase 1).

## 4. Product Design Principles
- **Warmth & Identity:** The orange cat is the recognizable centerpiece—expressive, friendly, and non-distracting.
- **Radical Honesty:** Mock numbers are always labeled `DEMO`. No fictional "productivity score" is shown as a real measurement.
- **Privacy by Architecture:** No keylogging, no screenshots, no clipboard reading, and no private message scraping—ever.

# COMPANION — Product Specification (Phase 2)

## 1. Product Vision
COMPANION is a Windows-first, local-first desktop productivity and accountability application built around an expressive orange cat mascot (`Milo`). Intended for **students and developers**, COMPANION observes desktop application transitions and optional domain-level Chrome activity transparently under full user control, storing all data locally on the user's machine.

## 2. Phase 2 Capabilities
1. **Chrome MV3 Domain Intelligence (`extension/`):**
   - Captures active, focused, non-incognito, non-restricted website hostnames only (no full URLs, query parameters, page titles, search queries, or page contents).
   - Never counts background tabs, unfocused windows, or idle browser time.
   - Minimal popup displaying connection status, tracking status, active domain, today's browser total, pause/resume toggle, and Open Dashboard action.
2. **Native Messaging & Authenticated Windows Named Pipe (`native/native-host/`, `src/main/browser/`):**
   - Bridges Chrome to Electron Main via `companion-native-host.exe` and a 32-byte token-authenticated local Named Pipe.
   - Provides Windows `HKCU` registry/manifest registration tooling inside Settings and via CLI.
3. **Parent-Child Attribution, Classification & Goal Mapping:**
   - Attaches website durations under parent Chrome sessions without double counting total active time.
   - Four-tier classification (`user_override` → `user_rule` → `default_rule` → `unknown`) across 6 categories (`productive`, `learning`, `communication`, `entertainment`, `neutral`, `unknown`).
   - SQLite-backed Goals CRUD with exclusive app/domain mappings (`unknown` targets excluded from goal progress until explicitly classified).
4. **Dashboard Enhancements:**
   - Added `Websites` view, category breakdown & top websites on `Overview`, date/category/app/domain filters + nested domain rows on `Activity`, app classification & browser domain dropdown on `Applications`, and browser privacy/exclusion/history-clear controls on `Settings`.

## 3. Out of Scope for Phase 2 (Deferred to Phase 3+)
- AI/LLM daily reflection synthesis or 10 PM scheduled reports.
- Cloud backends, authentication, PostgreSQL, Redis, or multi-device sync.
- Firefox extensions or mobile apps.
- Automatic productivity judgement without user rule/override control.

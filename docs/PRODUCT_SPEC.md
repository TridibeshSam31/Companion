# COMPANION — Product Specification (Phase 3)

## 1. Product Vision
COMPANION is a Windows-first, local-first desktop productivity and digital-habits companion built around an expressive animated orange cat mascot (`Milo`) for **students and developers**.

## 2. Phase 3 Capabilities
1. **Deterministic Daily & Weekly Analytics (`src/main/services/analytics/`):**
   - Computes active, idle, locked, total tracked, unknown, application, browser, and website durations plus switches, longest session, idle counts, time-of-day blocks, and day-over-day / week-over-week deltas deterministically without LLM math.
2. **Automated Daily Review & Missed-Report Recovery (`src/main/services/review/`):**
   - Runs at a configurable local schedule (default `22:00` / 10:00 PM) with Windows desktop notification + pet invitation (`Show me` opens Daily Review; `Later` dismisses for that evening).
   - Automatically recovers missed previous-day reports on next launch without duplicating existing reports.
3. **Opt-In AI Insight Engine & Validation (`src/main/services/ai/`):**
   - Provider-independent adapter (`AiInsightProvider`, OpenAI adapter), explicit user consent + Windows DPAPI encrypted credentials, evidence-backed JSON validation rejecting shaming/unsupported claims, and top-3 non-repetitive tomorrow suggestions with user feedback tracking (`accepted`, `completed`, `dismissed`, `ignored`).
4. **Context-Aware Pet Intelligence & UI Views:**
   - Adds `celebrating` milestone animation + contextual short pet messages (`"Your daily review is ready."`, `"Goal reached: ..."`), dedicated `Daily Review` page, and multi-day/weekly `Insights` page.

## 3. Out of Scope for Phase 3 (Deferred to Phase 4 or Explicitly Excluded)
- Conversational chatbots or voice assistants.
- Cloud backends, user accounts, multi-device sync, PostgreSQL, or Redis.
- Autonomous goal edits, app blocking, or Windows installer/auto-update automation.

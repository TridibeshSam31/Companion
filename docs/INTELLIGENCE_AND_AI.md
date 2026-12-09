# COMPANION — Personal Intelligence, Daily Review & Opt-In AI Engine (Phase 3)

## 1. Architecture Separation: Deterministic Analytics vs. AI Narrative

COMPANION computes **every numeric metric deterministically in Electron Main** (`src/main/services/analytics/`):
- `TimeNormalizationService`: Maps timestamps into DST-safe local `YYYY-MM-DD` windows, clips sessions crossing midnight, computes Monday–Sunday week ranges, and buckets learning/entertainment activity into local time-of-day blocks.
- `ActivityMetricsService`: Computes active/idle/locked/unknown seconds, browser totals, application totals, parent-child website totals (zero double counting), application switches, longest active session, and idle periods count.
- `GoalProgressService`: Computes completion %, remaining minutes, contributing sessions, and day-over-day deltas from explicitly mapped non-`unknown` apps and domains only.
- `DailyAggregationService` & `WeeklyAggregationService`: Build `DailyReportMetrics` and `WeeklyMetrics` distinguishing `none`, `disabled`, `partial`, and `complete` tracking days. Missing or disabled days are never treated as zero productivity.

The AI layer (`src/main/services/ai/`) **never** computes raw durations, percentages, or totals. It only narrates and contextualizes already-verified metrics when explicitly opted in.

---

## 2. Opt-In Consent & Data Leaving the Device

AI insight generation is **disabled by default** and strictly requires:
1. User opt-in consent (`ai_settings.consent_given = 1`) after reading the exact payload summary in Settings.
2. AI generation enabled (`ai_settings.enabled = 1`).
3. Configured provider + Windows DPAPI-encrypted credential (`OpenAiInsightProvider` with `Electron.safeStorage`, stored base64 ciphertext in `ai_settings.encrypted_api_key_b64` — plaintext API keys are never persisted).

### Exact Aggregated Payload Shared (Only When Consented)
- `report_date`, `timezone`, `tracking_completeness`
- Integer summary minutes (`active_minutes`, `idle_minutes`, `locked_minutes`, category minutes)
- Goal titles with target vs. actual minutes
- Top app names (`displayName`, category, minutes) and normalized domain names (`github.com`, category, minutes)
- Observable habit counts (`application_switches`, `longest_session_minutes`, `idle_periods`)
- Day-over-day deltas and previously dismissed suggestion titles

### Never Sent Outside the Device
- Full URLs, query parameters, URL fragments, page titles, search queries, form inputs, or page contents
- Raw timestamped `activity_sessions` / `activity_events` streams
- Keystrokes, screenshots, clipboard contents, passwords, or private messages
- API keys in React renderer memory or plaintext SQLite

Users can toggle AI off, clear their encrypted API key, or delete all stored AI summaries (`deleteAiReports()`) at any time while keeping local deterministic metrics intact.

---

## 3. Evidence Validation & Non-Shaming Quality Guardrails

`validateStructuredInsightJson()` (`src/main/services/ai/insight-validator.ts`) validates every AI response:
- Enforces strict JSON schema (`summary`, `highlights[]` with non-empty `evidence_metric`, `improvements[]`, up to 3 `tomorrow_suggestions[]`).
- Rejects shaming, scolding, or clinical/diagnostic claims (`lazy`, `addicted`, `wasted`, `pathetic`, `useless`, `disorder`, etc.).
- Rejects unsupported or fabricated duration figures exceeding or contradicting supplied metrics.
- If validation fails, network is down, rate limits occur, or credentials fail, `InsightGeneratorService` records `generation_status = 'ai_failed'` + `ai_error` cleanly while preserving deterministic metrics and deterministic recommendations.

---

## 4. Daily Review Scheduling & Missed-Report Recovery

`DailyReviewSchedulerService` (`src/main/services/review/daily-review-scheduler.service.ts`):
- Defaults to `22:00` local time (`user_settings.review_time_local`, configurable in Settings).
- Checks on startup and every 30s (`tick()`), making it resilient to laptop sleep, clock/timezone shifts, and DST changes.
- **Missed-report recovery:** If the PC was off/closed at `22:00`, the next launch detects yesterday's local date has activity with no `daily_reports` row and generates it automatically (`is_missed_recovery = 1`).
- **Duplicate prevention:** Enforces SQLite `UNIQUE(report_date)` and an in-flight guard set.
- **Actions:** `Show me` focuses the dashboard on **Daily Review**; `Later` stores `last_dismissed_review_date` for that evening only without pausing activity tracking.

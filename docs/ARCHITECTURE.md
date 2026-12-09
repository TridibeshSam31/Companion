# COMPANION — Architecture Overview (Phase 3)

## 1. Multi-Process & Intelligence Architecture

```text
Windows Operating System (Win32 APIs)          Chrome MV3 Extension (extension/)
        │                                               │ tabs / windows / idle
        ▼                                               ▼
Rust Activity Monitor (native/activity-monitor)  Rust Native Host (native/native-host)
        │ JSON Lines (stdio)                            │ Overlapped Named Pipe
        └──────────────────────┬────────────────────────┘
                               ▼
                 Electron Main Process (src/main/)
                   ├── ActivityMonitorService, SessionEngine, BrowserSessionEngine
                   ├── CompanionSqliteDatabase (sql.js v3) + ReportsRepository
                   ├── DailyAggregationService & WeeklyAggregationService
                   ├── DailyReviewSchedulerService (22:00 local + missed recovery)
                   ├── InsightGeneratorService ──► AiInsightProvider (Opt-In + DPAPI Key)
                   ├── PetStateManager (context-aware moods + milestones)
                   └── Validated IPC Router ──► Sandboxed Preload ──► React Renderer
```

---

## 2. Directory Responsibilities
- `src/main/services/analytics/` — Pure deterministic daily/weekly aggregation, DST-safe time normalization, habit metrics, and explicit mapped goal progress.
- `src/main/services/ai/` — Provider interface (`AiInsightProvider`), OpenAI adapter, factory, DPAPI `SecureCredentialStore`, sanitized prompt builder, evidence/tone `insight-validator.ts`, recommendation ranker, and `InsightGeneratorService`.
- `src/main/services/review/` — `DailyReviewSchedulerService` for configurable local review scheduling, startup missed-report recovery, duplicate prevention, and Windows desktop notifications.
- `src/main/database/migrations.ts` & `reports-repository.ts` — SQLite v5 tables (`daily_reports`, `weekly_reports`, `report_recommendations`, `ai_settings`, `cat_notifications`) and `user_settings` review schedule + Cat & Sounds + startup greeting cooldown fields.
- `src/main/notifications/cat-notification-manager.ts`, `src/main/windows/bubble-window.ts`, & `src/main/audio/offline-sapi-voice.ts` — Persistent Cat-first notifications (startup greeting variants + cooldown, deduplication, `Later` dismissal, `Show my activity` routing without auto-opening the dashboard), multi-monitor/edge-clamped `BubbleWindowManager`, and pre-warmed Windows SAPI5 C# speech host emitting `start`/`boundary`/`end`/`error` events plus fullscreen bounds check.
- `src/renderer/features/pet/` (`cat-animation-machine.ts`, `OrangeCatSvg.tsx`, `CatSpeechBubble.tsx`, `FloatingPetView.tsx`) & `src/renderer/services/sound-service.ts` — 10-state Cat animation machine (`idle`, `noticing`, `greeting`, `talking`, `curious`, `happy`, `celebrating`, `sleeping`, `concerned`, `notification`), boundary-synced talking mouth (`speechPulse`), typing greeting bubble (`bubble.html`), and bundled WAV + offline voice `SoundService` (`MainSapi` primary on Windows + `BrowserSpeechSynthesis` fallback).
- `src/renderer/features/review/` & `insights/` — `DailyReviewPage`, upgraded `InsightsPage` (weekly intelligence, multi-day trends, date presets, recommendation history), and opt-in AI, review, & **Cat & Sounds** controls in `SettingsPage`.

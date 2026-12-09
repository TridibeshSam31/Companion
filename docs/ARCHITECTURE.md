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
- `src/main/database/migrations.ts` & `reports-repository.ts` — SQLite v3 tables (`daily_reports`, `weekly_reports`, `report_recommendations`, `ai_settings`) and `user_settings` review schedule fields.
- `src/renderer/features/review/` & `insights/` — `DailyReviewPage`, upgraded `InsightsPage` (weekly intelligence, multi-day trends, date presets, recommendation history), and opt-in AI & review controls in `SettingsPage`.

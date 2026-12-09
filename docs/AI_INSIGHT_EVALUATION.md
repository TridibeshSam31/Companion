# COMPANION — Phase 5 AI Insight Quality Evaluation Report

**Scope:** [`prompt-builder.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/ai/prompt-builder.ts), [`insight-validator.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/ai/insight-validator.ts), [`insight-generator.service.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/ai/insight-generator.service.ts), [`recommendation-engine.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/ai/recommendation-engine.ts)

---

## 1. Groundedness & Safety Audit

1. **Deterministic Numeric Authority:**
   - All durations (`activeMinutes`, `idleMinutes`, `lockedMinutes`, categories, top 5 apps/domains, goal completion %, deltas, and weekly completeness) are computed purely by [`DailyAggregationService`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/analytics/daily-aggregation.service.ts) and [`aggregateWeeklyMetrics`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/analytics/weekly-aggregation.service.ts) prior to prompt assembly.
   - Prompts never expose raw session rows, raw event timestamps, keystrokes, titles, or full URLs.
2. **Audit Finding & Fix (`P2` Hour-Unit Hallucination Bypass):**
   - *Gap:* `assertSupportedDurationsInEvidence()` validated `\b(\d+)\s*(?:minutes?|mins?)\b`, allowing an LLM to bypass duration checks by phrasing an exaggerated claim in hours (e.g., `"You coded 5 hours today"` when `activeMinutes === 90`).
   - *Fix:* Added hour-unit parsing (`hours` / `hrs` converted to `Math.round(val * 60)` minutes) in [`insight-validator.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/src/main/services/ai/insight-validator.ts) and covered with [`tests/main/phase5-validation-and-accuracy.test.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/phase5-validation-and-accuracy.test.ts).

---

## 2. Controlled Test Dataset Evaluation

Using deterministic test suites in [`phase3-intelligence-and-reports.test.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/phase3-intelligence-and-reports.test.ts) and [`phase5-validation-and-accuracy.test.ts`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/tests/main/phase5-validation-and-accuracy.test.ts):

| Criterion | Test Scenario | Verified Result |
|---|---|---|
| **Grounded Evidence Check** | Daily dataset with `90m` active coding (`Visual Studio Code`), `0m` entertainment | Grounded output citing `90 minutes` and `active_minutes: 90` accepted. |
| **Exaggerated Duration Rejection** | AI returns `"You worked 5 hours continuously today"` against `90m` dataset | Rejected cleanly with `AiProviderError('unsupported_claims')`. |
| **Judgmental / Shaming Tone Rejection** | AI includes `"lazy"`, `"addicted"`, `"wasted"`, or `"disorder"` | Rejected cleanly via `PROHIBITED_SHAMING_PATTERNS`. |
| **AI Unavailable / Error Fallback** | `consentGiven: false`, missing DPAPI key, or simulated OpenAI 429/outage | Deterministic daily summary (`buildDeterministicDailySummaryText`) + rule-based top recommendations still generate reliably without failing the review (`deterministic_only` / `ai_failed`). |
| **Dismissed Recommendation Suppression** | Recent recommendation marked `dismissed` or `ignored` | `recent_dismissed_or_ignored_titles` passed in prompt and suppressed in `selectTopRecommendations()`. |

### Remaining Live OpenAI Human Evaluation
- Automated evaluation uses mock OpenAI provider adapters cleanly; subjective helpfulness of live `gpt-4o-mini` / OpenAI prose across diverse real-user weeks should be scored by external beta testers using [`docs/BETA_FEEDBACK_TEMPLATE.md`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/docs/BETA_FEEDBACK_TEMPLATE.md).

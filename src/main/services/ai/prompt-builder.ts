import type { DailyReportMetrics, WeeklyMetrics } from '@shared/types';
import type { AiDailyPromptPayload, AiWeeklyPromptPayload } from './ai.types';

export const DAILY_INSIGHT_SYSTEM_PROMPT = `You are COMPANION, a calm, evidence-based personal productivity companion.
Analyze ONLY the supplied aggregated JSON metrics. Never guess raw URLs, window titles, or unprovided events.
Distinguish observation from interpretation. Never shame, scold, or make medical/psychological diagnoses.
Do NOT say words like "lazy", "addicted", "wasted", "failure", or "disorder".
Return strict JSON matching this schema:
{
  "summary": "2-3 concise sentences grounded strictly in supplied metrics.",
  "highlights": [
    {
      "title": "short title",
      "description": "specific factual observation",
      "evidence_metric": "exact metric from supplied JSON, e.g. learning_minutes: 90"
    }
  ],
  "improvements": [
    {
      "title": "short opportunity title",
      "description": "factual pattern observation",
      "suggestion": "small non-judgmental adjustment"
    }
  ],
  "tomorrow_suggestions": [
    {
      "title": "short actionable step (max 3)",
      "action": "concrete next step for tomorrow",
      "reason": "linked evidence from today's metrics"
    }
  ]
}`;

export const WEEKLY_INSIGHT_SYSTEM_PROMPT = `You are COMPANION, a calm, evidence-based personal productivity companion.
Analyze ONLY the supplied weekly aggregated JSON metrics. Acknowledge incomplete/missing days honestly without treating them as zero effort.
Return strict JSON with the exact keys: summary, highlights, improvements, tomorrow_suggestions (max 3 items).`;

export function buildDailyPromptPayload(
  metrics: DailyReportMetrics,
  recentDismissedOrIgnoredTitles: readonly string[] = []
): AiDailyPromptPayload {
  return {
    report_date: metrics.reportDate,
    timezone: metrics.timezone,
    tracking_completeness: metrics.trackingCompleteness,
    active_minutes: metrics.activeMinutes,
    idle_minutes: metrics.idleMinutes,
    locked_minutes: metrics.lockedMinutes,
    categories: { ...metrics.categoriesMinutes },
    goals: metrics.goals.map((g) => ({
      name: g.title,
      target_minutes: g.targetMinutes,
      actual_minutes: g.actualMinutes,
      completion_percent: g.completionPercent,
      remaining_minutes: g.remainingMinutes,
      delta_from_previous_day_minutes: g.deltaFromPreviousDayMinutes,
    })),
    top_applications: metrics.topApplications.slice(0, 5).map((app) => ({
      name: app.displayName,
      category: app.category,
      minutes: app.activeMinutes,
      sessions: app.sessionsCount,
    })),
    top_domains: metrics.topDomains.slice(0, 5).map((dom) => ({
      domain: dom.domain,
      category: dom.category,
      minutes: dom.activeMinutes,
      sessions: dom.sessionsCount,
    })),
    habits: {
      application_switches: metrics.habits.applicationSwitches,
      longest_session_minutes: metrics.habits.longestActiveSessionMinutes,
      idle_periods: metrics.habits.idlePeriodsCount,
      browser_active_minutes: metrics.habits.browserActiveMinutes,
    },
    comparison_with_previous_day: { ...metrics.comparisonWithPreviousDay },
    recent_dismissed_or_ignored_titles: [...recentDismissedOrIgnoredTitles].slice(0, 10),
  };
}

export function buildWeeklyPromptPayload(
  metrics: WeeklyMetrics
): AiWeeklyPromptPayload {
  return {
    week_start_date: metrics.weekStartDate,
    week_end_date: metrics.weekEndDate,
    timezone: metrics.timezone,
    days_with_data: metrics.daysWithData,
    complete_days: metrics.completeDays,
    partial_days: metrics.partialDays,
    missing_days: metrics.missingDays,
    total_active_minutes: metrics.totalActiveMinutes,
    average_daily_active_minutes: metrics.averageDailyActiveMinutes,
    learning_minutes: metrics.learningMinutes,
    productive_minutes: metrics.productiveMinutes,
    entertainment_minutes: metrics.entertainmentMinutes,
    goal_completion_rate_percent: metrics.goalCompletionRatePercent,
    top_applications: metrics.topApplications.slice(0, 5),
    top_domains: metrics.topDomains.slice(0, 5),
    previous_week_active_minutes_delta: metrics.previousWeekActiveMinutesDelta,
    previous_week_learning_minutes_delta: metrics.previousWeekLearningMinutesDelta,
  };
}

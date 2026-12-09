import type {
  AiProviderKind,
  AiStructuredInsights,
  DailyReportMetrics,
  WeeklyMetrics,
} from '@shared/types';

export type AiProviderErrorCode =
  | 'provider_unavailable'
  | 'consent_required'
  | 'network_unavailable'
  | 'invalid_credentials'
  | 'rate_limited'
  | 'timeout'
  | 'malformed_output'
  | 'unsupported_claims'
  | 'provider_error';

export class AiProviderError extends Error {
  public readonly code: AiProviderErrorCode;

  constructor(code: AiProviderErrorCode, message: string) {
    super(message);
    this.name = 'AiProviderError';
    this.code = code;
  }
}

export interface AiDailyPromptPayload {
  report_date: string;
  timezone: string;
  tracking_completeness: DailyReportMetrics['trackingCompleteness'];
  active_minutes: number;
  idle_minutes: number;
  locked_minutes: number;
  categories: DailyReportMetrics['categoriesMinutes'];
  goals: Array<{
    name: string;
    target_minutes: number;
    actual_minutes: number;
    completion_percent: number;
    remaining_minutes: number;
    delta_from_previous_day_minutes: number | null;
  }>;
  top_applications: Array<{
    name: string;
    category: string;
    minutes: number;
    sessions: number;
  }>;
  top_domains: Array<{
    domain: string;
    category: string;
    minutes: number;
    sessions: number;
  }>;
  habits: {
    application_switches: number;
    longest_session_minutes: number;
    idle_periods: number;
    browser_active_minutes: number;
  };
  comparison_with_previous_day: DailyReportMetrics['comparisonWithPreviousDay'];
  recent_dismissed_or_ignored_titles: string[];
}

export interface AiWeeklyPromptPayload {
  week_start_date: string;
  week_end_date: string;
  timezone: string;
  days_with_data: number;
  complete_days: number;
  partial_days: number;
  missing_days: number;
  total_active_minutes: number;
  average_daily_active_minutes: number;
  learning_minutes: number;
  productive_minutes: number;
  entertainment_minutes: number;
  goal_completion_rate_percent: number;
  top_applications: WeeklyMetrics['topApplications'];
  top_domains: WeeklyMetrics['topDomains'];
  previous_week_active_minutes_delta: number | null;
  previous_week_learning_minutes_delta: number | null;
}

export interface AiGenerationResponse {
  provider: AiProviderKind;
  model: string;
  rawText: string;
  parsed?: AiStructuredInsights;
}

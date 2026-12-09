import type {
  AiStructuredInsights,
  DailyReport,
  DailyReportMetrics,
  WeeklyMetrics,
  WeeklyReport,
} from '@shared/types';
import type { ReportsRepository } from '../../database/reports-repository';
import { DailyAggregationService } from '../analytics/daily-aggregation.service';
import { getLocalWeekRange, getSystemTimezone, shiftLocalDateKey } from '../analytics/time-normalization.service';
import { aggregateWeeklyMetrics } from '../analytics/weekly-aggregation.service';
import { AiProviderFactory } from './ai-provider.factory';
import { AiProviderError } from './ai.types';
import { validateStructuredInsightJson } from './insight-validator';
import {
  DAILY_INSIGHT_SYSTEM_PROMPT,
  WEEKLY_INSIGHT_SYSTEM_PROMPT,
  buildDailyPromptPayload,
  buildWeeklyPromptPayload,
} from './prompt-builder';
import { selectTopRecommendations } from './recommendation-engine';

export interface InsightGeneratorOptions {
  reportsRepo: ReportsRepository;
  dailyAggregation: DailyAggregationService;
  providerFactory: AiProviderFactory;
  maxRetries?: number;
  now?: () => Date;
  timezoneProvider?: () => string;
}

export class InsightGeneratorService {
  private readonly reportsRepo: ReportsRepository;
  private readonly dailyAggregation: DailyAggregationService;
  private readonly providerFactory: AiProviderFactory;
  private readonly maxRetries: number;
  private readonly now: () => Date;
  private readonly timezoneProvider: () => string;

  constructor(options: InsightGeneratorOptions) {
    this.reportsRepo = options.reportsRepo;
    this.dailyAggregation = options.dailyAggregation;
    this.providerFactory = options.providerFactory;
    this.maxRetries = Math.max(0, options.maxRetries ?? 1);
    this.now = options.now ?? (() => new Date());
    this.timezoneProvider = options.timezoneProvider ?? getSystemTimezone;
  }

  public buildDeterministicDailySummaryText(metrics: DailyReportMetrics): string {
    if (metrics.trackingCompleteness === 'none') {
      return `No desktop activity sessions were recorded for ${metrics.reportDate}.`;
    }
    if (metrics.trackingCompleteness === 'disabled') {
      return `Activity tracking was disabled on ${metrics.reportDate}; no usage was collected.`;
    }
    const parts = [
      `Recorded ${metrics.activeMinutes}m of active time and ${metrics.idleMinutes}m of idle time on ${metrics.reportDate}.`,
    ];
    if (metrics.categoriesMinutes.learning > 0 || metrics.categoriesMinutes.productive > 0) {
      parts.push(
        `Included ${metrics.categoriesMinutes.learning}m learning and ${metrics.categoriesMinutes.productive}m productive activity.`
      );
    }
    if (metrics.goals.length > 0) {
      const done = metrics.goals.filter((g) => g.completionPercent >= 100).length;
      parts.push(`${done} of ${metrics.goals.length} goals met their daily target.`);
    }
    return parts.join(' ');
  }

  public async generateDailyReport(
    reportDate: string,
    options: { isMissedRecovery?: boolean; forceRegenerate?: boolean } = {}
  ): Promise<DailyReport> {
    const existing = this.reportsRepo.getDailyReportByDate(reportDate);
    if (existing && !options.forceRegenerate) {
      return existing;
    }

    const metrics = this.dailyAggregation.aggregateForDate(reportDate);
    const aiSettings = this.reportsRepo.getAiSettings();
    const recentRecs = this.reportsRepo.getRecentRecommendations(30);
    const dismissedTitles = recentRecs
      .filter((r) => r.status === 'dismissed' || r.status === 'ignored')
      .map((r) => r.title);

    let aiSummary: string | null = null;
    let aiInsights: AiStructuredInsights | null = null;
    let aiProviderUsed: string | null = null;
    let aiModelUsed: string | null = null;
    let aiError: string | null = null;
    let generationStatus: DailyReport['generationStatus'] = 'deterministic_only';

    const canAttemptAi =
      aiSettings.enabled &&
      aiSettings.consentGiven &&
      aiSettings.provider !== 'none' &&
      metrics.activeMinutes > 0;

    if (canAttemptAi) {
      let attempt = 0;
      let lastErr: unknown = null;
      while (attempt <= this.maxRetries) {
        attempt += 1;
        try {
          const provider = this.providerFactory.createProvider(aiSettings);
          const payload = buildDailyPromptPayload(metrics, dismissedTitles);
          const response = await provider.generateDailyInsights(
            DAILY_INSIGHT_SYSTEM_PROMPT,
            payload
          );
          const validated = validateStructuredInsightJson(response.rawText, {
            kind: 'daily',
            metrics,
          });
          aiInsights = validated;
          aiSummary = validated.summary;
          aiProviderUsed = response.provider;
          aiModelUsed = response.model;
          generationStatus = 'ai_enriched';
          aiError = null;
          break;
        } catch (err) {
          lastErr = err;
          if (
            err instanceof AiProviderError &&
            (err.code === 'consent_required' ||
              err.code === 'provider_unavailable' ||
              err.code === 'invalid_credentials')
          ) {
            break;
          }
        }
      }

      if (generationStatus !== 'ai_enriched' && lastErr) {
        generationStatus = 'ai_failed';
        aiError =
          lastErr instanceof Error ? lastErr.message : 'Failed to generate AI insights.';
      }
    }

    const recommendations = selectTopRecommendations({
      metrics,
      aiSuggestions: aiInsights?.tomorrowSuggestions,
      recentRecommendations: recentRecs,
      maxCount: 3,
    });

    return this.reportsRepo.upsertDailyReport({
      metrics,
      generationStatus,
      generatedAt: this.now().toISOString(),
      aiSummary,
      aiInsights,
      aiProvider: aiProviderUsed,
      aiModel: aiModelUsed,
      aiError,
      isMissedRecovery: Boolean(options.isMissedRecovery),
      recommendations,
    });
  }

  public async generateWeeklyReport(anchorDate: string): Promise<WeeklyReport> {
    const { weekStartDate, weekEndDate } = getLocalWeekRange(anchorDate);
    const prevStart = shiftLocalDateKey(weekStartDate, -7);
    const prevEnd = shiftLocalDateKey(weekStartDate, -1);

    const currentWeekReports = this.reportsRepo.listDailyReports({
      limit: 14,
      startDate: weekStartDate,
      endDate: weekEndDate,
    });
    const previousWeekReports = this.reportsRepo.listDailyReports({
      limit: 14,
      startDate: prevStart,
      endDate: prevEnd,
    });

    const metrics: WeeklyMetrics = aggregateWeeklyMetrics({
      anchorDate,
      timezone: this.timezoneProvider(),
      currentWeekReports,
      previousWeekReports,
    });

    const aiSettings = this.reportsRepo.getAiSettings();
    let aiSummary: string | null = null;
    let aiInsights: AiStructuredInsights | null = null;

    if (
      aiSettings.enabled &&
      aiSettings.consentGiven &&
      aiSettings.provider !== 'none' &&
      metrics.daysWithData > 0
    ) {
      try {
        const provider = this.providerFactory.createProvider(aiSettings);
        const payload = buildWeeklyPromptPayload(metrics);
        const response = await provider.generateWeeklyInsights(
          WEEKLY_INSIGHT_SYSTEM_PROMPT,
          payload
        );
        aiInsights = validateStructuredInsightJson(response.rawText, {
          kind: 'weekly',
          metrics,
        });
        aiSummary = aiInsights.summary;
      } catch {
        // Deterministic weekly report still persists cleanly even if AI fails.
        aiSummary = null;
        aiInsights = null;
      }
    }

    return this.reportsRepo.upsertWeeklyReport({
      metrics,
      aiSummary,
      aiInsights,
      generatedAt: this.now().toISOString(),
    });
  }
}

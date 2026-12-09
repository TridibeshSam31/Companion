import type {
  ActivityClassification,
  BrowserSessionRecord,
  DailyReport,
  DailyReportComparison,
  DailyReportMetrics,
  DomainRule,
  PersistedActivitySession,
  PersistedGoalItem,
  TrackingCompleteness,
} from '@shared/types';
import { computeActivityMetricsForWindow } from './activity-metrics.service';
import { computeGoalProgressForWindow } from './goal-progress.service';
import {
  formatLocalDateKey,
  getLocalDayBounds,
  getSystemTimezone,
  secondsToRoundedMinutes,
  shiftLocalDateKey,
} from './time-normalization.service';

export interface DailyAnalyticsDataSource {
  getSessionsOverlappingWindow: (
    startIso: string,
    endIso: string
  ) => PersistedActivitySession[];
  getBrowserSessionsOverlappingWindow: (
    startIso: string,
    endIso: string
  ) => BrowserSessionRecord[];
  getApplicationsMetadataMap: () => Map<
    string,
    { executableName: string; displayName: string }
  >;
  getClassifications: () => ActivityClassification[];
  getDomainRules: () => DomainRule[];
  getGoals: (dayStartIso: string, nowIso: string) => PersistedGoalItem[];
  isTrackingEnabled: () => boolean;
  getDailyReportByDate?: (reportDate: string) => DailyReport | null;
}

export function determineTrackingCompleteness(params: {
  trackingEnabled: boolean;
  totalTrackedSeconds: number;
  sessionsCount: number;
  reportDate: string;
  todayDateKey: string;
}): TrackingCompleteness {
  if (!params.trackingEnabled && params.sessionsCount === 0) {
    return 'disabled';
  }
  if (params.sessionsCount === 0 || params.totalTrackedSeconds === 0) {
    return 'none';
  }
  if (params.reportDate === params.todayDateKey) {
    // Today may still be in progress unless active/tracked minutes >= 30m
    return params.totalTrackedSeconds >= 1800 ? 'complete' : 'partial';
  }
  return params.totalTrackedSeconds >= 1800 ? 'complete' : 'partial';
}

export class DailyAggregationService {
  private readonly dataSource: DailyAnalyticsDataSource;
  private readonly now: () => Date;
  private readonly timezoneProvider: () => string;

  constructor(
    dataSource: DailyAnalyticsDataSource,
    options: { now?: () => Date; timezoneProvider?: () => string } = {}
  ) {
    this.dataSource = dataSource;
    this.now = options.now ?? (() => new Date());
    this.timezoneProvider = options.timezoneProvider ?? getSystemTimezone;
  }

  public aggregateForDate(reportDate: string): DailyReportMetrics {
    const nowDate = this.now();
    const nowMs = nowDate.getTime();
    const todayDateKey = formatLocalDateKey(nowDate);
    const { startMs, endMs, startIso, endIso } = getLocalDayBounds(reportDate);
    const effectiveEndIso = reportDate === todayDateKey ? nowDate.toISOString() : endIso;

    const sessions = this.dataSource.getSessionsOverlappingWindow(startIso, endIso);
    const browserSessions = this.dataSource.getBrowserSessionsOverlappingWindow(
      startIso,
      endIso
    );
    const applicationsMeta = this.dataSource.getApplicationsMetadataMap();
    const classifications = this.dataSource.getClassifications();
    const domainRules = this.dataSource.getDomainRules();
    const goals = this.dataSource.getGoals(startIso, effectiveEndIso);

    const activity = computeActivityMetricsForWindow(
      {
        sessions,
        browserSessions,
        applicationsMeta,
        classifications,
        domainRules,
      },
      startMs,
      endMs,
      nowMs
    );

    const prevDateKey = shiftLocalDateKey(reportDate, -1);
    const previousReport = this.dataSource.getDailyReportByDate?.(prevDateKey) ?? null;

    const goalSummaries = computeGoalProgressForWindow(
      {
        goals,
        dayStartMs: startMs,
        dayEndMs: endMs,
        nowMs,
        sessions,
        browserSessions,
        classifications,
        domainRules,
      },
      previousReport?.goalCompletionSummary
    );

    const activeMinutes = secondsToRoundedMinutes(activity.activeSeconds);
    const idleMinutes = secondsToRoundedMinutes(activity.idleSeconds);
    const lockedMinutes = secondsToRoundedMinutes(activity.lockedSeconds);
    const browserActiveMinutes = secondsToRoundedMinutes(activity.browserActiveSeconds);
    const categoriesMinutes = {
      productive: secondsToRoundedMinutes(activity.categoriesSeconds.productive),
      learning: secondsToRoundedMinutes(activity.categoriesSeconds.learning),
      communication: secondsToRoundedMinutes(activity.categoriesSeconds.communication),
      entertainment: secondsToRoundedMinutes(activity.categoriesSeconds.entertainment),
      neutral: secondsToRoundedMinutes(activity.categoriesSeconds.neutral),
      unknown: secondsToRoundedMinutes(activity.categoriesSeconds.unknown),
    };

    const totalTrackedMinutes = activeMinutes + idleMinutes + lockedMinutes;

    const comparisonWithPreviousDay: DailyReportComparison = previousReport
      ? {
          previousReportDate: previousReport.reportDate,
          activeMinutesDelta: activeMinutes - previousReport.activeMinutes,
          learningMinutesDelta:
            categoriesMinutes.learning - previousReport.learningMinutes,
          productiveMinutesDelta:
            categoriesMinutes.productive - previousReport.productiveMinutes,
          entertainmentMinutesDelta:
            categoriesMinutes.entertainment - previousReport.entertainmentMinutes,
          idleMinutesDelta: idleMinutes - previousReport.idleMinutes,
        }
      : {
          previousReportDate: null,
          activeMinutesDelta: null,
          learningMinutesDelta: null,
          productiveMinutesDelta: null,
          entertainmentMinutesDelta: null,
          idleMinutesDelta: null,
        };

    const trackingCompleteness = determineTrackingCompleteness({
      trackingEnabled: this.dataSource.isTrackingEnabled(),
      totalTrackedSeconds: activity.totalTrackedSeconds,
      sessionsCount: sessions.length,
      reportDate,
      todayDateKey,
    });

    return {
      reportDate,
      timezone: this.timezoneProvider(),
      trackingCompleteness,
      totalTrackedMinutes,
      activeMinutes,
      idleMinutes,
      lockedMinutes,
      browserActiveMinutes,
      categoriesMinutes,
      goals: goalSummaries,
      topApplications: activity.topApplications,
      topBrowsers: activity.topBrowsers,
      topDomains: activity.topDomains,
      habits: activity.habits,
      comparisonWithPreviousDay,
    };
  }
}

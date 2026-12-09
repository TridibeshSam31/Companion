import type {
  DailyAppMetric,
  DailyDomainMetric,
  DailyReport,
  WeeklyDailyPoint,
  WeeklyMetrics,
} from '@shared/types';
import { getLocalWeekRange } from './time-normalization.service';

export function aggregateWeeklyMetrics(params: {
  anchorDate: string;
  timezone: string;
  currentWeekReports: readonly DailyReport[];
  previousWeekReports: readonly DailyReport[];
}): WeeklyMetrics {
  const { weekStartDate, weekEndDate, dates } = getLocalWeekRange(params.anchorDate);
  const byDate = new Map<string, DailyReport>();
  for (const report of params.currentWeekReports) {
    byDate.set(report.reportDate, report);
  }

  let completeDays = 0;
  let partialDays = 0;
  let disabledDays = 0;
  let missingDays = 0;
  let daysWithData = 0;

  let totalActiveMinutes = 0;
  let learningMinutes = 0;
  let productiveMinutes = 0;
  let entertainmentMinutes = 0;
  let communicationMinutes = 0;
  let neutralMinutes = 0;
  let unknownMinutes = 0;
  let totalGoalTargets = 0;
  let totalGoalActuals = 0;

  const appAgg = new Map<string, DailyAppMetric>();
  const domainAgg = new Map<string, DailyDomainMetric>();
  const dailyBreakdown: WeeklyDailyPoint[] = [];

  for (const dateKey of dates) {
    const rep = byDate.get(dateKey);
    if (!rep) {
      missingDays += 1;
      dailyBreakdown.push({
        reportDate: dateKey,
        activeMinutes: 0,
        learningMinutes: 0,
        productiveMinutes: 0,
        entertainmentMinutes: 0,
        trackingCompleteness: 'none',
      });
      continue;
    }

    const comp = rep.metrics.trackingCompleteness;
    if (comp === 'complete') completeDays += 1;
    else if (comp === 'partial') partialDays += 1;
    else if (comp === 'disabled') disabledDays += 1;
    else missingDays += 1;

    if (rep.activeMinutes > 0 || rep.idleMinutes > 0 || comp === 'complete' || comp === 'partial') {
      daysWithData += 1;
    }

    totalActiveMinutes += rep.activeMinutes;
    learningMinutes += rep.learningMinutes;
    productiveMinutes += rep.productiveMinutes;
    entertainmentMinutes += rep.entertainmentMinutes;
    communicationMinutes += rep.communicationMinutes;
    neutralMinutes += rep.neutralMinutes;
    unknownMinutes += rep.unknownMinutes;

    for (const goal of rep.goalCompletionSummary) {
      totalGoalTargets += goal.targetMinutes;
      totalGoalActuals += Math.min(goal.targetMinutes, goal.actualMinutes);
    }

    for (const app of rep.metrics.topApplications) {
      const existing = appAgg.get(app.applicationId);
      if (existing) {
        existing.activeMinutes += app.activeMinutes;
        existing.sessionsCount += app.sessionsCount;
      } else {
        appAgg.set(app.applicationId, { ...app });
      }
    }

    for (const dom of rep.metrics.topDomains) {
      const existing = domainAgg.get(dom.domain);
      if (existing) {
        existing.activeMinutes += dom.activeMinutes;
        existing.sessionsCount += dom.sessionsCount;
      } else {
        domainAgg.set(dom.domain, { ...dom });
      }
    }

    dailyBreakdown.push({
      reportDate: dateKey,
      activeMinutes: rep.activeMinutes,
      learningMinutes: rep.learningMinutes,
      productiveMinutes: rep.productiveMinutes,
      entertainmentMinutes: rep.entertainmentMinutes,
      trackingCompleteness: comp,
    });
  }

  // Average over days that actually had tracking data — never divide by missing/disabled days.
  const averageDailyActiveMinutes =
    daysWithData > 0 ? Math.round(totalActiveMinutes / daysWithData) : 0;

  const goalCompletionRatePercent =
    totalGoalTargets > 0
      ? Math.min(100, Math.round((totalGoalActuals / totalGoalTargets) * 100))
      : 0;

  const hasPreviousWeekData = params.previousWeekReports.some(
    (r) => r.activeMinutes > 0 || r.learningMinutes > 0
  );
  const prevActiveTotal = params.previousWeekReports.reduce(
    (acc, r) => acc + r.activeMinutes,
    0
  );
  const prevLearningTotal = params.previousWeekReports.reduce(
    (acc, r) => acc + r.learningMinutes,
    0
  );

  return {
    weekStartDate,
    weekEndDate,
    timezone: params.timezone,
    daysWithData,
    completeDays,
    partialDays,
    disabledDays,
    missingDays,
    hasSufficientTrendData: daysWithData >= 3,
    totalActiveMinutes,
    averageDailyActiveMinutes,
    learningMinutes,
    productiveMinutes,
    entertainmentMinutes,
    communicationMinutes,
    neutralMinutes,
    unknownMinutes,
    goalCompletionRatePercent,
    topApplications: Array.from(appAgg.values())
      .sort((a, b) => b.activeMinutes - a.activeMinutes)
      .slice(0, 10),
    topDomains: Array.from(domainAgg.values())
      .sort((a, b) => b.activeMinutes - a.activeMinutes)
      .slice(0, 10),
    dailyBreakdown,
    previousWeekActiveMinutesDelta: hasPreviousWeekData
      ? totalActiveMinutes - prevActiveTotal
      : null,
    previousWeekLearningMinutesDelta: hasPreviousWeekData
      ? learningMinutes - prevLearningTotal
      : null,
  };
}

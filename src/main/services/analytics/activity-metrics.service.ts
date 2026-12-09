import type {
  CategoryBreakdownTotals,
  DailyAppMetric,
  DailyDomainMetric,
  DailyHabitMetrics,
} from '@shared/types';
import { isBrowserApplicationId } from '../../monitoring/browser-session-engine';
import {
  formatDomainDisplayName,
  resolveTargetClassification,
} from '../../monitoring/classification-engine';
import type { AggregationSessionInput } from './analytics.types';
import {
  clipIntervalSeconds,
  getTimeBlockForTimestamp,
  secondsToRoundedMinutes,
} from './time-normalization.service';

export interface ComputedActivityMetrics {
  activeSeconds: number;
  idleSeconds: number;
  lockedSeconds: number;
  unknownSessionSeconds: number;
  totalTrackedSeconds: number;
  browserActiveSeconds: number;
  categoriesSeconds: CategoryBreakdownTotals;
  topApplications: DailyAppMetric[];
  topBrowsers: DailyAppMetric[];
  topDomains: DailyDomainMetric[];
  habits: DailyHabitMetrics;
}

export function computeActivityMetricsForWindow(
  input: AggregationSessionInput,
  windowStartMs: number,
  windowEndMs: number,
  nowMs: number
): ComputedActivityMetrics {
  const sorted = [...input.sessions].sort(
    (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)
  );

  let activeSeconds = 0;
  let idleSeconds = 0;
  let lockedSeconds = 0;
  let unknownSessionSeconds = 0;
  let browserActiveSeconds = 0;
  let longestActiveSessionSeconds = 0;
  let idlePeriodsCount = 0;
  let applicationSwitches = 0;
  let lastActiveAppId: string | null = null;

  const categoriesSeconds: CategoryBreakdownTotals = {
    productive: 0,
    learning: 0,
    communication: 0,
    entertainment: 0,
    neutral: 0,
    unknown: 0,
  };

  const learningBlocks = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  const entertainmentBlocks = { morning: 0, afternoon: 0, evening: 0, night: 0 };

  const appTotals = new Map<
    string,
    {
      applicationId: string;
      displayName: string;
      executableName: string;
      seconds: number;
      sessions: number;
    }
  >();

  const domainTotals = new Map<
    string,
    {
      domain: string;
      displayName: string;
      seconds: number;
      sessions: number;
    }
  >();

  const browserChildrenByParent = new Map<
    string,
    Array<{ domain: string; seconds: number; startedAt: string }>
  >();

  for (const child of input.browserSessions) {
    const childSecs = clipIntervalSeconds(
      child.startedAt,
      child.endedAt,
      child.durationSeconds,
      windowStartMs,
      windowEndMs,
      nowMs
    );
    if (childSecs <= 0) {
      continue;
    }
    const list = browserChildrenByParent.get(child.parentActivitySessionId) ?? [];
    list.push({
      domain: child.domain.toLowerCase(),
      seconds: childSecs,
      startedAt: child.startedAt,
    });
    browserChildrenByParent.set(child.parentActivitySessionId, list);
  }

  for (const session of sorted) {
    const secs = clipIntervalSeconds(
      session.startedAt,
      session.endedAt,
      session.durationSeconds,
      windowStartMs,
      windowEndMs,
      nowMs
    );
    if (secs <= 0 && session.sessionType !== 'idle') {
      continue;
    }

    if (session.sessionType === 'idle') {
      if (secs > 0) {
        idleSeconds += secs;
        idlePeriodsCount += 1;
      }
      continue;
    }

    if (session.sessionType === 'locked') {
      lockedSeconds += secs;
      continue;
    }

    if (session.sessionType === 'unknown') {
      unknownSessionSeconds += secs;
      categoriesSeconds.unknown += secs;
      continue;
    }

    // Active application session
    activeSeconds += secs;
    if (secs > longestActiveSessionSeconds) {
      longestActiveSessionSeconds = secs;
    }
    if (lastActiveAppId !== null && lastActiveAppId !== session.applicationId) {
      applicationSwitches += 1;
    }
    lastActiveAppId = session.applicationId;

    const appMeta = input.applicationsMeta.get(session.applicationId);
    const existingApp = appTotals.get(session.applicationId) ?? {
      applicationId: session.applicationId,
      displayName: appMeta?.displayName ?? session.applicationName,
      executableName: appMeta?.executableName ?? `${session.applicationId}.exe`,
      seconds: 0,
      sessions: 0,
    };
    existingApp.seconds += secs;
    existingApp.sessions += 1;
    appTotals.set(session.applicationId, existingApp);

    if (isBrowserApplicationId(session.applicationId)) {
      browserActiveSeconds += secs;
      const children = browserChildrenByParent.get(session.id) ?? [];
      let attributedChildSecs = 0;

      for (const child of children) {
        const allowed = Math.min(child.seconds, Math.max(0, secs - attributedChildSecs));
        if (allowed <= 0) {
          continue;
        }
        attributedChildSecs += allowed;

        const resolved = resolveTargetClassification({
          targetType: 'domain',
          targetIdentifier: child.domain,
          classifications: input.classifications,
          domainRules: input.domainRules,
        });
        categoriesSeconds[resolved.category] += allowed;

        const block = getTimeBlockForTimestamp(child.startedAt);
        if (resolved.category === 'learning') {
          learningBlocks[block] += allowed;
        } else if (resolved.category === 'entertainment') {
          entertainmentBlocks[block] += allowed;
        }

        const existingDom = domainTotals.get(child.domain) ?? {
          domain: child.domain,
          displayName: formatDomainDisplayName(child.domain),
          seconds: 0,
          sessions: 0,
        };
        existingDom.seconds += allowed;
        existingDom.sessions += 1;
        domainTotals.set(child.domain, existingDom);
      }

      const unattributed = Math.max(0, secs - attributedChildSecs);
      if (unattributed > 0) {
        const appCls = resolveTargetClassification({
          targetType: 'application',
          targetIdentifier: session.applicationId,
          classifications: input.classifications,
          domainRules: input.domainRules,
        });
        categoriesSeconds[appCls.category] += unattributed;
        const block = getTimeBlockForTimestamp(session.startedAt);
        if (appCls.category === 'learning') {
          learningBlocks[block] += unattributed;
        } else if (appCls.category === 'entertainment') {
          entertainmentBlocks[block] += unattributed;
        }
      }
    } else {
      const resolved = resolveTargetClassification({
        targetType: 'application',
        targetIdentifier: session.applicationId,
        classifications: input.classifications,
        domainRules: input.domainRules,
      });
      categoriesSeconds[resolved.category] += secs;
      const block = getTimeBlockForTimestamp(session.startedAt);
      if (resolved.category === 'learning') {
        learningBlocks[block] += secs;
      } else if (resolved.category === 'entertainment') {
        entertainmentBlocks[block] += secs;
      }
    }
  }

  const allApps: DailyAppMetric[] = Array.from(appTotals.values())
    .sort((a, b) => b.seconds - a.seconds)
    .map((entry) => {
      const cls = resolveTargetClassification({
        targetType: 'application',
        targetIdentifier: entry.applicationId,
        classifications: input.classifications,
        domainRules: input.domainRules,
      });
      return {
        applicationId: entry.applicationId,
        displayName: entry.displayName,
        executableName: entry.executableName,
        category: cls.category,
        activeMinutes: secondsToRoundedMinutes(entry.seconds),
        sessionsCount: entry.sessions,
      };
    });

  const topBrowsers = allApps.filter((a) => isBrowserApplicationId(a.applicationId));

  const topDomains: DailyDomainMetric[] = Array.from(domainTotals.values())
    .sort((a, b) => b.seconds - a.seconds)
    .map((entry) => {
      const cls = resolveTargetClassification({
        targetType: 'domain',
        targetIdentifier: entry.domain,
        classifications: input.classifications,
        domainRules: input.domainRules,
      });
      return {
        domain: entry.domain,
        displayName: entry.displayName,
        category: cls.category,
        activeMinutes: secondsToRoundedMinutes(entry.seconds),
        sessionsCount: entry.sessions,
      };
    });

  const totalTrackedSeconds =
    activeSeconds + idleSeconds + lockedSeconds + unknownSessionSeconds;

  return {
    activeSeconds,
    idleSeconds,
    lockedSeconds,
    unknownSessionSeconds,
    totalTrackedSeconds,
    browserActiveSeconds,
    categoriesSeconds,
    topApplications: allApps.slice(0, 10),
    topBrowsers,
    topDomains: topDomains.slice(0, 10),
    habits: {
      applicationSwitches,
      longestActiveSessionMinutes: secondsToRoundedMinutes(
        longestActiveSessionSeconds
      ),
      idlePeriodsCount,
      browserActiveMinutes: secondsToRoundedMinutes(browserActiveSeconds),
      learningDistributionByBlock: {
        morning: secondsToRoundedMinutes(learningBlocks.morning),
        afternoon: secondsToRoundedMinutes(learningBlocks.afternoon),
        evening: secondsToRoundedMinutes(learningBlocks.evening),
        night: secondsToRoundedMinutes(learningBlocks.night),
      },
      entertainmentDistributionByBlock: {
        morning: secondsToRoundedMinutes(entertainmentBlocks.morning),
        afternoon: secondsToRoundedMinutes(entertainmentBlocks.afternoon),
        evening: secondsToRoundedMinutes(entertainmentBlocks.evening),
        night: secondsToRoundedMinutes(entertainmentBlocks.night),
      },
    },
  };
}

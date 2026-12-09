import type { DailyGoalProgressSummary } from '@shared/types';
import { resolveTargetClassification } from '../../monitoring/classification-engine';
import type { GoalAggregationInput } from './analytics.types';
import {
  clipIntervalSeconds,
  secondsToRoundedMinutes,
} from './time-normalization.service';

export function computeGoalProgressForWindow(
  input: GoalAggregationInput,
  previousGoalSummaries?: readonly DailyGoalProgressSummary[]
): DailyGoalProgressSummary[] {
  const appSeconds = new Map<string, { seconds: number; sessions: number }>();
  const domainSeconds = new Map<string, { seconds: number; sessions: number }>();

  for (const session of input.sessions) {
    if (session.sessionType !== 'active') {
      continue;
    }
    const secs = clipIntervalSeconds(
      session.startedAt,
      session.endedAt,
      session.durationSeconds,
      input.dayStartMs,
      input.dayEndMs,
      input.nowMs
    );
    if (secs <= 0) {
      continue;
    }
    const cls = resolveTargetClassification({
      targetType: 'application',
      targetIdentifier: session.applicationId,
      classifications: input.classifications,
      domainRules: input.domainRules,
    });
    if (cls.category === 'unknown') {
      continue;
    }
    const cur = appSeconds.get(session.applicationId.toLowerCase()) ?? {
      seconds: 0,
      sessions: 0,
    };
    cur.seconds += secs;
    cur.sessions += 1;
    appSeconds.set(session.applicationId.toLowerCase(), cur);
  }

  for (const child of input.browserSessions) {
    const secs = clipIntervalSeconds(
      child.startedAt,
      child.endedAt,
      child.durationSeconds,
      input.dayStartMs,
      input.dayEndMs,
      input.nowMs
    );
    if (secs <= 0) {
      continue;
    }
    const domain = child.domain.toLowerCase();
    const cls = resolveTargetClassification({
      targetType: 'domain',
      targetIdentifier: domain,
      classifications: input.classifications,
      domainRules: input.domainRules,
    });
    if (cls.category === 'unknown') {
      continue;
    }
    const cur = domainSeconds.get(domain) ?? { seconds: 0, sessions: 0 };
    cur.seconds += secs;
    cur.sessions += 1;
    domainSeconds.set(domain, cur);
  }

  const prevById = new Map<string, DailyGoalProgressSummary>();
  if (previousGoalSummaries) {
    for (const prev of previousGoalSummaries) {
      prevById.set(prev.goalId, prev);
    }
  }

  return input.goals.map((goal) => {
    let totalSeconds = 0;
    let contributingSessions = 0;

    for (const appId of goal.mappedApplications) {
      const clean = appId.toLowerCase();
      const cls = resolveTargetClassification({
        targetType: 'application',
        targetIdentifier: clean,
        classifications: input.classifications,
        domainRules: input.domainRules,
      });
      if (cls.category === 'unknown') {
        continue;
      }
      const stat = appSeconds.get(clean);
      if (stat) {
        totalSeconds += stat.seconds;
        contributingSessions += stat.sessions;
      }
    }

    for (const domain of goal.mappedDomains) {
      const clean = domain.toLowerCase();
      const cls = resolveTargetClassification({
        targetType: 'domain',
        targetIdentifier: clean,
        classifications: input.classifications,
        domainRules: input.domainRules,
      });
      if (cls.category === 'unknown') {
        continue;
      }
      const stat = domainSeconds.get(clean);
      if (stat) {
        totalSeconds += stat.seconds;
        contributingSessions += stat.sessions;
      }
    }

    const actualMinutes = secondsToRoundedMinutes(totalSeconds);
    const targetMinutes = Math.max(1, goal.targetMinutes);
    const completionPercent = Math.min(
      100,
      Math.round((actualMinutes / targetMinutes) * 100)
    );
    const remainingMinutes = Math.max(0, targetMinutes - actualMinutes);
    const prev = prevById.get(goal.id);

    return {
      goalId: goal.id,
      title: goal.title,
      category: goal.category,
      targetMinutes: goal.targetMinutes,
      actualMinutes,
      completionPercent,
      remainingMinutes,
      contributingSessions,
      deltaFromPreviousDayMinutes: prev
        ? actualMinutes - prev.actualMinutes
        : null,
    };
  });
}

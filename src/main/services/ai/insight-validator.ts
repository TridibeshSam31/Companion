import type {
  AiStructuredInsights,
  DailyReportMetrics,
  WeeklyMetrics,
} from '@shared/types';
import { AiProviderError } from './ai.types';

const PROHIBITED_SHAMING_PATTERNS: readonly RegExp[] = [
  /\blazy\b/i,
  /\baddicted\b/i,
  /\baddiction\b/i,
  /\bwasted\b/i,
  /\bpathetic\b/i,
  /\buseless\b/i,
  /\bworthless\b/i,
  /\badhd\b/i,
  /\bdepressed\b/i,
  /\bdisorder\b/i,
  /\bcompulsive\b/i,
];

function assertNoJudgmentalLanguage(text: string): void {
  for (const pattern of PROHIBITED_SHAMING_PATTERNS) {
    if (pattern.test(text)) {
      throw new AiProviderError(
        'unsupported_claims',
        `Insight rejected due to judgmental or diagnostic language (${pattern.source}).`
      );
    }
  }
}

function collectAllowedMetricNumbersForDaily(metrics: DailyReportMetrics): Set<number> {
  const nums = new Set<number>([
    0,
    5,
    10,
    15,
    20,
    25,
    30,
    45,
    60,
    100,
    metrics.activeMinutes,
    metrics.idleMinutes,
    metrics.lockedMinutes,
    metrics.totalTrackedMinutes,
    metrics.browserActiveMinutes,
    metrics.categoriesMinutes.productive,
    metrics.categoriesMinutes.learning,
    metrics.categoriesMinutes.entertainment,
    metrics.categoriesMinutes.communication,
    metrics.categoriesMinutes.neutral,
    metrics.categoriesMinutes.unknown,
    metrics.habits.applicationSwitches,
    metrics.habits.longestActiveSessionMinutes,
    metrics.habits.idlePeriodsCount,
  ]);
  for (const g of metrics.goals) {
    nums.add(g.targetMinutes);
    nums.add(g.actualMinutes);
    nums.add(g.completionPercent);
    nums.add(g.remainingMinutes);
    if (g.deltaFromPreviousDayMinutes !== null) {
      nums.add(Math.abs(g.deltaFromPreviousDayMinutes));
    }
  }
  for (const app of metrics.topApplications) {
    nums.add(app.activeMinutes);
    nums.add(app.sessionsCount);
  }
  for (const dom of metrics.topDomains) {
    nums.add(dom.activeMinutes);
    nums.add(dom.sessionsCount);
  }
  if (metrics.comparisonWithPreviousDay.activeMinutesDelta !== null) {
    nums.add(Math.abs(metrics.comparisonWithPreviousDay.activeMinutesDelta));
  }
  if (metrics.comparisonWithPreviousDay.learningMinutesDelta !== null) {
    nums.add(Math.abs(metrics.comparisonWithPreviousDay.learningMinutesDelta));
  }
  return nums;
}

function collectAllowedMetricNumbersForWeekly(metrics: WeeklyMetrics): Set<number> {
  const nums = new Set<number>([
    0,
    5,
    10,
    15,
    20,
    30,
    60,
    100,
    metrics.daysWithData,
    metrics.completeDays,
    metrics.partialDays,
    metrics.disabledDays,
    metrics.missingDays,
    metrics.totalActiveMinutes,
    metrics.averageDailyActiveMinutes,
    metrics.learningMinutes,
    metrics.productiveMinutes,
    metrics.entertainmentMinutes,
    metrics.communicationMinutes,
    metrics.neutralMinutes,
    metrics.unknownMinutes,
    metrics.goalCompletionRatePercent,
  ]);
  for (const app of metrics.topApplications) {
    nums.add(app.activeMinutes);
  }
  for (const dom of metrics.topDomains) {
    nums.add(dom.activeMinutes);
  }
  return nums;
}

function assertSupportedDurationsInEvidence(
  texts: readonly string[],
  allowedNumbers: ReadonlySet<number>,
  maxTotalMinutes: number
): void {
  const durationRegex = /\b(\d{1,5})\s*(?:minutes?|mins?)\b/gi;
  const hourRegex = /\b(\d{1,3}(?:\.\d{1,2})?)\s*(?:hours?|hrs?)\b/gi;
  for (const text of texts) {
    let match: RegExpExecArray | null;
    while ((match = durationRegex.exec(text)) !== null) {
      const value = Number(match[1]);
      if (!allowedNumbers.has(value) && value > maxTotalMinutes && maxTotalMinutes > 0) {
        throw new AiProviderError(
          'unsupported_claims',
          `Insight cited ${value} minutes, which exceeds recorded totals (${maxTotalMinutes}m).`
        );
      }
      // Reject explicitly contradictory large minute counts even when within max if absent from all metrics
      if (!allowedNumbers.has(value) && value > 60) {
        throw new AiProviderError(
          'unsupported_claims',
          `Insight cited unsupported duration metric (${value} minutes).`
        );
      }
    }
    while ((match = hourRegex.exec(text)) !== null) {
      const hourMinutes = Math.round(Number(match[1]) * 60);
      if (hourMinutes > maxTotalMinutes && maxTotalMinutes > 0) {
        throw new AiProviderError(
          'unsupported_claims',
          `Insight cited ${match[1]} hours (${hourMinutes}m), which exceeds recorded totals (${maxTotalMinutes}m).`
        );
      }
    }
  }
}

export function validateStructuredInsightJson(
  rawJsonText: string,
  context:
    | { kind: 'daily'; metrics: DailyReportMetrics }
    | { kind: 'weekly'; metrics: WeeklyMetrics }
): AiStructuredInsights {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch (err) {
    throw new AiProviderError(
      'malformed_output',
      `AI output is not valid JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AiProviderError(
      'malformed_output',
      'AI output root must be a JSON object.'
    );
  }

  const obj = parsed as Record<string, unknown>;
  if (typeof obj.summary !== 'string' || !obj.summary.trim()) {
    throw new AiProviderError(
      'malformed_output',
      'AI output is missing a valid non-empty summary.'
    );
  }

  if (!Array.isArray(obj.highlights)) {
    throw new AiProviderError('malformed_output', 'AI output missing highlights array.');
  }
  if (!Array.isArray(obj.improvements)) {
    throw new AiProviderError(
      'malformed_output',
      'AI output missing improvements array.'
    );
  }
  const rawSuggestions = obj.tomorrow_suggestions ?? obj.tomorrowSuggestions;
  if (!Array.isArray(rawSuggestions)) {
    throw new AiProviderError(
      'malformed_output',
      'AI output missing tomorrow_suggestions array.'
    );
  }

  const highlights = obj.highlights.map((item) => {
    if (typeof item !== 'object' || item === null) {
      throw new AiProviderError('malformed_output', 'Invalid highlight item.');
    }
    const r = item as Record<string, unknown>;
    const evidenceMetric = r.evidence_metric ?? r.evidenceMetric;
    if (
      typeof r.title !== 'string' ||
      !r.title.trim() ||
      typeof r.description !== 'string' ||
      !r.description.trim() ||
      typeof evidenceMetric !== 'string' ||
      !evidenceMetric.trim()
    ) {
      throw new AiProviderError(
        'unsupported_claims',
        'Every highlight must include title, description, and non-empty evidence_metric.'
      );
    }
    return {
      title: r.title.trim(),
      description: r.description.trim(),
      evidenceMetric: evidenceMetric.trim(),
    };
  });

  if (highlights.length === 0) {
    throw new AiProviderError(
      'unsupported_claims',
      'AI insights must contain at least one evidence-backed highlight.'
    );
  }

  const improvements = obj.improvements.map((item) => {
    if (typeof item !== 'object' || item === null) {
      throw new AiProviderError('malformed_output', 'Invalid improvement item.');
    }
    const r = item as Record<string, unknown>;
    if (
      typeof r.title !== 'string' ||
      !r.title.trim() ||
      typeof r.description !== 'string' ||
      !r.description.trim() ||
      typeof r.suggestion !== 'string' ||
      !r.suggestion.trim()
    ) {
      throw new AiProviderError(
        'malformed_output',
        'Improvement items require title, description, and suggestion.'
      );
    }
    return {
      title: r.title.trim(),
      description: r.description.trim(),
      suggestion: r.suggestion.trim(),
    };
  });

  const tomorrowSuggestions = rawSuggestions.slice(0, 3).map((item) => {
    if (typeof item !== 'object' || item === null) {
      throw new AiProviderError('malformed_output', 'Invalid suggestion item.');
    }
    const r = item as Record<string, unknown>;
    if (
      typeof r.title !== 'string' ||
      !r.title.trim() ||
      typeof r.action !== 'string' ||
      !r.action.trim() ||
      typeof r.reason !== 'string' ||
      !r.reason.trim()
    ) {
      throw new AiProviderError(
        'malformed_output',
        'Tomorrow suggestion items require title, action, and reason.'
      );
    }
    return {
      title: r.title.trim(),
      action: r.action.trim(),
      reason: r.reason.trim(),
    };
  });

  const allTexts = [
    obj.summary.trim(),
    ...highlights.flatMap((h) => [h.title, h.description, h.evidenceMetric]),
    ...improvements.flatMap((i) => [i.title, i.description, i.suggestion]),
    ...tomorrowSuggestions.flatMap((s) => [s.title, s.action, s.reason]),
  ];

  for (const t of allTexts) {
    assertNoJudgmentalLanguage(t);
  }

  if (context.kind === 'daily') {
    const allowed = collectAllowedMetricNumbersForDaily(context.metrics);
    assertSupportedDurationsInEvidence(
      [obj.summary.trim(), ...highlights.map((h) => `${h.description} ${h.evidenceMetric}`)],
      allowed,
      Math.max(context.metrics.totalTrackedMinutes, context.metrics.activeMinutes)
    );
  } else {
    const allowed = collectAllowedMetricNumbersForWeekly(context.metrics);
    assertSupportedDurationsInEvidence(
      [obj.summary.trim(), ...highlights.map((h) => `${h.description} ${h.evidenceMetric}`)],
      allowed,
      context.metrics.totalActiveMinutes
    );
  }

  return {
    summary: obj.summary.trim(),
    highlights,
    improvements,
    tomorrowSuggestions,
  };
}

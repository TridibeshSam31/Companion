import type {
  DailyReportMetrics,
  ReportRecommendation,
  TomorrowSuggestion,
} from '@shared/types';

export interface CandidateRecommendation {
  title: string;
  description: string;
  action: string;
  priorityScore: number;
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
}

/**
 * Generates deterministic, evidence-backed, non-judgmental candidate recommendations
 * from measured daily metrics when AI is disabled or as supplements.
 */
export function buildDeterministicRecommendations(
  metrics: DailyReportMetrics
): CandidateRecommendation[] {
  const candidates: CandidateRecommendation[] = [];

  // 1. Closest incomplete goal -> concrete small next step
  const incompleteGoals = metrics.goals
    .filter((g) => g.remainingMinutes > 0 && g.targetMinutes > 0)
    .sort((a, b) => a.remainingMinutes - b.remainingMinutes);

  if (incompleteGoals[0]) {
    const g = incompleteGoals[0];
    const suggestedBlock = Math.min(30, Math.max(10, g.remainingMinutes));
    candidates.push({
      title: `Schedule ${suggestedBlock}m for "${g.title}"`,
      description: `You recorded ${g.actualMinutes}m toward your ${g.targetMinutes}m target (${g.remainingMinutes}m remaining).`,
      action: `Plan one focused ${suggestedBlock}-minute session for ${g.title} tomorrow.`,
      priorityScore: 95,
    });
  }

  // 2. Unclassified active time -> encourage explicit rule assignment
  if (metrics.categoriesMinutes.unknown >= 20) {
    candidates.push({
      title: 'Classify uncategorized apps or domains',
      description: `${metrics.categoriesMinutes.unknown}m of active time is currently marked Unknown.`,
      action: 'Review Applications and Websites to classify frequent tools and domains.',
      priorityScore: 85,
    });
  }

  // 3. High entertainment / evening shift comparison (purely factual, non-shaming)
  if (
    metrics.categoriesMinutes.entertainment >= 45 &&
    metrics.categoriesMinutes.learning + metrics.categoriesMinutes.productive > 0
  ) {
    candidates.push({
      title: 'Protect an early study block before leisure browsing',
      description: `Recorded ${metrics.categoriesMinutes.entertainment}m in entertainment alongside ${metrics.categoriesMinutes.learning + metrics.categoriesMinutes.productive}m of learning and productive work.`,
      action: 'Start tomorrow with a 25-minute goal block before opening entertainment sites.',
      priorityScore: 75,
    });
  }

  // 4. Positive continuity when learning or productive increased day-over-day
  if (
    metrics.comparisonWithPreviousDay.learningMinutesDelta !== null &&
    metrics.comparisonWithPreviousDay.learningMinutesDelta > 0
  ) {
    candidates.push({
      title: 'Repeat your learning cadence tomorrow',
      description: `Learning time increased by ${metrics.comparisonWithPreviousDay.learningMinutesDelta}m compared with ${metrics.comparisonWithPreviousDay.previousReportDate}.`,
      action: 'Keep the same first-session routine that supported today’s learning block.',
      priorityScore: 70,
    });
  }

  // 5. Frequent idle breaks / long uninterrupted block check
  if (metrics.habits.longestActiveSessionMinutes >= 90 && metrics.habits.idlePeriodsCount === 0) {
    candidates.push({
      title: 'Add a short screen break after 90-minute stretches',
      description: `Your longest continuous active session today was ${metrics.habits.longestActiveSessionMinutes}m.`,
      action: 'Take a 5-minute away-from-desk stretch after long coding or study blocks.',
      priorityScore: 65,
    });
  }

  return candidates;
}

/**
 * Ranks and caps suggestions to at most 3 non-repetitive, high-value recommendations,
 * suppressing titles recently dismissed or ignored by the user.
 */
export function selectTopRecommendations(params: {
  metrics: DailyReportMetrics;
  aiSuggestions?: readonly TomorrowSuggestion[];
  recentRecommendations?: readonly ReportRecommendation[];
  maxCount?: number;
}): Array<{ title: string; description: string; action: string }> {
  const maxCount = params.maxCount ?? 3;
  const suppressedTitles = new Set<string>();
  const acceptedOrCompletedTitles = new Set<string>();

  for (const rec of params.recentRecommendations ?? []) {
    const key = normalizeTitle(rec.title);
    if (rec.status === 'dismissed' || rec.status === 'ignored') {
      suppressedTitles.add(key);
    } else if (rec.status === 'completed') {
      acceptedOrCompletedTitles.add(key);
    }
  }

  const combined: CandidateRecommendation[] = [];

  for (const [idx, s] of (params.aiSuggestions ?? []).entries()) {
    combined.push({
      title: s.title,
      description: s.reason,
      action: s.action,
      priorityScore: 110 - idx * 5,
    });
  }

  combined.push(...buildDeterministicRecommendations(params.metrics));

  const seen = new Set<string>();
  const selected: Array<{ title: string; description: string; action: string }> = [];

  const sorted = [...combined].sort((a, b) => b.priorityScore - a.priorityScore);

  for (const item of sorted) {
    const key = normalizeTitle(item.title);
    if (!key || seen.has(key)) {
      continue;
    }
    if (suppressedTitles.has(key) || acceptedOrCompletedTitles.has(key)) {
      continue;
    }
    seen.add(key);
    selected.push({
      title: item.title,
      description: item.description,
      action: item.action,
    });
    if (selected.length >= maxCount) {
      break;
    }
  }

  return selected;
}

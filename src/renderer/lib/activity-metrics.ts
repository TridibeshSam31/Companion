import type {
  ActivityCategory,
  GoalItem,
  MockApplication,
} from '@shared/types';

export interface CategoryTotals {
  productive: number;
  learning: number;
  entertainment: number;
  communication: number;
  neutral: number;
  unknown: number;
}

export interface OverviewSummaryMetrics {
  activeMinutes: number;
  goalAlignedMinutes: number;
  idleMinutes: number;
  entertainmentMinutes: number;
  categoryTotals: CategoryTotals;
  completedGoalsCount: number;
  totalGoalsCount: number;
}

export function computeCategoryTotals(
  applications: readonly MockApplication[]
): CategoryTotals {
  const totals: CategoryTotals = {
    productive: 0,
    learning: 0,
    entertainment: 0,
    communication: 0,
    neutral: 0,
    unknown: 0,
  };

  for (const app of applications) {
    totals[app.category] += app.minutesToday;
  }

  return totals;
}

export function computeOverviewSummary(
  applications: readonly MockApplication[],
  goals: readonly GoalItem[],
  idleMinutes: number
): OverviewSummaryMetrics {
  const categoryTotals = computeCategoryTotals(applications);
  const activeMinutes =
    categoryTotals.productive +
    categoryTotals.learning +
    categoryTotals.entertainment +
    categoryTotals.communication +
    categoryTotals.neutral +
    categoryTotals.unknown;

  // Goal-aligned time sums productive + learning demo categories so category edits reflect live.
  const goalAlignedMinutes = categoryTotals.productive + categoryTotals.learning;
  const completedGoalsCount = goals.filter((goal) => goal.completed).length;

  return {
    activeMinutes,
    goalAlignedMinutes,
    idleMinutes,
    entertainmentMinutes: categoryTotals.entertainment,
    categoryTotals,
    completedGoalsCount,
    totalGoalsCount: goals.length,
  };
}

export function getGreetingForHour(hour24: number): string {
  if (hour24 < 12) {
    return 'Good morning';
  }
  if (hour24 < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

export function getCategoryPercentage(
  categoryMinutes: number,
  totalMinutes: number
): number {
  if (totalMinutes <= 0) {
    return 0;
  }
  return Math.round((categoryMinutes / totalMinutes) * 100);
}

export function isGoalAlignedCategory(category: ActivityCategory): boolean {
  return category === 'productive' || category === 'learning';
}

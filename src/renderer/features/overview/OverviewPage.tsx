import React, { useMemo } from 'react';
import { Clock, Coffee, Flame, Target, Tv } from 'lucide-react';
import { ACTIVITY_CATEGORIES, formatMinutes } from '@shared/categories';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge, DemoBadge } from '@renderer/components/Badge';
import { ProgressBar } from '@renderer/components/ProgressBar';
import { HourlyTimelineChart } from '@renderer/components/HourlyTimelineChart';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import {
  computeOverviewSummary,
  getCategoryPercentage,
  getGreetingForHour,
} from '@renderer/lib/activity-metrics';
import {
  DEMO_HOURLY_ACTIVITY,
  DEMO_IDLE_MINUTES,
  DEMO_PET_OBSERVATIONS,
} from '@renderer/mock-data/demo-data';

export const OverviewPage: React.FC = () => {
  const { applications, goals, setActiveSection } = useCompanionState();

  const now = new Date();
  const greeting = getGreetingForHour(now.getHours());
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const summary = useMemo(
    () => computeOverviewSummary(applications, goals, DEMO_IDLE_MINUTES),
    [applications, goals]
  );

  const statCards = [
    {
      label: 'Active Computer Time',
      value: formatMinutes(summary.activeMinutes),
      subtext: 'Sample session total (Demo)',
      icon: Clock,
      accent: 'text-orange-300',
    },
    {
      label: 'Goal-Aligned Time',
      value: formatMinutes(summary.goalAlignedMinutes),
      subtext: 'Productive + Learning categories',
      icon: Target,
      accent: 'text-emerald-300',
    },
    {
      label: 'Idle Time',
      value: formatMinutes(summary.idleMinutes),
      subtext: 'Breaks & away time (Demo)',
      icon: Coffee,
      accent: 'text-sky-300',
    },
    {
      label: 'Entertainment Time',
      value: formatMinutes(summary.entertainmentMinutes),
      subtext: 'Leisure & video breaks (Demo)',
      icon: Tv,
      accent: 'text-rose-300',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Hero Greeting Card */}
      <Card className="border-orange-500/20 bg-gradient-to-br from-surface-900 via-surface-900 to-orange-950/20">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-orange-300">
                {formattedDate}
              </span>
              <DemoBadge />
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-white">
              {greeting}! Ready for a calm, focused day?
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              Here is your Phase 0 interactive preview showing how COMPANION brings
              together activity blocks, daily goals, and gentle reflections.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-surface-950/70 px-4 py-2.5">
            <OrangeCatSvg mood="happy" size={56} />
            <div className="text-xs">
              <div className="font-semibold text-orange-200">Milo says hi!</div>
              <div className="text-slate-400">
                {summary.completedGoalsCount} of {summary.totalGoalsCount} demo goals
                complete
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* 4 Key Time Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">
                  {stat.label}
                </span>
                <Icon className={`h-4 w-4 ${stat.accent}`} aria-hidden="true" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-white">
                {stat.value}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">{stat.subtext}</div>
            </Card>
          );
        })}
      </div>

      {/* Category Breakdown & Hourly Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader
            title="Activity Category Breakdown"
            subtitle="Updates dynamically if you reclassify demo apps"
            rightSlot={<DemoBadge />}
          />

          {/* Stacked proportional bar */}
          <div className="mb-4 flex h-3 w-full overflow-hidden rounded-full bg-surface-800">
            {ACTIVITY_CATEGORIES.map((category) => {
              const minutes = summary.categoryTotals[category.id];
              const pct = getCategoryPercentage(minutes, summary.activeMinutes);
              if (pct <= 0) {
                return null;
              }
              return (
                <div
                  key={category.id}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: category.dotColor,
                  }}
                  title={`${category.label}: ${formatMinutes(minutes)} (${pct}%)`}
                />
              );
            })}
          </div>

          <div className="space-y-3">
            {ACTIVITY_CATEGORIES.map((category) => {
              const minutes = summary.categoryTotals[category.id];
              const pct = getCategoryPercentage(minutes, summary.activeMinutes);
              return (
                <div key={category.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      {category.label}
                    </span>
                    <span className="font-mono text-slate-300">
                      {formatMinutes(minutes)} ({pct}%)
                    </span>
                  </div>
                  <ProgressBar
                    value={minutes}
                    max={Math.max(1, summary.activeMinutes)}
                    barClassName={category.barClass}
                    ariaLabel={`${category.label} share`}
                  />
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader
            title="Hourly Activity Timeline"
            subtitle="Sample 09:00 – 15:00 focus & break cadence"
            rightSlot={<DemoBadge />}
          />
          <HourlyTimelineChart points={DEMO_HOURLY_ACTIVITY} />
        </Card>
      </div>

      {/* Daily Goal Progress & Pet Observations */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Daily Goal Progress"
            subtitle="In-memory Phase 0 goals"
            rightSlot={
              <button
                type="button"
                onClick={() => setActiveSection('goals')}
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-xs font-medium text-orange-300 transition hover:border-orange-500/35 hover:bg-surface-700"
              >
                Manage Goals
              </button>
            }
          />
          <div className="space-y-3.5">
            {goals.slice(0, 4).map((goal) => (
              <div
                key={goal.id}
                className="rounded-xl border border-white/5 bg-surface-950/60 p-3"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-medium ${
                        goal.completed
                          ? 'text-emerald-300 line-through decoration-emerald-400/50'
                          : 'text-slate-100'
                      }`}
                    >
                      {goal.title}
                    </span>
                    <CategoryBadge category={goal.category} />
                  </div>
                  <span className="font-mono text-xs text-slate-300">
                    {formatMinutes(goal.completedMinutes)} /{' '}
                    {formatMinutes(goal.targetMinutes)}
                  </span>
                </div>
                <ProgressBar
                  value={goal.completedMinutes}
                  max={goal.targetMinutes}
                  barClassName={
                    goal.completed
                      ? 'bg-emerald-400'
                      : 'bg-gradient-to-r from-orange-500 to-amber-400'
                  }
                  ariaLabel={goal.title}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader
            title="Pet Observations"
            subtitle="Friendly sample notes from Milo"
            rightSlot={<DemoBadge />}
          />
          <div className="space-y-3">
            {DEMO_PET_OBSERVATIONS.map((obs) => (
              <div
                key={obs.id}
                className="flex gap-3 rounded-xl border border-white/5 bg-surface-950/60 p-3"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-900">
                  <OrangeCatSvg mood={obs.mood} size={36} />
                </div>
                <div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <Flame className="h-3 w-3 text-orange-400" aria-hidden="true" />
                    <span className="font-mono">{obs.timestamp}</span>
                    <span className="capitalize text-orange-300">({obs.mood})</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-200">
                    {obs.message}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

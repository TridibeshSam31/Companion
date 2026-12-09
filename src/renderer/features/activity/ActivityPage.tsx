import React, { useMemo } from 'react';
import { ACTIVITY_CATEGORIES, formatMinutes } from '@shared/categories';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge, DemoBadge } from '@renderer/components/Badge';
import { ProgressBar } from '@renderer/components/ProgressBar';
import { HourlyTimelineChart } from '@renderer/components/HourlyTimelineChart';
import {
  computeCategoryTotals,
  getCategoryPercentage,
} from '@renderer/lib/activity-metrics';
import {
  DEMO_ACTIVITY_SESSIONS,
  DEMO_HOURLY_ACTIVITY,
} from '@renderer/mock-data/demo-data';

export const ActivityPage: React.FC = () => {
  const { applications } = useCompanionState();

  const categoryTotals = useMemo(
    () => computeCategoryTotals(applications),
    [applications]
  );

  const totalActiveMinutes = useMemo(
    () => applications.reduce((sum, app) => sum + app.minutesToday, 0),
    [applications]
  );

  const sortedApps = useMemo(
    () => [...applications].sort((a, b) => b.minutesToday - a.minutesToday),
    [applications]
  );

  const appCategoryLookup = useMemo(() => {
    const map = new Map<string, (typeof applications)[number]['category']>();
    for (const app of applications) {
      map.set(app.id, app.category);
    }
    return map;
  }, [applications]);

  return (
    <div className="space-y-5">
      {/* Category-wise Breakdown */}
      <Card>
        <CardHeader
          title="Category-wise Breakdown"
          subtitle="All five COMPANION activity categories (Demo totals)"
          rightSlot={<DemoBadge />}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ACTIVITY_CATEGORIES.map((category) => {
            const minutes = categoryTotals[category.id];
            const pct = getCategoryPercentage(minutes, totalActiveMinutes);
            return (
              <div
                key={category.id}
                className="rounded-xl border border-white/10 bg-surface-950/70 p-3.5"
              >
                <CategoryBadge category={category.id} />
                <div className="mt-3 font-mono text-xl font-bold text-white">
                  {formatMinutes(minutes)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {pct}% of sample active time
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Application-wise Activity & Hourly Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader
            title="Application-wise Activity"
            subtitle="Ranked by sample duration today"
            rightSlot={<DemoBadge />}
          />
          <div className="space-y-3.5">
            {sortedApps.map((app) => (
              <div
                key={app.id}
                className="rounded-xl border border-white/5 bg-surface-950/60 p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-slate-100">
                      {app.name}
                    </span>
                    <CategoryBadge category={app.category} />
                  </div>
                  <span className="font-mono text-xs text-slate-300">
                    {formatMinutes(app.minutesToday)} · {app.sessionsCount} sessions
                  </span>
                </div>
                <ProgressBar
                  value={app.minutesToday}
                  max={Math.max(1, totalActiveMinutes)}
                  ariaLabel={`${app.name} duration`}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader
            title="Hourly Timeline"
            subtitle="Sample activity distribution across the day"
            rightSlot={<DemoBadge />}
          />
          <HourlyTimelineChart points={DEMO_HOURLY_ACTIVITY} />
        </Card>
      </div>

      {/* Session List */}
      <Card>
        <CardHeader
          title="Demo Session List"
          subtitle="Chronological sample sessions for Phase 0 preview"
          rightSlot={<DemoBadge />}
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Time Window</th>
                <th className="py-2.5 pr-4 font-medium">Application</th>
                <th className="py-2.5 pr-4 font-medium">Category</th>
                <th className="py-2.5 pr-4 font-medium">Duration</th>
                <th className="py-2.5 font-medium">Sample Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {DEMO_ACTIVITY_SESSIONS.map((session) => {
                const category = appCategoryLookup.get(session.appId) ?? 'unknown';
                return (
                  <tr key={session.id} className="hover:bg-surface-800/40">
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-300">
                      {session.startTime} – {session.endTime}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-slate-100">
                      {session.appName}
                    </td>
                    <td className="py-2.5 pr-4">
                      <CategoryBadge category={category} />
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-300">
                      {formatMinutes(session.durationMinutes)}
                    </td>
                    <td className="py-2.5 text-xs text-slate-400">
                      {session.focusNote}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

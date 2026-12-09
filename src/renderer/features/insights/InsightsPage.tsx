import React from 'react';
import { BarChart3, Clock, Info, Sparkles } from 'lucide-react';
import { formatDurationSeconds } from '@shared/categories';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { EmptyStatePanel } from '@renderer/components/StatusViews';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';

export const InsightsPage: React.FC = () => {
  const { activityData, petMood } = useCompanionState();
  const { todaySummary, applications } = activityData;

  const hasData =
    todaySummary.sessionsCount > 0 ||
    todaySummary.activeSeconds > 0 ||
    todaySummary.idleSeconds > 0;
  const topApp = applications[0] ?? null;

  return (
    <div className="space-y-5">
      <Card className="border-orange-500/20 bg-gradient-to-br from-surface-900 via-surface-900 to-orange-950/15">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-500/25 bg-surface-950">
            <OrangeCatSvg mood={petMood} size={44} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white">
                Factual Usage Summary
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-surface-900 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                <Info className="h-3 w-3 text-orange-400" aria-hidden="true" />
                AI reflections arrive in Phase 3
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Phase 1 summarizes only measured local SQLite metrics. No AI/LLM
              reflection or external analysis runs in this phase.
            </p>
          </div>
        </div>
      </Card>

      {!hasData ? (
        <EmptyStatePanel
          title="Not enough recorded activity yet"
          description="Once COMPANION records active and idle sessions today, factual usage highlights will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardHeader
              title="Measured Focus vs. Idle"
              rightSlot={<Clock className="h-4 w-4 text-orange-400" />}
            />
            <p className="text-sm text-slate-200">
              Today you recorded{' '}
              <span className="font-mono font-semibold text-orange-300">
                {formatDurationSeconds(todaySummary.activeSeconds)}
              </span>{' '}
              of active foreground time and{' '}
              <span className="font-mono font-semibold text-sky-300">
                {formatDurationSeconds(todaySummary.idleSeconds)}
              </span>{' '}
              of idle time.
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Most-Focused Application"
              rightSlot={<BarChart3 className="h-4 w-4 text-emerald-400" />}
            />
            <p className="text-sm text-slate-200">
              {topApp ? (
                <>
                  Your most-used application today is{' '}
                  <strong className="text-white">{topApp.displayName}</strong> (
                  <span className="font-mono text-orange-300">
                    {formatDurationSeconds(topApp.totalActiveSeconds)}
                  </span>{' '}
                  across {topApp.sessionsCount} sessions).
                </>
              ) : (
                'No foreground applications recorded yet today.'
              )}
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Session Cadence"
              rightSlot={<Sparkles className="h-4 w-4 text-amber-400" />}
            />
            <p className="text-sm text-slate-200">
              <span className="font-mono font-semibold text-white">
                {todaySummary.sessionsCount}
              </span>{' '}
              activity intervals have been persisted locally today across{' '}
              <span className="font-mono font-semibold text-white">
                {applications.length}
              </span>{' '}
              detected applications.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
};

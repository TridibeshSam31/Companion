import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  CheckCircle2,
  Clock,
  Globe,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { formatDurationSeconds, formatMinutes } from '@shared/categories';
import type { InsightsTrendFilter } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { ProgressBar } from '@renderer/components/ProgressBar';
import { EmptyStatePanel } from '@renderer/components/StatusViews';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';

export const InsightsPage: React.FC = () => {
  const {
    activityData,
    petMood,
    dailyReports,
    weeklyReports,
    isGeneratingReport,
    loadDailyReports,
    loadDailyReport,
    generateWeeklyReport,
    setActiveSection,
  } = useCompanionState();

  const [preset, setPreset] = useState<InsightsTrendFilter['preset']>('last7days');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const { todaySummary, applications, websites } = activityData;
  const latestWeek = weeklyReports[0] ?? null;

  const hasTodayData =
    todaySummary.sessionsCount > 0 ||
    todaySummary.activeSeconds > 0 ||
    todaySummary.idleSeconds > 0;

  const handlePresetChange = (nextPreset: InsightsTrendFilter['preset']) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      void loadDailyReports({ preset: nextPreset });
    } else if (customStart && customEnd) {
      void loadDailyReports({
        preset: 'custom',
        startDate: customStart,
        endDate: customEnd,
      });
    }
  };

  const applyCustomRange = () => {
    if (customStart && customEnd) {
      void loadDailyReports({
        preset: 'custom',
        startDate: customStart,
        endDate: customEnd,
      });
    }
  };

  const allRecommendations = useMemo(
    () =>
      dailyReports.flatMap((rep) =>
        rep.recommendations.map((rec) => ({
          ...rec,
          reportDate: rep.reportDate,
        }))
      ),
    [dailyReports]
  );

  const hasSufficientMultiDayTrend = dailyReports.filter((r) => r.activeMinutes > 0).length >= 3;
  const maxDayActive = Math.max(
    1,
    ...dailyReports.map((r) => r.activeMinutes)
  );

  return (
    <div className="space-y-5">
      {/* Header & Range Filter */}
      <Card className="border-orange-500/20 bg-gradient-to-br from-surface-900 via-surface-900 to-orange-950/15">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-500/25 bg-surface-950">
              <OrangeCatSvg mood={petMood} size={44} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-white">
                  Personal Intelligence &amp; Trends
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-orange-500/30 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-medium text-orange-200">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Daily &amp; Weekly Insights
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Deterministic aggregations paired with optional opt-in AI reflections.
                Incomplete tracking periods are labeled honestly.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['today', 'Today'],
                ['yesterday', 'Yesterday'],
                ['last7days', 'Last 7 days'],
                ['last30days', 'Last 30 days'],
                ['custom', 'Custom'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handlePresetChange(id)}
                className={`rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                  preset === id
                    ? 'bg-orange-500/20 text-orange-200 ring-1 ring-orange-500/40'
                    : 'border border-white/10 bg-surface-950 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              disabled={isGeneratingReport}
              onClick={() => void generateWeeklyReport()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-orange-400 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isGeneratingReport ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh Weekly Summary
            </button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="mt-3 flex flex-wrap items-end gap-2.5 border-t border-white/10 pt-3">
            <div>
              <label
                htmlFor="insights-start-date"
                className="mb-1 block text-[11px] text-slate-400"
              >
                Start Date
              </label>
              <input
                id="insights-start-date"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label
                htmlFor="insights-end-date"
                className="mb-1 block text-[11px] text-slate-400"
              >
                End Date
              </label>
              <input
                id="insights-end-date"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1 font-mono text-xs text-white"
              />
            </div>
            <button
              type="button"
              onClick={applyCustomRange}
              className="rounded-lg border border-orange-500/35 bg-orange-500/15 px-3 py-1.5 text-xs font-medium text-orange-200"
            >
              Apply
            </button>
          </div>
        )}
      </Card>

      {/* Today Snapshot */}
      {!hasTodayData && dailyReports.length === 0 ? (
        <EmptyStatePanel
          title="Not enough recorded activity yet"
          description="Once COMPANION records local sessions or generates daily reports, insights and trends will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardHeader
              title="Today's Live Focus"
              rightSlot={<Clock className="h-4 w-4 text-orange-400" />}
            />
            <p className="text-sm text-slate-200">
              Active:{' '}
              <span className="font-mono font-semibold text-orange-300">
                {formatDurationSeconds(todaySummary.activeSeconds)}
              </span>{' '}
              · Browser:{' '}
              <span className="font-mono font-semibold text-amber-300">
                {formatDurationSeconds(todaySummary.browserActiveSeconds)}
              </span>{' '}
              · Idle:{' '}
              <span className="font-mono font-semibold text-sky-300">
                {formatDurationSeconds(todaySummary.idleSeconds)}
              </span>
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Top App & Top Domain"
              rightSlot={<Globe className="h-4 w-4 text-amber-400" />}
            />
            <p className="text-sm text-slate-200">
              {applications[0] ? (
                <>
                  <strong className="text-white">{applications[0].displayName}</strong> (
                  <span className="font-mono text-orange-300">
                    {formatDurationSeconds(applications[0].totalActiveSeconds)}
                  </span>
                  )
                </>
              ) : (
                'No foreground app recorded yet'
              )}
              {websites[0] && (
                <>
                  {' · '}
                  <strong className="font-mono text-white">{websites[0].domain}</strong> (
                  <span className="font-mono text-amber-300">
                    {formatDurationSeconds(websites[0].totalSeconds)}
                  </span>
                  )
                </>
              )}
            </p>
          </Card>

          <Card>
            <CardHeader
              title="Stored Reports"
              rightSlot={<BarChart3 className="h-4 w-4 text-emerald-400" />}
            />
            <p className="text-sm text-slate-200">
              <span className="font-mono font-semibold text-white">
                {dailyReports.length}
              </span>{' '}
              daily reports and{' '}
              <span className="font-mono font-semibold text-white">
                {weeklyReports.length}
              </span>{' '}
              weekly summaries persisted locally.
            </p>
          </Card>
        </div>
      )}

      {/* Weekly Intelligence */}
      <Card>
        <CardHeader
          title="Weekly Summary"
          subtitle={
            latestWeek
              ? `${latestWeek.weekStartDate} to ${latestWeek.weekEndDate} (${latestWeek.metrics.daysWithData} active days, ${latestWeek.metrics.missingDays} unrecorded)`
              : 'Click Refresh Weekly Summary to aggregate this week’s daily reports'
          }
          rightSlot={<CalendarRange className="h-4 w-4 text-orange-400" />}
        />

        {!latestWeek ? (
          <EmptyStatePanel
            title="No weekly summary generated yet"
            description="Generate daily reports or click Refresh Weekly Summary above once daily records exist."
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                <div className="text-[11px] text-slate-400">Total Active</div>
                <div className="mt-1 font-mono text-lg font-bold text-white">
                  {formatMinutes(latestWeek.metrics.totalActiveMinutes)}
                </div>
              </div>
              <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                <div className="text-[11px] text-slate-400">Daily Avg (Tracked Days)</div>
                <div className="mt-1 font-mono text-lg font-bold text-orange-200">
                  {formatMinutes(latestWeek.metrics.averageDailyActiveMinutes)}
                </div>
              </div>
              <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                <div className="text-[11px] text-slate-400">Learning + Productive</div>
                <div className="mt-1 font-mono text-lg font-bold text-emerald-200">
                  {formatMinutes(
                    latestWeek.metrics.learningMinutes +
                      latestWeek.metrics.productiveMinutes
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                <div className="text-[11px] text-slate-400">Goal Completion</div>
                <div className="mt-1 font-mono text-lg font-bold text-amber-200">
                  {latestWeek.metrics.goalCompletionRatePercent}%
                </div>
              </div>
            </div>

            {!latestWeek.metrics.hasSufficientTrendData ? (
              <p className="rounded-xl border border-white/10 bg-surface-950/60 px-3.5 py-2.5 text-xs text-slate-300">
                Trend comparison requires at least 3 days of recorded activity this week
                ({latestWeek.metrics.daysWithData} recorded so far; missing/disabled days
                are never counted as zero effort).
              </p>
            ) : (
              latestWeek.aiSummary && (
                <p className="rounded-xl border border-orange-500/20 bg-orange-500/5 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200">
                  {latestWeek.aiSummary}
                </p>
              )
            )}
          </div>
        )}
      </Card>

      {/* Activity & Goal Progress Trends */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader
            title="Daily Reports History & Trends"
            subtitle="Click any day to open its full Daily Review"
            rightSlot={<TrendingUp className="h-4 w-4 text-orange-400" />}
          />
          {!hasSufficientMultiDayTrend && dailyReports.length > 0 && (
            <p className="mb-3 text-[11px] text-amber-200">
              Fewer than 3 active days stored in this range — showing factual daily
              rows without extrapolating trends.
            </p>
          )}
          {dailyReports.length === 0 ? (
            <EmptyStatePanel
              title="No daily reports in this date range"
              description="Open Daily Review or wait for your scheduled evening review."
            />
          ) : (
            <div className="space-y-2.5">
              {dailyReports.map((rep) => (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => {
                    void loadDailyReport(rep.reportDate);
                    setActiveSection('review');
                  }}
                  className="w-full rounded-xl border border-white/5 bg-surface-950/65 p-3 text-left transition hover:border-orange-500/35"
                >
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-white">
                        {rep.reportDate}
                      </span>
                      <span className="rounded-full border border-white/10 bg-surface-900 px-2 py-0.5 text-[10px] capitalize text-slate-400">
                        {rep.metrics.trackingCompleteness}
                      </span>
                    </div>
                    <span className="font-mono text-orange-200">
                      {formatMinutes(rep.activeMinutes)} active ·{' '}
                      {formatMinutes(rep.learningMinutes)} learning
                    </span>
                  </div>
                  <ProgressBar
                    value={rep.activeMinutes}
                    max={maxDayActive}
                    ariaLabel={`${rep.reportDate} active minutes`}
                  />
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Recommendations History */}
        <Card className="lg:col-span-6">
          <CardHeader
            title="Recommendations History"
            subtitle="Accepted, completed, and dismissed actions across daily reviews"
            rightSlot={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
          />
          {allRecommendations.length === 0 ? (
            <EmptyStatePanel
              title="No recommendations history yet"
              description="Recommendations appear automatically whenever a daily report is generated."
            />
          ) : (
            <div className="space-y-2.5">
              {allRecommendations.slice(0, 10).map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-white/5 bg-surface-950/65 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{rec.title}</span>
                    <span className="rounded-full border border-white/10 bg-surface-900 px-2 py-0.5 font-mono text-[10px] capitalize text-slate-300">
                      {rec.reportDate} · {rec.status}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-400">{rec.action}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

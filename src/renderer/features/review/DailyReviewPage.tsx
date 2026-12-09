import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Globe,
  RefreshCw,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import {
  ACTIVITY_CATEGORIES,
  formatMinutes,
} from '@shared/categories';
import type { RecommendationStatus } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { CategoryBadge } from '@renderer/components/Badge';
import { Card, CardHeader } from '@renderer/components/Card';
import { ProgressBar } from '@renderer/components/ProgressBar';
import { EmptyStatePanel } from '@renderer/components/StatusViews';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import { getGreetingForHour } from '@renderer/lib/activity-metrics';

function formatLocalTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDelta(delta: number | null): string | null {
  if (delta === null) return null;
  if (delta === 0) return 'Same as previous day';
  return delta > 0
    ? `+${formatMinutes(delta)} vs previous day`
    : `-${formatMinutes(Math.abs(delta))} vs previous day`;
}

export const DailyReviewPage: React.FC = () => {
  const {
    dailyReports,
    currentDailyReport,
    isGeneratingReport,
    reportError,
    aiSettings,
    petMood,
    generateDailyReport,
    loadDailyReport,
    updateRecommendationStatus,
    setActiveSection,
  } = useCompanionState();

  const [selectedDate, setSelectedDate] = useState<string>(
    () => currentDailyReport?.reportDate ?? formatLocalTodayKey()
  );

  const report = useMemo(() => {
    if (currentDailyReport && currentDailyReport.reportDate === selectedDate) {
      return currentDailyReport;
    }
    return (
      dailyReports.find((r) => r.reportDate === selectedDate) ??
      currentDailyReport ??
      dailyReports[0] ??
      null
    );
  }, [currentDailyReport, dailyReports, selectedDate]);

  const greeting = getGreetingForHour(new Date().getHours());

  const handleDateChange = (dateStr: string) => {
    setSelectedDate(dateStr);
    void loadDailyReport(dateStr);
  };

  const handleRecAction = (recId: string, status: RecommendationStatus) => {
    void updateRecommendationStatus(recId, status);
  };

  const completeness = report?.metrics.trackingCompleteness ?? 'none';

  return (
    <div className="space-y-5">
      {/* Greeting, Report Date Picker & Actions */}
      <Card className="border-orange-500/20 bg-gradient-to-br from-surface-900 via-surface-900 to-orange-950/15">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-orange-500/25 bg-surface-950">
              <OrangeCatSvg mood={petMood} size={50} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-orange-300">
                  <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Daily Review
                </span>
                {report?.isMissedRecovery && (
                  <span className="rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-200">
                    Recovered Missed Schedule
                  </span>
                )}
                {report && (
                  <span className="rounded-full border border-white/10 bg-surface-950 px-2.5 py-0.5 font-mono text-[10px] text-slate-300">
                    {report.timezone} · {completeness}
                  </span>
                )}
              </div>
              <h2 className="mt-1 text-xl font-bold text-white">
                {greeting}! Here is your {selectedDate} summary
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {report
                  ? `Generated at ${new Date(report.generatedAt).toLocaleString()} (${report.generationStatus.replace('_', ' ')})`
                  : 'Generate a deterministic daily summary from your persisted local sessions.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="daily-review-date" className="sr-only">
              Select review date
            </label>
            <input
              id="daily-review-date"
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="rounded-xl border border-white/10 bg-surface-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-orange-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={isGeneratingReport}
              onClick={() =>
                void generateDailyReport(selectedDate, { forceRegenerate: true })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:brightness-110 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isGeneratingReport ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {report ? 'Regenerate Review' : 'Generate Review'}
            </button>
          </div>
        </div>
      </Card>

      {reportError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{reportError}</span>
        </div>
      )}

      {!report ? (
        <EmptyStatePanel
          title={`No daily review stored for ${selectedDate}`}
          description="Click Generate Review above to aggregate local activity and goal progress for this date."
        />
      ) : completeness === 'none' || completeness === 'disabled' ? (
        <EmptyStatePanel
          title={
            completeness === 'disabled'
              ? `Tracking was disabled on ${report.reportDate}`
              : `Insufficient activity recorded on ${report.reportDate}`
          }
          description="COMPANION only summarizes dates where activity sessions were actually measured locally."
        />
      ) : (
        <>
          {/* Short Daily Summary + AI Status */}
          <Card>
            <CardHeader
              title="Daily Summary"
              subtitle="Grounded strictly in locally measured sessions and goal mappings"
              rightSlot={
                report.generationStatus === 'ai_enriched' ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    AI Enriched ({report.aiModel})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-surface-950 px-2.5 py-0.5 text-[11px] text-slate-300">
                    Deterministic Analytics
                  </span>
                )
              }
            />
            <p className="text-sm leading-relaxed text-slate-100">
              {report.aiSummary ??
                `You recorded ${formatMinutes(report.activeMinutes)} of active time and ${formatMinutes(report.idleMinutes)} of idle time on ${report.reportDate} (${formatMinutes(report.learningMinutes)} learning, ${formatMinutes(report.productiveMinutes)} productive).`}
            </p>
            {report.aiError && (
              <p className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                AI insight fallback active ({report.aiError}). Deterministic metrics
                below remain completely accurate.
              </p>
            )}
            {(!aiSettings?.enabled || !aiSettings?.consentGiven) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-surface-950/60 px-3.5 py-2 text-xs text-slate-400">
                <span>
                  External AI insights are currently opt-in off. Enable &amp; consent
                  in Settings if you want AI-assisted narrative summaries.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSection('settings')}
                  className="font-medium text-orange-300 hover:text-orange-200"
                >
                  AI &amp; Privacy Settings
                </button>
              </div>
            )}
          </Card>

          {/* Active Time Overview & Category Distribution */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader
                title="Active Time Overview"
                subtitle={
                  formatDelta(
                    report.metrics.comparisonWithPreviousDay.activeMinutesDelta
                  ) ?? 'First recorded comparison day'
                }
                rightSlot={<Clock className="h-4 w-4 text-orange-400" />}
              />
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                  <div className="text-slate-400">Active</div>
                  <div className="mt-1 font-mono text-lg font-bold text-white">
                    {formatMinutes(report.activeMinutes)}
                  </div>
                </div>
                <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                  <div className="text-slate-400">Browser</div>
                  <div className="mt-1 font-mono text-lg font-bold text-amber-200">
                    {formatMinutes(report.metrics.browserActiveMinutes)}
                  </div>
                </div>
                <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                  <div className="text-slate-400">Idle</div>
                  <div className="mt-1 font-mono text-lg font-bold text-sky-200">
                    {formatMinutes(report.idleMinutes)}
                  </div>
                </div>
                <div className="rounded-xl border border-white/5 bg-surface-950/65 p-3">
                  <div className="text-slate-400">Locked</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-300">
                    {formatMinutes(report.lockedMinutes)}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex justify-between border-t border-white/5 pt-2.5 text-[11px] text-slate-400">
                <span>
                  App switches: <strong className="font-mono text-slate-200">{report.metrics.habits.applicationSwitches}</strong>
                </span>
                <span>
                  Longest session: <strong className="font-mono text-slate-200">{formatMinutes(report.metrics.habits.longestActiveSessionMinutes)}</strong>
                </span>
              </div>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader
                title="Category Distribution"
                subtitle="Unknown time remains explicit and separate from productive metrics"
              />
              <div className="space-y-2.5">
                {ACTIVITY_CATEGORIES.map((cat) => {
                  const mins = report.metrics.categoriesMinutes[cat.id];
                  const pct =
                    report.activeMinutes > 0
                      ? Math.round((mins / report.activeMinutes) * 100)
                      : 0;
                  return (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <CategoryBadge category={cat.id} />
                        <span className="font-mono text-slate-200">
                          {formatMinutes(mins)} ({pct}%)
                        </span>
                      </div>
                      <ProgressBar
                        value={mins}
                        max={Math.max(1, report.activeMinutes)}
                        ariaLabel={`${cat.label} duration`}
                      />
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Goal Progress */}
          <Card>
            <CardHeader
              title="Goal Progress"
              subtitle="Calculated strictly from explicitly mapped non-unknown applications and domains"
              rightSlot={<Target className="h-4 w-4 text-orange-400" />}
            />
            {report.goalCompletionSummary.length === 0 ? (
              <p className="text-xs text-slate-400">
                No goals were configured for this report date.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {report.goalCompletionSummary.map((goal) => (
                  <div
                    key={goal.goalId}
                    className="rounded-xl border border-white/10 bg-surface-950/65 p-3.5"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">
                        {goal.title}
                      </span>
                      <span className="font-mono text-xs text-orange-200">
                        {goal.completionPercent}% ({formatMinutes(goal.actualMinutes)} /{' '}
                        {formatMinutes(goal.targetMinutes)})
                      </span>
                    </div>
                    <ProgressBar
                      value={goal.actualMinutes}
                      max={Math.max(1, goal.targetMinutes)}
                      barClassName={
                        goal.completionPercent >= 100
                          ? 'bg-emerald-400'
                          : 'bg-gradient-to-r from-orange-500 to-amber-400'
                      }
                      ariaLabel={`${goal.title} goal progress`}
                    />
                    <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
                      <span>{goal.contributingSessions} contributing sessions</span>
                      <span>
                        {goal.deltaFromPreviousDayMinutes !== null
                          ? formatDelta(goal.deltaFromPreviousDayMinutes)
                          : `${formatMinutes(goal.remainingMinutes)} remaining`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Top Applications & Top Websites */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Top Applications"
                rightSlot={<AppWindow className="h-4 w-4 text-orange-400" />}
              />
              {report.metrics.topApplications.length === 0 ? (
                <p className="text-xs text-slate-400">No applications recorded.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {report.metrics.topApplications.slice(0, 5).map((app) => (
                    <div
                      key={app.applicationId}
                      className="flex items-center justify-between rounded-xl border border-white/5 bg-surface-950/60 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-100">
                          {app.displayName}
                        </span>
                        <CategoryBadge category={app.category} />
                      </div>
                      <span className="font-mono text-orange-200">
                        {formatMinutes(app.activeMinutes)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <CardHeader
                title="Top Websites"
                rightSlot={<Globe className="h-4 w-4 text-amber-400" />}
              />
              {report.metrics.topDomains.length === 0 ? (
                <p className="text-xs text-slate-400">No browser domains recorded.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {report.metrics.topDomains.slice(0, 5).map((site) => (
                    <div
                      key={site.domain}
                      className="flex items-center justify-between rounded-xl border border-white/5 bg-surface-950/60 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium text-slate-100">
                          {site.domain}
                        </span>
                        <CategoryBadge category={site.category} />
                      </div>
                      <span className="font-mono text-amber-200">
                        {formatMinutes(site.activeMinutes)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Highlights & Improvement Opportunities */}
          {report.aiInsights && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader
                  title="Evidence-Backed Highlights"
                  subtitle="Every observation cites measured metrics"
                />
                <div className="space-y-2.5">
                  {report.aiInsights.highlights.map((h, i) => (
                    <div
                      key={`${h.title}-${i}`}
                      className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-emerald-200">
                          {h.title}
                        </span>
                        <span className="rounded-md bg-surface-950 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                          {h.evidenceMetric}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{h.description}</p>
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="Improvement Opportunities"
                  subtitle="Non-judgmental observations & small adjustments"
                />
                <div className="space-y-2.5">
                  {report.aiInsights.improvements.map((imp, i) => (
                    <div
                      key={`${imp.title}-${i}`}
                      className="rounded-xl border border-white/10 bg-surface-950/65 p-3"
                    >
                      <div className="text-xs font-semibold text-orange-200">
                        {imp.title}
                      </div>
                      <p className="mt-1 text-xs text-slate-300">{imp.description}</p>
                      <p className="mt-1.5 text-[11px] font-medium text-amber-200">
                        Adjustment: {imp.suggestion}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          {/* Top 3 Actionable Tomorrow Suggestions */}
          <Card>
            <CardHeader
              title="Tomorrow's Suggestions"
              subtitle="Up to 3 prioritized, small actions — mark feedback to shape future recommendations"
            />
            {report.recommendations.length === 0 ? (
              <p className="text-xs text-slate-400">
                No extra recommendations needed for this day.
              </p>
            ) : (
              <div className="space-y-3">
                {report.recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-surface-950/70 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          {rec.title}
                        </span>
                        <span className="rounded-full border border-white/10 bg-surface-900 px-2 py-0.5 text-[10px] capitalize text-slate-300">
                          {rec.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">{rec.description}</p>
                      <p className="mt-1 text-xs text-orange-200">{rec.action}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRecAction(rec.id, 'accepted')}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                          rec.status === 'accepted'
                            ? 'border-orange-500/40 bg-orange-500/20 text-orange-200'
                            : 'border-white/10 bg-surface-900 text-slate-300 hover:text-white'
                        }`}
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRecAction(rec.id, 'completed')}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                          rec.status === 'completed'
                            ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/10 bg-surface-900 text-slate-300 hover:text-white'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Done
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRecAction(rec.id, 'dismissed')}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                          rec.status === 'dismissed'
                            ? 'border-rose-500/40 bg-rose-500/20 text-rose-200'
                            : 'border-white/10 bg-surface-900 text-slate-300 hover:text-white'
                        }`}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};

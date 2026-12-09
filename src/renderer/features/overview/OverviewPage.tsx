import React from 'react';
import {
  AppWindow,
  Clock,
  Coffee,
  Globe,
  Layers,
  Lock,
} from 'lucide-react';
import {
  ACTIVITY_CATEGORIES,
  formatDurationSeconds,
} from '@shared/categories';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge } from '@renderer/components/Badge';
import { ProgressBar } from '@renderer/components/ProgressBar';
import {
  EmptyStatePanel,
  MonitoringStatusPill,
} from '@renderer/components/StatusViews';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import { getGreetingForHour } from '@renderer/lib/activity-metrics';
import { PET_MOOD_DESCRIPTIONS } from '@renderer/styles/tokens';

function formatClockTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '--:--';
  }
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const OverviewPage: React.FC = () => {
  const {
    activityData,
    isLoadingActivity,
    petMood,
    setActiveSection,
    setClassification,
  } = useCompanionState();

  const now = new Date();
  const greeting = getGreetingForHour(now.getHours());
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const {
    todaySummary,
    categoryTotalsSeconds,
    applications,
    websites,
    recentSessions,
    currentApplication,
    activeBrowserDomain,
    browserConnectionStatus,
  } = activityData;
  const totalActive = todaySummary.activeSeconds;

  const statCards = [
    {
      label: 'Active Computer Time',
      value: isLoadingActivity
        ? '—'
        : formatDurationSeconds(todaySummary.activeSeconds),
      subtext: currentApplication
        ? `Now: ${currentApplication.displayName}`
        : 'Measured foreground time today',
      icon: Clock,
      accent: 'text-orange-300',
    },
    {
      label: 'Browser Active Time',
      value: isLoadingActivity
        ? '—'
        : formatDurationSeconds(todaySummary.browserActiveSeconds),
      subtext: activeBrowserDomain
        ? `Domain: ${activeBrowserDomain.domain}`
        : `Extension: ${browserConnectionStatus}`,
      icon: Globe,
      accent: 'text-amber-300',
    },
    {
      label: 'Learning + Productive',
      value: isLoadingActivity
        ? '—'
        : formatDurationSeconds(
            categoryTotalsSeconds.learning + categoryTotalsSeconds.productive,
          ),
      subtext: `${formatDurationSeconds(categoryTotalsSeconds.learning)} learning · ${formatDurationSeconds(categoryTotalsSeconds.productive)} productive`,
      icon: Layers,
      accent: 'text-emerald-300',
    },
    {
      label: 'Idle / Locked Time',
      value: isLoadingActivity
        ? '—'
        : formatDurationSeconds(
            todaySummary.idleSeconds + todaySummary.lockedSeconds,
          ),
      subtext: `${formatDurationSeconds(todaySummary.idleSeconds)} idle · ${formatDurationSeconds(todaySummary.lockedSeconds)} locked`,
      icon: todaySummary.lockedSeconds > 0 ? Lock : Coffee,
      accent: 'text-sky-300',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Welcome & Live Companion Card */}
      <Card className="border-orange-500/20 bg-gradient-to-br from-surface-900 via-surface-900 to-orange-950/15">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium uppercase tracking-wider text-orange-300">
                {formattedDate}
              </span>
              <MonitoringStatusPill status={activityData.monitoringStatus} />
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
              {greeting}!
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              {PET_MOOD_DESCRIPTIONS[petMood]}
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-surface-950/75 px-4 py-3">
            <OrangeCatSvg mood={petMood} size={56} />
            <div className="text-xs">
              <div className="font-semibold text-orange-200">
                Milo ({petMood})
              </div>
              <div className="text-slate-400">
                {currentApplication
                  ? activeBrowserDomain
                    ? `Active: ${currentApplication.displayName} (${activeBrowserDomain.domain})`
                    : `Active: ${currentApplication.displayName}`
                  : 'Local-first activity monitor'}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Daily Activity Summary Metrics */}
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
              <div className="mt-1 truncate text-[11px] text-slate-400">
                {stat.subtext}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Category Breakdown & Most-Used Websites */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader
            title="Category Breakdown"
            subtitle="Attributed across apps and Chrome domains without double counting"
          />
          {totalActive === 0 ? (
            <EmptyStatePanel
              title="No categorized activity yet"
              description="Once active sessions are recorded, time by category will appear here."
            />
          ) : (
            <div className="space-y-3">
              {ACTIVITY_CATEGORIES.map((cat) => {
                const seconds = categoryTotalsSeconds[cat.id];
                const pct = Math.round((seconds / Math.max(1, totalActive)) * 100);
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <CategoryBadge category={cat.id} />
                      <span className="font-mono text-slate-200">
                        {formatDurationSeconds(seconds)} ({pct}%)
                      </span>
                    </div>
                    <ProgressBar
                      value={seconds}
                      max={Math.max(1, totalActive)}
                      ariaLabel={`${cat.label} share`}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader
            title="Most-Used Websites"
            subtitle="Normalized browser hostnames inside Chrome active intervals"
            rightSlot={
              <button
                type="button"
                onClick={() => setActiveSection('websites')}
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-xs font-medium text-orange-300 transition hover:border-orange-500/35"
              >
                All Websites
              </button>
            }
          />
          {websites.length === 0 ? (
            <EmptyStatePanel
              title="No website domains recorded yet"
              description="Connect the Chrome extension and browse while Chrome is focused to see website breakdowns."
            />
          ) : (
            <div className="space-y-3">
              {websites.slice(0, 5).map((site) => (
                <div
                  key={site.domain}
                  className="rounded-xl border border-white/5 bg-surface-950/60 p-3"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Globe
                        className="h-4 w-4 shrink-0 text-orange-400"
                        aria-hidden="true"
                      />
                      <span className="truncate font-mono text-sm font-medium text-slate-100">
                        {site.domain}
                      </span>
                      <CategoryBadge category={site.category} />
                    </div>
                    <span className="shrink-0 font-mono text-xs text-slate-200">
                      {formatDurationSeconds(site.totalSeconds)}
                    </span>
                  </div>
                  <ProgressBar
                    value={site.totalSeconds}
                    max={Math.max(1, todaySummary.browserActiveSeconds || totalActive)}
                    ariaLabel={`${site.domain} active share`}
                  />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Most-Used Applications & Recent Activity */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader
            title="Most-Used Applications"
            subtitle="Actual foreground durations recorded in SQLite today"
            rightSlot={
              <button
                type="button"
                onClick={() => setActiveSection('applications')}
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-xs font-medium text-orange-300 transition hover:border-orange-500/35"
              >
                View All
              </button>
            }
          />

          {applications.length === 0 ? (
            <EmptyStatePanel
              title="No application activity recorded yet"
              description="Once Windows foreground tracking captures your active apps, your most-used applications will appear here."
            />
          ) : (
            <div className="space-y-3">
              {applications.slice(0, 5).map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl border border-white/5 bg-surface-950/60 p-3"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <AppWindow className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                      <span className="truncate text-sm font-medium text-slate-100">
                        {app.displayName}
                      </span>
                      <span className="truncate font-mono text-[11px] text-slate-500">
                        {app.executableName}
                      </span>
                      <CategoryBadge category={app.category} />
                    </div>
                    <span className="shrink-0 font-mono text-xs text-slate-200">
                      {formatDurationSeconds(app.totalActiveSeconds)}
                    </span>
                  </div>
                  <ProgressBar
                    value={app.totalActiveSeconds}
                    max={Math.max(1, totalActive)}
                    ariaLabel={`${app.displayName} active share`}
                  />
                  {app.category === 'unknown' && app.id !== 'unknown' && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>Known app awaiting category assignment:</span>
                      <div className="flex items-center gap-1">
                        {(['productive', 'learning', 'entertainment'] as const).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              void setClassification({
                                targetType: 'application',
                                targetIdentifier: app.id,
                                category: cat,
                              })
                            }
                            className="rounded-md border border-white/10 bg-surface-900 px-1.5 py-0.5 capitalize text-slate-200 transition hover:border-orange-500/40 hover:text-orange-200"
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader
            title="Recent Activity"
            subtitle="Latest timestamped sessions from local storage"
            rightSlot={
              <button
                type="button"
                onClick={() => setActiveSection('activity')}
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-xs font-medium text-orange-300 transition hover:border-orange-500/35"
              >
                Full Timeline
              </button>
            }
          />

          {recentSessions.length === 0 ? (
            <EmptyStatePanel
              title="No sessions recorded yet"
              description="Start using your apps with monitoring enabled to inspect real session intervals."
            />
          ) : (
            <div className="space-y-2.5">
              {recentSessions.slice(0, 6).map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface-950/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-slate-100">
                        {session.applicationName}
                      </span>
                      <span className="rounded-full border border-white/10 bg-surface-900 px-2 py-0.5 text-[10px] capitalize text-slate-300">
                        {session.sessionType}
                      </span>
                      {session.endedAt === null && (
                        <span className="text-[10px] font-semibold text-emerald-400">
                          Live
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {formatClockTime(session.startedAt)} –{' '}
                      {session.endedAt ? formatClockTime(session.endedAt) : 'Now'}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold text-orange-200">
                    {formatDurationSeconds(session.durationSeconds)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

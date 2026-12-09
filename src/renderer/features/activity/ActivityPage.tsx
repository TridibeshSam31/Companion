import React, { useMemo, useState } from 'react';
import { Clock, Coffee, Lock, Monitor, Radio } from 'lucide-react';
import { formatDurationSeconds } from '@shared/categories';
import type { SessionType } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { ProgressBar } from '@renderer/components/ProgressBar';
import {
  EmptyStatePanel,
  MonitoringStatusPill,
} from '@renderer/components/StatusViews';

function formatClock(iso: string | null): string {
  if (!iso) {
    return 'Ongoing';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const SESSION_BADGE_STYLES: Record<SessionType, string> = {
  active: 'border-orange-500/35 bg-orange-500/15 text-orange-200',
  idle: 'border-sky-500/35 bg-sky-500/15 text-sky-200',
  locked: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
  unknown: 'border-white/15 bg-surface-800 text-slate-300',
};

export const ActivityPage: React.FC = () => {
  const { activityData, isLoadingActivity } = useCompanionState();
  const [filter, setFilter] = useState<'all' | SessionType>('all');

  const {
    currentApplication,
    monitoringStatus,
    todaySummary,
    applications,
    recentSessions,
  } = activityData;

  const filteredSessions = useMemo(() => {
    if (filter === 'all') {
      return recentSessions;
    }
    return recentSessions.filter((session) => session.sessionType === filter);
  }, [recentSessions, filter]);

  const totalActive = Math.max(1, todaySummary.activeSeconds);

  return (
    <div className="space-y-5">
      {/* Live Current Application + Daily Time Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="border-orange-500/20 lg:col-span-5">
          <CardHeader
            title="Current Application"
            subtitle="Live foreground process detected by monitor"
            rightSlot={<MonitoringStatusPill status={monitoringStatus} />}
          />
          {currentApplication && monitoringStatus === 'active' ? (
            <div className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-surface-950/75 p-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-orange-500/30 bg-orange-500/15 text-orange-300">
                <Monitor className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-base font-semibold text-white">
                    {currentApplication.displayName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                    <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                    Live
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-slate-400">
                  {currentApplication.executableName}
                  {currentApplication.processId !== null
                    ? ` · PID ${currentApplication.processId}`
                    : ''}{' '}
                  · Started {formatClock(currentApplication.startedAt)}
                </p>
              </div>
            </div>
          ) : (
            <EmptyStatePanel
              title="No active foreground app right now"
              description={
                monitoringStatus === 'paused'
                  ? 'Tracking is paused. Resume monitoring to detect your active window.'
                  : 'Waiting for a foreground Windows application event.'
              }
            />
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Today&apos;s Active Time</span>
              <Clock className="h-4 w-4 text-orange-400" aria-hidden="true" />
            </div>
            <div className="mt-3 font-mono text-2xl font-bold text-white">
              {isLoadingActivity
                ? '—'
                : formatDurationSeconds(todaySummary.activeSeconds)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Excludes idle, locked, and paused time
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Today&apos;s Idle Time</span>
              <Coffee className="h-4 w-4 text-sky-400" aria-hidden="true" />
            </div>
            <div className="mt-3 font-mono text-2xl font-bold text-white">
              {isLoadingActivity
                ? '—'
                : formatDurationSeconds(todaySummary.idleSeconds)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Tracked separately after inactivity threshold
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Locked Time</span>
              <Lock className="h-4 w-4 text-slate-300" aria-hidden="true" />
            </div>
            <div className="mt-3 font-mono text-2xl font-bold text-white">
              {isLoadingActivity
                ? '—'
                : formatDurationSeconds(todaySummary.lockedSeconds)}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Workstation locked intervals
            </div>
          </Card>
        </div>
      </div>

      {/* Application Usage Breakdown */}
      <Card>
        <CardHeader
          title="Application Usage Breakdown"
          subtitle="Measured active time per detected application today"
        />
        {applications.length === 0 ? (
          <EmptyStatePanel
            title="No application usage recorded yet"
            description="Switch between apps on Windows while monitoring is active to see real application totals."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {applications.map((app) => {
              const pct = Math.round((app.totalActiveSeconds / totalActive) * 100);
              return (
                <div
                  key={app.id}
                  className="rounded-xl border border-white/5 bg-surface-950/60 p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-semibold text-white">
                        {app.displayName}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-400">
                        {app.executableName}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-slate-200">
                      {formatDurationSeconds(app.totalActiveSeconds)} ({pct}%)
                    </span>
                  </div>
                  <ProgressBar
                    value={app.totalActiveSeconds}
                    max={totalActive}
                    ariaLabel={`${app.displayName} duration`}
                  />
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Recent Activity Timeline / Session List */}
      <Card>
        <CardHeader
          title="Recent Activity Timeline"
          subtitle="Chronological intervals persisted in local SQLite"
          rightSlot={
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter sessions">
              {(['all', 'active', 'idle', 'locked'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setFilter(option)}
                  className={`rounded-lg px-2.5 py-1 text-xs capitalize transition ${
                    filter === option
                      ? 'bg-orange-500/20 font-semibold text-orange-200 ring-1 ring-orange-500/40'
                      : 'bg-surface-900 text-slate-400 hover:bg-surface-800 hover:text-slate-200'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          }
        />

        {filteredSessions.length === 0 ? (
          <EmptyStatePanel
            title="No matching activity sessions"
            description="No sessions match the selected filter yet."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Start</th>
                  <th className="py-2.5 pr-4 font-medium">End</th>
                  <th className="py-2.5 pr-4 font-medium">Application / State</th>
                  <th className="py-2.5 pr-4 font-medium">Type</th>
                  <th className="py-2.5 pr-4 font-medium">Duration</th>
                  <th className="py-2.5 font-medium">End Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredSessions.map((session) => (
                  <tr key={session.id} className="hover:bg-surface-800/40">
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-300">
                      {formatClock(session.startedAt)}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-300">
                      {formatClock(session.endedAt)}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-slate-100">
                      {session.applicationName}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${SESSION_BADGE_STYLES[session.sessionType]}`}
                      >
                        {session.sessionType}
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-orange-200">
                      {formatDurationSeconds(session.durationSeconds)}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-400">
                      {session.endReason ?? 'ongoing'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

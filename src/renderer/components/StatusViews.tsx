import React from 'react';
import {
  AlertTriangle,
  Database,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { ActivityDashboardData, MonitoringStatus } from '@shared/types';
import { MONITORING_STATUS_META } from '@renderer/styles/tokens';

export interface MonitoringStatusPillProps {
  status: MonitoringStatus;
}

export const MonitoringStatusPill: React.FC<MonitoringStatusPillProps> = ({
  status,
}) => {
  const meta = MONITORING_STATUS_META[status];
  return (
    <span
      role="status"
      title={meta.description}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span>Monitoring: {meta.label}</span>
    </span>
  );
};

export interface ActivityStateBannerProps {
  data: ActivityDashboardData;
  isLoading: boolean;
  onResume: () => void;
  onRetry: () => void;
}

export const ActivityStateBanner: React.FC<ActivityStateBannerProps> = ({
  data,
  isLoading,
  onResume,
  onRetry,
}) => {
  if (isLoading) {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-xs text-sky-100"
      >
        <Loader2 className="h-4 w-4 animate-spin text-sky-400" aria-hidden="true" />
        <span>Loading local SQLite activity state...</span>
      </div>
    );
  }

  if (data.databaseError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100"
      >
        <div className="flex items-center gap-2.5">
          <Database className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>
            <strong>Local database error:</strong> {data.databaseError}
          </span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 font-medium text-rose-100 hover:bg-rose-500/30"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  }

  if (data.monitoringStatus === 'error') {
    const isPerm =
      data.monitoringError?.toLowerCase().includes('permission') ||
      data.monitoringError?.toLowerCase().includes('access');
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-100"
      >
        <div className="flex items-center gap-2.5">
          {isPerm ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          )}
          <span>
            {data.monitoringError ??
              'Windows activity monitoring encountered an error.'}
          </span>
        </div>
        <button
          type="button"
          onClick={onResume}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 font-medium text-rose-100 hover:bg-rose-500/30"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Restart Monitor
        </button>
      </div>
    );
  }

  if (data.monitoringStatus === 'unavailable') {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-500/30 bg-surface-900 px-4 py-3 text-xs text-slate-300"
      >
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            {data.monitoringError ??
              'Windows foreground monitoring is unavailable in this environment. No fabricated activity is shown.'}
          </span>
        </div>
      </div>
    );
  }

  if (data.monitoringStatus === 'paused') {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
      >
        <div className="flex items-center gap-2.5">
          <PauseCircle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            Tracking is currently <strong>paused</strong>. Active time is not being
            recorded until you resume.
          </span>
        </div>
        <button
          type="button"
          onClick={onResume}
          className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 font-semibold text-slate-950 transition hover:bg-orange-400"
        >
          <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Resume Tracking
        </button>
      </div>
    );
  }

  if (data.monitoringStatus === 'starting' || data.monitoringStatus === 'recovering') {
    return (
      <div
        role="status"
        className="flex items-center gap-3 rounded-xl border border-orange-500/25 bg-orange-500/10 px-4 py-3 text-xs text-orange-100"
      >
        <Loader2 className="h-4 w-4 animate-spin text-orange-400" aria-hidden="true" />
        <span>
          {data.monitoringStatus === 'recovering'
            ? 'Recovering previous activity session safely...'
            : 'Starting Windows activity monitor...'}
        </span>
      </div>
    );
  }

  return null;
};

export interface EmptyStatePanelProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyStatePanel: React.FC<EmptyStatePanelProps> = ({
  title,
  description,
  action,
}) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-surface-950/60 px-6 py-8 text-center">
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};

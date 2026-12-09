import React from 'react';
import { AppWindow, Clock, Layers } from 'lucide-react';
import { formatDurationSeconds } from '@shared/categories';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { EmptyStatePanel } from '@renderer/components/StatusViews';

function formatLastUsed(iso: string | null): string {
  if (!iso) {
    return '—';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const ApplicationsPage: React.FC = () => {
  const { activityData } = useCompanionState();
  const { applications } = activityData;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Detected Applications"
          subtitle="Applications observed locally by the Windows foreground monitor. COMPANION does not auto-label apps as productive."
        />

        {applications.length === 0 ? (
          <EmptyStatePanel
            title="No applications detected yet"
            description="When foreground monitoring is active, each application executable you focus will appear here with measured duration and session count."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {applications.map((app) => (
              <div
                key={app.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-surface-950/75 p-4"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-surface-900 text-orange-300">
                    <AppWindow className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-white">
                      {app.displayName}
                    </h3>
                    <p className="mt-0.5 truncate font-mono text-xs text-slate-400">
                      {app.executableName}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-white/5 pt-3 text-xs">
                  <div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Active
                    </div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-100">
                      {formatDurationSeconds(app.totalActiveSeconds)}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      Sessions
                    </div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-100">
                      {app.sessionsCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Last used</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-100">
                      {formatLastUsed(app.lastUsedAt)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

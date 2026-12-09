import React, { useState } from 'react';
import {
  AppWindow,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Layers,
  RotateCcw,
} from 'lucide-react';
import {
  ACTIVITY_CATEGORIES,
  formatDurationSeconds,
} from '@shared/categories';
import type { ActivityCategory } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge } from '@renderer/components/Badge';
import { EmptyStatePanel } from '@renderer/components/StatusViews';

function isBrowserApp(executableName: string, appId: string): boolean {
  const lowerExec = executableName.toLowerCase();
  const lowerId = appId.toLowerCase();
  return (
    lowerId === 'chrome' ||
    lowerId === 'msedge' ||
    lowerId === 'brave' ||
    lowerId === 'firefox' ||
    lowerExec === 'chrome.exe' ||
    lowerExec === 'msedge.exe' ||
    lowerExec === 'brave.exe' ||
    lowerExec === 'firefox.exe'
  );
}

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
  const {
    activityData,
    setClassification,
    resetClassification,
    setActiveSection,
  } = useCompanionState();
  const { applications, websites } = activityData;
  const [expandedBrowserId, setExpandedBrowserId] = useState<string | null>(
    null,
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Detected Applications"
          subtitle="Applications observed locally by the Windows foreground monitor. Classify them explicitly or inspect browser domains."
        />

        {applications.length === 0 ? (
          <EmptyStatePanel
            title="No applications detected yet"
            description="When foreground monitoring is active, each application executable you focus will appear here with measured duration and session count."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {applications.map((app) => {
              const isExpanded = expandedBrowserId === app.id;
              const isBrowser = isBrowserApp(app.executableName, app.id);
              return (
                <div
                  key={app.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-surface-950/75 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-surface-900 text-orange-300">
                        {isBrowser ? (
                          <Globe className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <AppWindow className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-white">
                            {app.displayName}
                          </h3>
                          {isBrowser && (
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                              Browser
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate font-mono text-xs text-slate-400">
                          {app.executableName}
                        </p>
                      </div>
                    </div>
                    <CategoryBadge category={app.category} />
                  </div>

                  {/* Category Classification & Goal Link */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-surface-900/60 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`app-cat-${app.id}`}
                        className="text-[11px] text-slate-400"
                      >
                        Category:
                      </label>
                      <select
                        id={`app-cat-${app.id}`}
                        aria-label={`Category for ${app.displayName}`}
                        value={app.category}
                        onChange={(e) =>
                          void setClassification({
                            targetType: 'application',
                            targetIdentifier: app.id,
                            category: e.target.value as ActivityCategory,
                          })
                        }
                        className="rounded-lg border border-white/10 bg-surface-950 px-2 py-1 text-xs text-slate-100 focus:border-orange-400 focus:outline-none"
                      >
                        {ACTIVITY_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                      {app.classificationSource === 'user_override' && (
                        <button
                          type="button"
                          onClick={() =>
                            void resetClassification('application', app.id)
                          }
                          title="Reset application classification to Unknown"
                          aria-label={`Reset classification for ${app.displayName}`}
                          className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-white"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-400">
                      {app.associatedGoalTitle ? (
                        <span className="text-orange-200">
                          Goal: {app.associatedGoalTitle}
                        </span>
                      ) : (
                        <span>Source: {app.classificationSource}</span>
                      )}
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

                  {isBrowser && (
                    <div className="border-t border-white/5 pt-2.5">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedBrowserId(isExpanded ? null : app.id)
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-300 hover:text-orange-200"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          Domain Breakdown ({websites.length} domains)
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSection('websites')}
                          className="text-[11px] text-slate-400 hover:text-white"
                        >
                          Open Websites View
                        </button>
                      </div>
                      {isExpanded && (
                        <div className="mt-2.5 space-y-1.5 rounded-xl border border-white/5 bg-surface-900/70 p-2.5 text-xs">
                          {websites.length === 0 ? (
                            <p className="text-slate-400">
                              No website domains captured yet for this browser.
                            </p>
                          ) : (
                            websites.slice(0, 6).map((site) => (
                              <div
                                key={site.domain}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="truncate font-mono text-slate-200">
                                  {site.domain}
                                </span>
                                <span className="shrink-0 font-mono text-orange-200">
                                  {formatDurationSeconds(site.totalSeconds)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};

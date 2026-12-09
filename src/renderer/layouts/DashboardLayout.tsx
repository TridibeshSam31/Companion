import React from 'react';
import {
  Activity,
  AppWindow,
  CalendarCheck,
  Eye,
  EyeOff,
  Globe,
  LayoutDashboard,
  PauseCircle,
  PlayCircle,
  Settings,
  Sparkles,
  Target,
} from 'lucide-react';
import type { NavSection, PetMood } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import {
  ActivityStateBanner,
  MonitoringStatusPill,
} from '@renderer/components/StatusViews';
import { DailyReviewInvitation } from '@renderer/components/DailyReviewInvitation';

interface NavItemConfig {
  id: NavSection;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Daily computer & browser summary with category breakdown',
    icon: LayoutDashboard,
  },
  {
    id: 'activity',
    label: 'Activity',
    description: 'Unified application and website domain timeline',
    icon: Activity,
  },
  {
    id: 'websites',
    label: 'Websites',
    description: 'Detected domains, category rules, and exclusions',
    icon: Globe,
  },
  {
    id: 'goals',
    label: 'Goals',
    description: 'Goals with explicit application and domain mapping',
    icon: Target,
  },
  {
    id: 'applications',
    label: 'Applications',
    description: 'Detected desktop apps and browser domain breakdowns',
    icon: AppWindow,
  },
  {
    id: 'review',
    label: 'Daily Review',
    description: 'Evidence-based daily activity, goals, highlights & tomorrow actions',
    icon: CalendarCheck,
  },
  {
    id: 'insights',
    label: 'Insights',
    description: 'Daily and weekly intelligence trends & recommendation history',
    icon: Sparkles,
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Tracking, browser native host, privacy, and pet preferences',
    icon: Settings,
  },
];

const MOOD_OPTIONS: readonly PetMood[] = [
  'happy',
  'curious',
  'celebrating',
  'sleeping',
  'concerned',
  'resting',
];

export interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const {
    activeSection,
    setActiveSection,
    settings,
    setPetVisible,
    petMood,
    setPetMood,
    activityData,
    isLoadingActivity,
    pauseTracking,
    resumeTracking,
    refreshActivityData,
  } = useCompanionState();

  const currentNav =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0]!;

  const isTrackingActive = activityData.monitoringStatus === 'active';
  const canToggleTracking =
    activityData.monitoringStatus === 'active' ||
    activityData.monitoringStatus === 'paused';

  const browserBadgeClass =
    activityData.browserConnectionStatus === 'connected'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
      : activityData.browserConnectionStatus === 'paused'
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
        : 'border-slate-500/30 bg-surface-900 text-slate-300';

  return (
    <div className="flex min-h-screen bg-surface-950 text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.07),transparent_45%)]"
      />

      {/* Sidebar */}
      <aside className="relative z-10 flex w-64 shrink-0 flex-col justify-between border-r border-white/10 bg-surface-900/95 px-4 py-5">
        <div>
          <div className="mb-6 flex items-center gap-3 px-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-orange-500/25 bg-surface-950">
              <OrangeCatSvg mood={petMood} size={38} />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-wide text-white">
                COMPANION
              </span>
              <p className="text-[11px] text-slate-400">
                Desktop &amp; Browser Intelligence
              </p>
            </div>
          </div>

          <nav aria-label="Main navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeSection;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-orange-400/60 ${
                    isActive
                      ? 'border border-orange-500/30 bg-orange-500/15 text-orange-200'
                      : 'border border-transparent text-slate-400 hover:bg-surface-800/80 hover:text-slate-100'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-orange-400' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Pet Status Widget */}
        <div className="mt-6 space-y-3 rounded-2xl border border-white/10 bg-surface-950/80 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Desktop Pet</span>
            <button
              type="button"
              onClick={() => setPetVisible(!settings.petVisible)}
              aria-label={settings.petVisible ? 'Hide desktop pet' : 'Show desktop pet'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition focus:outline-none focus:ring-2 focus:ring-orange-400/60 ${
                settings.petVisible
                  ? 'border-orange-500/35 bg-orange-500/15 text-orange-300'
                  : 'border-white/10 bg-surface-800 text-slate-400'
              }`}
            >
              {settings.petVisible ? (
                <>
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  Visible
                </>
              ) : (
                <>
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  Hidden
                </>
              )}
            </button>
          </div>

          <div>
            <span className="block text-[10px] uppercase tracking-wider text-slate-500">
              Pet State
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {MOOD_OPTIONS.map((mood) => (
                <button
                  key={mood}
                  type="button"
                  onClick={() => setPetMood(mood)}
                  className={`rounded-lg px-2 py-1 text-[11px] capitalize transition focus:outline-none focus:ring-2 focus:ring-orange-400/60 ${
                    petMood === mood
                      ? 'bg-orange-500/20 font-semibold text-orange-300 ring-1 ring-orange-500/40'
                      : 'bg-surface-900 text-slate-400 hover:bg-surface-800 hover:text-slate-200'
                  }`}
                >
                  {mood}
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-surface-950/80 px-6 py-4 backdrop-blur-md">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">
              {currentNav.label}
            </h1>
            <p className="text-xs text-slate-400">{currentNav.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <MonitoringStatusPill status={activityData.monitoringStatus} />
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium capitalize ${browserBadgeClass}`}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              Chrome: {activityData.browserConnectionStatus}
            </span>
            {canToggleTracking && (
              <button
                type="button"
                onClick={() => {
                  if (isTrackingActive) {
                    void pauseTracking();
                  } else {
                    void resumeTracking();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-orange-500/35 hover:text-orange-200 focus:outline-none focus:ring-2 focus:ring-orange-400/60"
              >
                {isTrackingActive ? (
                  <>
                    <PauseCircle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    Pause Tracking
                  </>
                ) : (
                  <>
                    <PlayCircle className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    Resume Tracking
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        <main
          className={`mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-6 ${
            settings.compactDensity ? 'py-4' : 'py-6'
          }`}
        >
          <ActivityStateBanner
            data={activityData}
            isLoading={isLoadingActivity}
            onResume={() => void resumeTracking()}
            onRetry={() => void refreshActivityData()}
          />
          <DailyReviewInvitation />
          {children}
        </main>
      </div>
    </div>
  );
};

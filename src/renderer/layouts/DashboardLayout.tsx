import React from 'react';
import {
  Activity,
  AppWindow,
  BellRing,
  Eye,
  EyeOff,
  LayoutDashboard,
  Settings,
  Sparkles,
  Target,
} from 'lucide-react';
import type { NavSection, PetMood } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import { DemoBadge } from '@renderer/components/Badge';
import { DemoNoticeBanner } from '@renderer/components/DemoNoticeBanner';
import { DailyReviewInvitation } from '@renderer/components/DailyReviewInvitation';

interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: readonly NavItemConfig[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'applications', label: 'Applications', icon: AppWindow },
  { id: 'insights', label: 'Insights', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOOD_OPTIONS: readonly PetMood[] = ['idle', 'happy', 'curious', 'sleeping'];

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
    invitation,
    triggerDemoInvitation,
  } = useCompanionState();

  const currentNav = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0]!;

  return (
    <div className="flex min-h-screen bg-surface-950 text-slate-100">
      {/* Ambient cozy radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.09),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(56,189,248,0.05),transparent_40%)]"
      />

      {/* Sidebar */}
      <aside className="relative z-10 flex w-64 shrink-0 flex-col justify-between border-r border-white/10 bg-surface-900/95 px-4 py-5">
        <div>
          {/* Brand header */}
          <div className="mb-6 flex items-center gap-3 px-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-orange-500/30 bg-surface-950 shadow-glow">
              <OrangeCatSvg mood={petMood} size={38} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-wide text-white">
                  COMPANION
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Phase 0 · Desktop Preview</p>
            </div>
          </div>

          {/* Primary Navigation */}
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
                      ? 'border border-orange-500/30 bg-gradient-to-r from-orange-500/20 to-amber-500/10 text-orange-200 shadow-sm'
                      : 'border border-transparent text-slate-400 hover:bg-surface-800/80 hover:text-slate-100'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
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
        <div className="mt-6 space-y-3 rounded-2xl border border-white/10 bg-surface-950/75 p-3.5">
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
              Pet Reaction
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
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
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-surface-950/75 px-6 py-4 backdrop-blur-md">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">
              {currentNav.label}
            </h1>
            <p className="text-xs text-slate-400">
              Windows-first Productivity &amp; Accountability Companion
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {invitation.dismissedForSession && (
              <button
                type="button"
                onClick={triggerDemoInvitation}
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/30 bg-orange-500/10 px-3 py-1.5 text-xs font-medium text-orange-300 transition hover:bg-orange-500/20 focus:outline-none focus:ring-2 focus:ring-orange-400/60"
              >
                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                Preview Daily Review Prompt
              </button>
            )}
            <DemoBadge label="PHASE 0 · DEMO" />
          </div>
        </header>

        <main
          className={`mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-6 ${
            settings.compactDensity ? 'py-4' : 'py-6'
          }`}
        >
          <DemoNoticeBanner />
          <DailyReviewInvitation />
          {children}
        </main>
      </div>
    </div>
  );
};

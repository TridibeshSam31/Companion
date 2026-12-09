import React from 'react';
import {
  Bell,
  Database,
  Info,
  Palette,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { MonitoringStatusPill } from '@renderer/components/StatusViews';

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  badgeText?: string;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  label,
  description,
  checked,
  onChange,
  badgeText,
}) => {
  return (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={id}
            className="cursor-pointer text-sm font-medium text-slate-100"
          >
            {label}
          </label>
          {badgeText && (
            <span className="rounded-full border border-orange-500/30 bg-orange-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-orange-200">
              {badgeText}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-slate-400">{description}</p>
      </div>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 cursor-pointer accent-orange-500"
      />
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    setPetVisible,
    triggerDemoInvitation,
    activityData,
    pauseTracking,
    resumeTracking,
    setTrackingEnabled,
    updateMonitorSettings,
  } = useCompanionState();

  const persisted = activityData.settings;
  const isTrackingActive = activityData.monitoringStatus === 'active';

  return (
    <div className="space-y-5">
      {/* Tracking & Pet Visibility */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Activity Monitoring & Controls"
            subtitle="Local Windows foreground and idle tracking settings (persisted in SQLite)"
            rightSlot={<MonitoringStatusPill status={activityData.monitoringStatus} />}
          />
          <div className="space-y-3">
            <ToggleRow
              id="setting-tracking-enabled"
              label="Enable local Windows activity tracking"
              description="Detects foreground executable name, PID, idle time, lock/unlock, and sleep/wake locally."
              checked={persisted.trackingEnabled}
              onChange={(checked) => void setTrackingEnabled(checked)}
              badgeText="PERSISTED"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Quick Pause / Resume
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Paused time is never recorded or counted as active usage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isTrackingActive) {
                    void pauseTracking();
                  } else {
                    void resumeTracking();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/35 bg-orange-500/15 px-3.5 py-2 text-xs font-semibold text-orange-200 transition hover:bg-orange-500/25"
              >
                {isTrackingActive ? (
                  <>
                    <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Pause Tracking
                  </>
                ) : (
                  <>
                    <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Resume Tracking
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <label
                  htmlFor="setting-idle-threshold"
                  className="text-sm font-medium text-slate-100"
                >
                  Idle detection threshold
                </label>
                <p className="mt-0.5 text-xs text-slate-400">
                  Inactivity duration before marking a session as idle.
                </p>
              </div>
              <select
                id="setting-idle-threshold"
                value={persisted.idleThresholdSeconds}
                onChange={(e) =>
                  void updateMonitorSettings({
                    idleThresholdSeconds: Number(e.target.value),
                  })
                }
                className="rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-orange-400 focus:outline-none"
              >
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds (Default)</option>
                <option value={120}>120 seconds</option>
                <option value={300}>300 seconds</option>
              </select>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Desktop Pet & Notifications"
            subtitle="Floating cat visibility and daily review invitation preview"
            rightSlot={<Sliders className="h-4 w-4 text-orange-400" />}
          />
          <div className="space-y-3">
            <ToggleRow
              id="setting-pet-visible"
              label="Show floating desktop pet"
              description="Shows or hides the transparent orange cat window on your Windows desktop (persisted)."
              checked={settings.petVisible}
              onChange={(checked) => setPetVisible(checked)}
              badgeText="PERSISTED"
            />
            <ToggleRow
              id="setting-evening-reminder"
              label={`Evening check-in invitation (${settings.reminderTimeLabel})`}
              description="UI preference preview — automated 10 PM scheduling arrives in Phase 3."
              checked={settings.eveningReminderDemo}
              onChange={(checked) =>
                updateSettings({ eveningReminderDemo: checked })
              }
              badgeText="PHASE 3 PREVIEW"
            />
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div className="flex items-start gap-2.5">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                <div>
                  <div className="text-sm font-medium text-slate-100">
                    Daily review invitation banner
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Show the invitation card again if dismissed for this session.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={triggerDemoInvitation}
                className="shrink-0 rounded-xl border border-orange-500/35 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-200 transition hover:bg-orange-500/25"
              >
                Show Invitation
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* Privacy & Local Data Explanation */}
      <Card className="border-emerald-500/20">
        <CardHeader
          title="Privacy & Local-First Data Guarantees"
          subtitle="Transparent, minimal metadata stored strictly on your Windows machine"
          rightSlot={<ShieldCheck className="h-4 w-4 text-emerald-400" />}
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3.5 text-xs leading-relaxed text-emerald-100">
            <div className="font-semibold text-emerald-200">
              What COMPANION Never Collects
            </div>
            <p className="mt-1">
              COMPANION never records keystrokes, screenshots, clipboard contents,
              passwords, private messages, browser page contents, or full browser URLs.
              Even window titles are omitted in Phase 1.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-surface-950/70 p-3.5 text-xs leading-relaxed text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <Database className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
              Local SQLite Storage
            </div>
            <p className="mt-1">
              Detected executable names, session start/end timestamps, idle intervals,
              and preferences are saved exclusively in your local{' '}
              <code className="font-mono text-orange-200">companion.db</code> SQLite
              file. Zero data is uploaded to any server.
            </p>
          </div>
        </div>
      </Card>

      {/* Appearance & About */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Appearance"
            subtitle="Spacing density and accent preference"
            rightSlot={<Palette className="h-4 w-4 text-orange-400" />}
          />
          <div className="space-y-3">
            <ToggleRow
              id="setting-compact-density"
              label="Compact layout padding"
              description="Tighter vertical spacing for smaller laptop displays."
              checked={settings.compactDensity}
              onChange={(checked) => updateSettings({ compactDensity: checked })}
            />
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <label
                  htmlFor="setting-accent-intensity"
                  className="text-sm font-medium text-slate-100"
                >
                  Warm accent intensity
                </label>
                <p className="mt-0.5 text-xs text-slate-400">
                  Adjust highlight warmth across the interface.
                </p>
              </div>
              <select
                id="setting-accent-intensity"
                value={settings.accentIntensity}
                onChange={(e) =>
                  updateSettings({
                    accentIntensity: e.target.value as 'warm' | 'soft',
                  })
                }
                className="rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-orange-400 focus:outline-none"
              >
                <option value="warm">Warm Orange</option>
                <option value="soft">Soft Amber</option>
              </select>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="About COMPANION"
            subtitle="Phase 1 Local Activity Intelligence & SQLite Persistence"
            rightSlot={<Info className="h-4 w-4 text-orange-400" />}
          />
          <dl className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Version</dt>
              <dd className="font-mono text-white">0.2.0 (Phase 1)</dd>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Architecture</dt>
              <dd>Rust Sidecar + Electron + SQLite + React</dd>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Cloud / External Uploads</dt>
              <dd className="text-emerald-300">None (100% Local-First)</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Security Profile</dt>
              <dd className="font-mono text-slate-200">
                contextIsolation + sandbox + CSP
              </dd>
            </div>
          </dl>
        </Card>
      </div>
    </div>
  );
};

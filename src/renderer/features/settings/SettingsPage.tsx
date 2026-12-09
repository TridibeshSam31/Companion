import React from 'react';
import { Bell, Info, Palette, ShieldCheck, Sliders } from 'lucide-react';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { DemoBadge } from '@renderer/components/Badge';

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
          {badgeText && <DemoBadge label={badgeText} />}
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
  } = useCompanionState();

  return (
    <div className="space-y-5">
      {/* General & Pet Visibility */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="General & Pet Visibility"
            subtitle="Live Phase 0 desktop pet controls + startup preview"
            rightSlot={<Sliders className="h-4 w-4 text-orange-400" />}
          />
          <div className="space-y-3">
            <ToggleRow
              id="setting-pet-visible"
              label="Show floating desktop pet"
              description="Live toggle: shows or hides the transparent orange cat window on your Windows desktop."
              checked={settings.petVisible}
              onChange={(checked) => setPetVisible(checked)}
              badgeText="LIVE CONTROL"
            />
            <ToggleRow
              id="setting-startup-demo"
              label="Launch COMPANION on Windows sign-in"
              description="UI preview only — OS auto-start registration will be added in a future phase."
              checked={settings.launchOnStartupDemo}
              onChange={(checked) =>
                updateSettings({ launchOnStartupDemo: checked })
              }
              badgeText="PHASE 1+ PREVIEW"
            />
          </div>
        </Card>

        {/* Notification Preferences */}
        <Card>
          <CardHeader
            title="Notification Preferences"
            subtitle="Evening review invitation UI preview"
            rightSlot={<Bell className="h-4 w-4 text-orange-400" />}
          />
          <div className="space-y-3">
            <ToggleRow
              id="setting-evening-reminder"
              label={`Evening check-in invitation (${settings.reminderTimeLabel})`}
              description="Preview setting only. Phase 0 does not run a 10 PM background scheduler."
              checked={settings.eveningReminderDemo}
              onChange={(checked) =>
                updateSettings({ eveningReminderDemo: checked })
              }
              badgeText="UI PREVIEW"
            />
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Daily review invitation banner
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Show the Phase 0 invitation card again if you clicked Later.
                </p>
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

      {/* Privacy Controls UI (Explicitly non-tracking in Phase 0) */}
      <Card className="border-emerald-500/20">
        <CardHeader
          title="Privacy Controls (Phase 0 Preview)"
          subtitle="No monitoring, keylogging, screenshots, clipboard reading, or message scraping exist in COMPANION."
          rightSlot={<ShieldCheck className="h-4 w-4 text-emerald-400" />}
        />
        <div className="mb-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
          <strong>Phase 0 Transparency Notice:</strong> These toggles preview planned
          privacy controls for future phases. Real activity tracking is{' '}
          <strong>not active</strong> and cannot be enabled in Phase 0.
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <ToggleRow
            id="privacy-pause-demo"
            label="Pause future tracking"
            description="Preview switch only; no collector is running."
            checked={settings.privacyPauseDemo}
            onChange={(checked) => updateSettings({ privacyPauseDemo: checked })}
            badgeText="INACTIVE PREVIEW"
          />
          <ToggleRow
            id="privacy-ignore-private"
            label="Ignore private windows"
            description="Preview rule for future opt-in tracking."
            checked={settings.privacyIgnorePrivateWindowsDemo}
            onChange={(checked) =>
              updateSettings({ privacyIgnorePrivateWindowsDemo: checked })
            }
            badgeText="INACTIVE PREVIEW"
          />
          <ToggleRow
            id="privacy-local-only"
            label="Keep data local-only"
            description="Local-first commitment; zero cloud sync."
            checked={settings.privacyLocalOnlyDemo}
            onChange={(checked) =>
              updateSettings({ privacyLocalOnlyDemo: checked })
            }
            badgeText="INACTIVE PREVIEW"
          />
        </div>
      </Card>

      {/* Appearance & About */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Appearance"
            subtitle="Adjust spacing density and warm accent mood"
            rightSlot={<Palette className="h-4 w-4 text-orange-400" />}
          />
          <div className="space-y-3">
            <ToggleRow
              id="setting-compact-density"
              label="Compact layout padding"
              description="Slightly tighter vertical spacing for smaller laptop displays."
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
                  Switch between warm amber highlights and softer neutral tone.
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
            subtitle="Phase 0 Windows-first desktop foundation"
            rightSlot={<Info className="h-4 w-4 text-orange-400" />}
          />
          <dl className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Version</dt>
              <dd className="font-mono text-white">0.1.0 (Phase 0)</dd>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Target Platform</dt>
              <dd>Windows 10 / 11 (Electron + React + TypeScript)</dd>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Telemetry / Tracking</dt>
              <dd className="text-emerald-300">Disabled (Demo Data Only)</dd>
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

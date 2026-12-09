import React, { useState } from 'react';
import {
  Bell,
  Chrome,
  Database,
  Download,
  FolderOpen,
  Info,
  KeyRound,
  Palette,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CAT_VOICE_OPTIONS,
  VOICE_AUDITION_SENTENCE,
  type AiProviderKind,
  type CatVoiceId,
} from '@shared/types';
import { formatDurationSeconds } from '@shared/categories';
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
    setBrowserTrackingEnabled,
    clearBrowserHistory,
    upsertDomainRule,
    deleteDomainRule,
    registerNativeHost,
    updateMonitorSettings,
    aiSettings,
    updateAiSettings,
    setAiApiKey,
    clearAiApiKey,
    deleteAiReports,
    updateReviewTime,
    catSoundSettings,
    updateCatSoundSettings,
    testCatVoice,
    auditionCatVoice,
    testNotificationSound,
    triggerCatNotification,
    previewStartupGreeting,
    voiceEngineActive,
    trackingDiagnostics,
    refreshTrackingDiagnostics,
    speechDiagnostics,
    refreshSpeechDiagnostics,
    openOnboarding,
    setCrashReportingOptIn,
    releaseMetadata,
    updateStatus,
    openExtensionFolder,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    exportDiagnostics,
  } = useCompanionState();

  const [extensionIdInput, setExtensionIdInput] = useState('');
  const [hostRegisterStatus, setHostRegisterStatus] = useState<string | null>(
    null,
  );
  const [excludeDomainInput, setExcludeDomainInput] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [extFolderMsg, setExtFolderMsg] = useState<string | null>(null);
  const [diagExportMsg, setDiagExportMsg] = useState<string | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);

  const persisted = activityData.settings;
  const isTrackingActive = activityData.monitoringStatus === 'active';

  const handleRegisterHost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!extensionIdInput.trim()) {
      return;
    }
    const result = await registerNativeHost(extensionIdInput.trim());
    setHostRegisterStatus(result.message);
  };

  const handleAddExcludedDomain = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = excludeDomainInput.trim().toLowerCase();
    if (!trimmed) {
      return;
    }
    await upsertDomainRule({
      domainPattern: trimmed,
      displayName: trimmed,
      category: 'neutral',
      isEnabled: false,
    });
    setExcludeDomainInput('');
  };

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
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <label
                  htmlFor="setting-review-time"
                  className="text-sm font-medium text-slate-100"
                >
                  Daily review invitation time (local)
                </label>
                <p className="mt-0.5 text-xs text-slate-400">
                  Timezone-aware schedule for automatic daily aggregation and review
                  notification (default 22:00 / 10:00 PM).
                </p>
              </div>
              <input
                id="setting-review-time"
                type="time"
                value={persisted.reviewTimeLocal ?? '22:00'}
                onChange={(e) => {
                  if (e.target.value) {
                    void updateReviewTime(e.target.value);
                  }
                }}
                className="rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-orange-400 focus:outline-none"
              />
            </div>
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

      {/* Cat & Sounds */}
      <Card className="border-orange-500/20">
        <CardHeader
          title="Cat & Sounds"
          subtitle="Offline companion voice narration, cozy sound effects, bubble timing, and quiet hours"
          rightSlot={
            catSoundSettings.muteAll ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-orange-400" />
            )
          }
        />
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <ToggleRow
              id="setting-cat-voice"
              label="Enable Cat voice"
              description="Friendly offline narration when the Cat speaks notifications."
              checked={catSoundSettings.catVoiceEnabled}
              onChange={(checked) =>
                void updateCatSoundSettings({ catVoiceEnabled: checked })
              }
              badgeText="OFFLINE"
            />
            <ToggleRow
              id="setting-sound-effects"
              label="Enable sound effects"
              description="Warm chimes, button clicks, celebration, and soft idle sounds."
              checked={catSoundSettings.soundEffectsEnabled}
              onChange={(checked) =>
                void updateCatSoundSettings({ soundEffectsEnabled: checked })
              }
              badgeText="LOCAL"
            />
            <ToggleRow
              id="setting-mute-all"
              label="Mute all audio"
              description="Silences both Cat voice and sound effects while keeping bubbles visible."
              checked={catSoundSettings.muteAll}
              onChange={(checked) => void updateCatSoundSettings({ muteAll: checked })}
              badgeText={catSoundSettings.muteAll ? 'MUTED' : undefined}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <ToggleRow
              id="setting-startup-greeting"
              label="Startup greeting"
              description="Cat visibly greets you and speaks warmly when you launch COMPANION."
              checked={catSoundSettings.startupGreetingEnabled}
              onChange={(checked) =>
                void updateCatSoundSettings({ startupGreetingEnabled: checked })
              }
              badgeText="GREETING"
            />
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <label
                  htmlFor="setting-greeting-cooldown"
                  className="text-sm font-medium text-slate-100"
                >
                  Greeting cooldown
                </label>
                <p className="mt-0.5 text-xs text-slate-400">
                  Minimum time between startup greetings across launches.
                </p>
              </div>
              <select
                id="setting-greeting-cooldown"
                value={catSoundSettings.greetingCooldownMinutes}
                disabled={!catSoundSettings.startupGreetingEnabled}
                onChange={(e) =>
                  void updateCatSoundSettings({
                    greetingCooldownMinutes: Number(e.target.value),
                  })
                }
                className="rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-orange-400 focus:outline-none disabled:opacity-50"
              >
                <option value={0}>Every launch</option>
                <option value={15}>15 minutes</option>
                <option value={60}>1 hour</option>
                <option value={240}>4 hours (Default)</option>
                <option value={720}>12 hours</option>
                <option value={1440}>Once per day</option>
              </select>
            </div>
          </div>

          <ToggleRow
            id="setting-return-greeting"
            label="Inactivity return greetings (opt-in)"
            description="When enabled, Cat may greet you softly after a long period of inactivity. Off by default for quiet background monitoring."
            checked={catSoundSettings.returnGreetingEnabled}
            onChange={(checked) =>
              void updateCatSoundSettings({ returnGreetingEnabled: checked })
            }
            badgeText="OPT-IN"
          />

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label
                    htmlFor="setting-cat-voice-id"
                    className="text-sm font-medium text-slate-100"
                  >
                    Cat voice personality
                  </label>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Active engine:{' '}
                    <span className="font-mono text-orange-300">
                      {voiceEngineActive === 'kokoro_neural'
                        ? 'Kokoro-82M Neural Offline (Apache-2.0)'
                        : voiceEngineActive === 'sapi_fallback'
                          ? 'Windows SAPI5 Emergency Fallback'
                          : 'Warming local neural model...'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void auditionCatVoice(
                      catSoundSettings.voiceId,
                      catSoundSettings.voiceSpeed
                    )
                  }
                  className="shrink-0 rounded-lg border border-orange-500/35 bg-orange-500/15 px-2.5 py-1 text-xs font-semibold text-orange-200 transition hover:bg-orange-500/25"
                >
                  Audition voice
                </button>
              </div>
              <select
                id="setting-cat-voice-id"
                value={catSoundSettings.voiceId}
                onChange={(e) =>
                  void updateCatSoundSettings({
                    voiceId: e.target.value as CatVoiceId,
                  })
                }
                className="mt-2.5 w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-xs text-slate-100 focus:border-orange-400 focus:outline-none"
              >
                {CAT_VOICE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} ({opt.license})
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-slate-400">
                Audition line: &ldquo;{VOICE_AUDITION_SENTENCE}&rdquo;
              </p>
            </div>

            <div className="space-y-3 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-200">
                  <label htmlFor="setting-voice-speed">Speaking speed</label>
                  <span className="font-mono text-orange-300">
                    {catSoundSettings.voiceSpeed.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="setting-voice-speed"
                  type="range"
                  min={0.8}
                  max={1.25}
                  step={0.05}
                  value={catSoundSettings.voiceSpeed}
                  onChange={(e) =>
                    void updateCatSoundSettings({
                      voiceSpeed: Number(e.target.value),
                    })
                  }
                  className="mt-2 h-1.5 w-full cursor-pointer accent-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="setting-response-cooldown"
                    className="block text-[11px] text-slate-400"
                  >
                    Spoken cooldown
                  </label>
                  <select
                    id="setting-response-cooldown"
                    value={catSoundSettings.responseCooldownSeconds}
                    onChange={(e) =>
                      void updateCatSoundSettings({
                        responseCooldownSeconds: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-surface-900 px-2 py-1 font-mono text-xs text-slate-100"
                  >
                    <option value={0}>None (0s)</option>
                    <option value={30}>30 seconds</option>
                    <option value={45}>45 seconds (Default)</option>
                    <option value={120}>2 minutes</option>
                    <option value={300}>5 minutes</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="setting-return-minutes"
                    className="block text-[11px] text-slate-400"
                  >
                    Inactivity return
                  </label>
                  <select
                    id="setting-return-minutes"
                    value={catSoundSettings.inactivityReturnMinutes}
                    onChange={(e) =>
                      void updateCatSoundSettings({
                        inactivityReturnMinutes: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-surface-900 px-2 py-1 font-mono text-xs text-slate-100"
                  >
                    <option value={5}>5 minutes</option>
                    <option value={15}>15 minutes (Default)</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>1 hour</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-200">
                <label htmlFor="setting-voice-volume">Voice volume</label>
                <span className="font-mono text-orange-300">
                  {Math.round(catSoundSettings.voiceVolume * 100)}%
                </span>
              </div>
              <input
                id="setting-voice-volume"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={catSoundSettings.voiceVolume}
                onChange={(e) =>
                  void updateCatSoundSettings({ voiceVolume: Number(e.target.value) })
                }
                className="mt-2.5 h-1.5 w-full cursor-pointer accent-orange-500"
              />
            </div>

            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-200">
                <label htmlFor="setting-sfx-volume">Sound effects volume</label>
                <span className="font-mono text-orange-300">
                  {Math.round(catSoundSettings.soundEffectsVolume * 100)}%
                </span>
              </div>
              <input
                id="setting-sfx-volume"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={catSoundSettings.soundEffectsVolume}
                onChange={(e) =>
                  void updateCatSoundSettings({
                    soundEffectsVolume: Number(e.target.value),
                  })
                }
                className="mt-2.5 h-1.5 w-full cursor-pointer accent-orange-500"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div>
                <label
                  htmlFor="setting-notification-duration"
                  className="text-sm font-medium text-slate-100"
                >
                  Notification display duration
                </label>
                <p className="mt-0.5 text-xs text-slate-400">
                  How long non-sticky bubbles stay visible beside the Cat.
                </p>
              </div>
              <select
                id="setting-notification-duration"
                value={catSoundSettings.notificationDurationSeconds}
                onChange={(e) =>
                  void updateCatSoundSettings({
                    notificationDurationSeconds: Number(e.target.value),
                  })
                }
                className="rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-orange-400 focus:outline-none"
              >
                <option value={0}>Sticky (until acted)</option>
                <option value={10}>10 seconds</option>
                <option value={15}>15 seconds (Default)</option>
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds</option>
              </select>
            </div>

            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <label
                    htmlFor="setting-quiet-hours"
                    className="cursor-pointer text-sm font-medium text-slate-100"
                  >
                    Quiet hours
                  </label>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Suppress audio notifications during scheduled rest hours.
                  </p>
                </div>
                <input
                  id="setting-quiet-hours"
                  type="checkbox"
                  checked={catSoundSettings.quietHoursEnabled}
                  onChange={(e) =>
                    void updateCatSoundSettings({ quietHoursEnabled: e.target.checked })
                  }
                  className="h-4 w-4 cursor-pointer accent-orange-500"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <label htmlFor="setting-quiet-start" className="text-slate-400">
                  From
                </label>
                <input
                  id="setting-quiet-start"
                  type="time"
                  value={catSoundSettings.quietHoursStart}
                  disabled={!catSoundSettings.quietHoursEnabled}
                  onChange={(e) => {
                    if (e.target.value) {
                      void updateCatSoundSettings({ quietHoursStart: e.target.value });
                    }
                  }}
                  className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-mono text-xs text-slate-100 disabled:opacity-50"
                />
                <label htmlFor="setting-quiet-end" className="text-slate-400">
                  to
                </label>
                <input
                  id="setting-quiet-end"
                  type="time"
                  value={catSoundSettings.quietHoursEnd}
                  disabled={!catSoundSettings.quietHoursEnabled}
                  onChange={(e) => {
                    if (e.target.value) {
                      void updateCatSoundSettings({ quietHoursEnd: e.target.value });
                    }
                  }}
                  className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-mono text-xs text-slate-100 disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
            <p className="text-xs text-slate-400">
              Audio runs 100% locally (bundled WAV chimes + offline speech synthesis). No
              microphone access, no cloud audio upload, and loud chimes auto-suppress when
              fullscreen apps are active.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void testCatVoice()}
                className="rounded-xl border border-orange-500/35 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-200 transition hover:bg-orange-500/25"
              >
                Test voice
              </button>
              <button
                type="button"
                onClick={() => void testNotificationSound('notification_chime')}
                className="rounded-xl border border-white/15 bg-surface-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-surface-700"
              >
                Test notification sound
              </button>
              <button
                type="button"
                onClick={() => void previewStartupGreeting()}
                className="rounded-xl border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
              >
                Preview Cat greeting
              </button>
              <button
                type="button"
                onClick={() => void triggerCatNotification('daily_review')}
                className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                Preview Cat bubble
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Browser Domain Intelligence & Native Messaging */}
      <Card className="border-orange-500/20">
        <CardHeader
          title="Browser Domain Tracking & Native Messaging"
          subtitle="Opt-in Chrome domain attribution via authenticated local Windows Named Pipe"
          rightSlot={
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface-950 px-3 py-1 font-mono text-xs text-slate-200">
              <Chrome className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
              Status: {activityData.browserConnectionStatus}
            </span>
          }
        />

        <div className="space-y-4">
          <ToggleRow
            id="setting-browser-tracking-enabled"
            label="Enable Chrome active-tab domain tracking"
            description="Records normalized website hostnames only (e.g. github.com) while Chrome is focused and not incognito."
            checked={activityData.browserTrackingEnabled}
            onChange={(checked) => void setBrowserTrackingEnabled(checked)}
            badgeText="PERSISTED"
          />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Native Messaging Host Registration */}
            <form
              onSubmit={(e) => void handleRegisterHost(e)}
              className="space-y-2.5 rounded-xl border border-white/10 bg-surface-950/65 p-3.5"
            >
              <label
                htmlFor="native-host-ext-id"
                className="block text-xs font-semibold text-white"
              >
                Chrome Extension ID (Windows HKCU Native Host Registration)
              </label>
              <p className="text-[11px] text-slate-400">
                Paste the 32-character Extension ID from{' '}
                <code className="font-mono text-slate-300">chrome://extensions</code>{' '}
                after loading the extension folder shown below.
              </p>
              <div className="flex gap-2">
                <input
                  id="native-host-ext-id"
                  type="text"
                  value={extensionIdInput}
                  onChange={(e) => setExtensionIdInput(e.target.value)}
                  placeholder="32 lowercase letters (a-p)"
                  className="flex-1 rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-orange-400"
                >
                  Register Host
                </button>
              </div>
              {hostRegisterStatus && (
                <p className="text-[11px] text-orange-200">{hostRegisterStatus}</p>
              )}

              <div className="space-y-1.5 border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Extension folder:{' '}
                    <code className="font-mono text-slate-300">
                      {releaseMetadata?.extensionResourcePath ?? 'extension/dist'}
                    </code>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void openExtensionFolder().then((res) =>
                        setExtFolderMsg(
                          res.ok
                            ? `Opened ${res.path}`
                            : (res.error ?? 'Could not open extension folder.')
                        )
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-surface-800"
                  >
                    <FolderOpen className="h-3 w-3 text-orange-400" aria-hidden="true" />
                    Open Extension Folder
                  </button>
                </div>
                {releaseMetadata?.extensionPackagePath && (
                  <p>
                    Beta ZIP:{' '}
                    <code className="font-mono text-slate-300">
                      {releaseMetadata.extensionPackagePath}
                    </code>
                  </p>
                )}
                {activityData.browserTrackingEnabled &&
                  activityData.browserConnectionStatus !== 'connected' && (
                    <p className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-2 text-amber-200">
                      Troubleshooting ({activityData.browserConnectionStatus}): Enable Developer
                      Mode at <code className="font-mono">chrome://extensions</code>, click Load
                      unpacked on the extension folder above, paste the Extension ID, click
                      Register Host, then click the COMPANION extension icon once to verify.
                    </p>
                  )}
                {extFolderMsg && (
                  <p className="text-orange-200">{extFolderMsg}</p>
                )}
              </div>
            </form>

            {/* Excluded Domains & Clear History */}
            <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950/65 p-3.5">
              <form
                onSubmit={(e) => void handleAddExcludedDomain(e)}
                className="space-y-2"
              >
                <label
                  htmlFor="exclude-domain-input"
                  className="block text-xs font-semibold text-white"
                >
                  Excluded Domains
                </label>
                <div className="flex gap-2">
                  <input
                    id="exclude-domain-input"
                    type="text"
                    value={excludeDomainInput}
                    onChange={(e) => setExcludeDomainInput(e.target.value)}
                    placeholder="e.g., bank.example.com"
                    className="flex-1 rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl border border-white/10 bg-surface-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-surface-700"
                  >
                    Exclude
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {activityData.excludedDomains.length === 0 ? (
                  <span className="text-[11px] text-slate-500">
                    No domains excluded yet.
                  </span>
                ) : (
                  activityData.excludedDomains.map((dom) => (
                    <span
                      key={dom}
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 font-mono text-[11px] text-rose-200"
                    >
                      {dom}
                      <button
                        type="button"
                        onClick={() => void deleteDomainRule(dom)}
                        aria-label={`Remove ${dom} from excluded domains`}
                        className="text-rose-300 hover:text-white"
                      >
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between border-t border-white/5 pt-2.5">
                <span className="text-[11px] text-slate-400">
                  Delete recorded browser domain intervals locally:
                </span>
                {!confirmClearHistory ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear Browser History
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void clearBrowserHistory();
                        setConfirmClearHistory(false);
                      }}
                      className="rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-400"
                    >
                      Confirm Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Phase 3 AI Insights, Consent & Credential Controls */}
      <Card className="border-orange-500/20">
        <CardHeader
          title="AI Insight Provider & Opt-In Privacy Consent"
          subtitle="Optional narrative summaries built strictly from daily/weekly aggregated totals"
          rightSlot={<Sparkles className="h-4 w-4 text-orange-400" />}
        />

        <div className="space-y-3.5">
          <div className="rounded-xl border border-white/10 bg-surface-950/70 p-3.5 text-xs leading-relaxed text-slate-300">
            <strong className="text-white">What leaves this device when consented:</strong>{' '}
            Only aggregated daily/weekly durations (minutes per category, goal targets vs.
            actuals, top app names, and normalized domain totals). Raw session streams,
            full URLs, search queries, page contents, keystrokes, screenshots, and clipboard
            data are <strong>never</strong> transmitted.
          </div>

          <ToggleRow
            id="setting-ai-consent"
            label="I consent to sharing aggregated summaries with my configured AI provider"
            description={
              aiSettings?.consentUpdatedAt
                ? `Consent recorded: ${new Date(aiSettings.consentUpdatedAt).toLocaleString()}`
                : 'Opt-in consent is required before any external AI request is made.'
            }
            checked={aiSettings?.consentGiven ?? false}
            onChange={(checked) => {
              void updateAiSettings({ consentGiven: checked });
            }}
            badgeText="OPT-IN CONSENT"
          />

          <ToggleRow
            id="setting-ai-enabled"
            label="Enable AI-enriched daily and weekly reflections"
            description="Deterministic reports remain active even when AI is disabled or unreachable."
            checked={aiSettings?.enabled ?? false}
            onChange={(checked) => {
              void updateAiSettings({ enabled: checked });
            }}
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <label
                htmlFor="setting-ai-provider"
                className="mb-1 block text-xs font-medium text-slate-200"
              >
                AI Provider Adapter
              </label>
              <select
                id="setting-ai-provider"
                value={aiSettings?.provider ?? 'none'}
                onChange={(e) =>
                  void updateAiSettings({
                    provider: e.target.value as AiProviderKind,
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-xs text-white focus:border-orange-400 focus:outline-none"
              >
                <option value="none">None (Deterministic Analytics Only)</option>
                <option value="openai">OpenAI (Chat Completions JSON)</option>
              </select>
            </div>

            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
              <label
                htmlFor="setting-ai-model"
                className="mb-1 block text-xs font-medium text-slate-200"
              >
                Model Identifier
              </label>
              <input
                id="setting-ai-model"
                type="text"
                value={aiSettings?.model ?? 'gpt-4o-mini'}
                onChange={(e) =>
                  void updateAiSettings({ model: e.target.value })
                }
                className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-white focus:border-orange-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-surface-950/65 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <KeyRound className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                Provider API Credential (Encrypted via Windows DPAPI)
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {aiSettings?.hasApiKey ? 'Key stored securely' : 'No key saved'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                aria-label="Provider API Key"
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="sk-... (never echoed back to renderer)"
                className="min-w-[220px] flex-1 rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!apiKeyInput.trim()) return;
                  void setAiApiKey(apiKeyInput.trim())
                    .then(() => {
                      setApiKeyInput('');
                      setAiStatusMsg('API key encrypted and stored via Windows DPAPI.');
                    })
                    .catch((err) => {
                      setAiStatusMsg(
                        err instanceof Error ? err.message : 'Failed to store API key.'
                      );
                    });
                }}
                className="rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-orange-400"
              >
                Save Key
              </button>
              {aiSettings?.hasApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    void clearAiApiKey().then(() =>
                      setAiStatusMsg('Stored API key cleared.')
                    );
                  }}
                  className="rounded-xl border border-white/10 bg-surface-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-surface-700"
                >
                  Clear Key
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void deleteAiReports().then((count) =>
                    setAiStatusMsg(
                      `Deleted AI narratives from ${count} stored report(s); deterministic metrics preserved.`
                    )
                  );
                }}
                className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
              >
                Delete Stored AI Reports
              </button>
            </div>
            {aiStatusMsg && (
              <p className="mt-2 text-[11px] text-orange-200">{aiStatusMsg}</p>
            )}
          </div>
        </div>
      </Card>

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
              passwords, private messages, browser page contents, search queries,
              page titles, or full URLs. Incognito browser windows are strictly
              ignored.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-surface-950/70 p-3.5 text-xs leading-relaxed text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <Database className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
              Local SQLite Storage
            </div>
            <p className="mt-1">
              Detected executable names, normalized domains, session start/end
              timestamps, idle intervals, and user rules are saved exclusively in
              your local <code className="font-mono text-orange-200">companion.db</code>{' '}
              SQLite file. Zero data leaves your machine.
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
            subtitle="Phase 3 Personal Intelligence, Daily Review & Local SQLite Analytics"
            rightSlot={<Info className="h-4 w-4 text-orange-400" />}
          />
          <dl className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Version</dt>
              <dd className="font-mono text-white">
                {releaseMetadata?.version ?? '0.5.0'} (Beta RC)
              </dd>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">Architecture</dt>
              <dd>Rust Sidecars + Chrome MV3 + Electron + SQLite + Opt-In AI</dd>
            </div>
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <dt className="text-slate-400">External AI Sharing</dt>
              <dd className="text-emerald-300">
                Opt-In Consent Only (Aggregated Metrics, Never Raw URLs/Logs)
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Security Profile</dt>
              <dd className="font-mono text-slate-200">
                contextIsolation + sandbox + CSP + Named Pipe Token
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      {/* Software Updates, Onboarding & Sanitized Diagnostics */}
      <Card className="border-orange-500/20">
        <CardHeader
          title="Updates, Onboarding & Sanitized Diagnostics"
          subtitle={`COMPANION v${releaseMetadata?.version ?? '0.5.0'} — Beta release controls & local log export`}
          rightSlot={
            <button
              type="button"
              onClick={() => openOnboarding()}
              className="rounded-xl border border-white/10 bg-surface-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-surface-700"
            >
              Open Onboarding Guide
            </button>
          }
        />
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-surface-950/65 p-3.5">
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-white">
                Auto-Update Status:{' '}
                <span className="font-mono text-orange-300">
                  {updateStatus?.status ?? 'unconfigured'}
                </span>
              </div>
              <p className="text-slate-400">
                {updateStatus?.message ??
                  'Auto-update feed is not configured for this build.'}
              </p>
              {updateStatus?.lastCheckedAt && (
                <p className="font-mono text-[11px] text-slate-500">
                  Last checked: {new Date(updateStatus.lastCheckedAt).toLocaleString()}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={updateBusy}
                onClick={() => {
                  setUpdateBusy(true);
                  void checkForUpdates().finally(() => setUpdateBusy(false));
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-surface-700 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Check for Updates
              </button>
              {updateStatus?.status === 'available' && (
                <button
                  type="button"
                  disabled={updateBusy}
                  onClick={() => {
                    setUpdateBusy(true);
                    void downloadUpdate().finally(() => setUpdateBusy(false));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download Update
                </button>
              )}
              {updateStatus?.status === 'downloaded' && (
                <button
                  type="button"
                  onClick={() => void installUpdate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Restart &amp; Install Update
                </button>
              )}
            </div>
          </div>

          <ToggleRow
            id="setting-crash-reporting-opt-in"
            label="Crash diagnostics preference (opt-in)"
            description="Records preference for sanitized crash diagnostics. Local logs auto-rotate (14-day retention) and redact tokens/URLs; export manually anytime below."
            checked={Boolean(persisted.crashReportingOptIn)}
            onChange={(checked) => void setCrashReportingOptIn(checked)}
            badgeText={persisted.crashReportingOptIn ? 'OPTED IN' : 'OFF'}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface-950/60 p-3.5">
            <div className="text-xs text-slate-400">
              Export a sanitized JSON diagnostic report (app/OS versions, sidecar &amp; DB status,
              last heartbeat, and scrubbed logs — zero keystrokes, titles, or URLs).
              {diagExportMsg && (
                <div className="mt-1 font-mono text-[11px] text-orange-200">
                  {diagExportMsg}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                void exportDiagnostics().then((res) => {
                  if (res.cancelled) {
                    setDiagExportMsg('Export cancelled.');
                  } else if (res.ok && res.filePath) {
                    setDiagExportMsg(`Exported to ${res.filePath}`);
                  } else {
                    setDiagExportMsg(res.error ?? 'Failed to export diagnostics.');
                  }
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/35 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-200 hover:bg-orange-500/25"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Diagnostics (.json)
            </button>
          </div>
        </div>
      </Card>

      {trackingDiagnostics?.isDev && (
        <Card className="border-white/10">
          <CardHeader
            title="Developer Tracking Diagnostics"
            subtitle="Structured monitor & SQLite pipeline telemetry (dev mode only; zero window titles or private content)"
            rightSlot={
              <button
                type="button"
                onClick={() => void refreshTrackingDiagnostics()}
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-xs font-medium text-orange-300 transition hover:border-orange-500/35"
              >
                Refresh
              </button>
            }
          />
          <div className="grid gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Active Session</div>
              <div className="mt-1 font-mono font-semibold text-white">
                {trackingDiagnostics.activeApplicationName ?? 'None'}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Open Elapsed</div>
              <div className="mt-1 font-mono font-semibold text-orange-300">
                {formatDurationSeconds(trackingDiagnostics.currentSessionSeconds)}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Last Heartbeat</div>
              <div className="mt-1 truncate font-mono text-slate-200">
                {trackingDiagnostics.lastHeartbeatAt ?? '—'}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Last SQLite Flush</div>
              <div className="mt-1 truncate font-mono text-slate-200">
                {trackingDiagnostics.lastPersistError ??
                  trackingDiagnostics.lastPersistAt ??
                  '—'}
              </div>
            </div>
          </div>
          {trackingDiagnostics.recentEvents.length > 0 && (
            <div className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-white/5 bg-surface-950/70 p-2.5 font-mono text-[11px] text-slate-300">
              {trackingDiagnostics.recentEvents.slice(0, 12).map((evt) => (
                <div key={evt.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="text-orange-300">[{evt.kind}]</span> {evt.summary}
                    {evt.detail ? ` (${evt.detail})` : ''}
                  </span>
                  <span className="shrink-0 text-slate-500">
                    {evt.timestamp.slice(11, 19)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {speechDiagnostics?.isDev && (
        <Card className="border-white/10">
          <CardHeader
            title="Developer Speech Authority Diagnostics"
            subtitle="Single-authority speech lifecycle, request gating & anti-duplication telemetry (dev mode only)"
            rightSlot={
              <button
                type="button"
                onClick={() => void refreshSpeechDiagnostics()}
                className="rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-xs font-medium text-orange-300 transition hover:border-orange-500/35"
              >
                Refresh
              </button>
            }
          />
          <div className="grid gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Electron Instances</div>
              <div className="mt-1 font-mono font-semibold text-white">
                {speechDiagnostics.electronInstanceCount} ({speechDiagnostics.lifecycleState} / gen #{speechDiagnostics.lifecycleGenerationId})
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Active Provider</div>
              <div className="mt-1 font-mono font-semibold text-orange-300">
                {speechDiagnostics.activeVoiceProvider}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Active Request</div>
              <div className="mt-1 truncate font-mono text-slate-200">
                {speechDiagnostics.activeRequestId
                  ? `${speechDiagnostics.activeRequestId} (${speechDiagnostics.activeTriggerReason})`
                  : 'Idle'}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Queue / Listeners</div>
              <div className="mt-1 font-mono text-slate-200">
                q={speechDiagnostics.pendingQueueCount} / l={speechDiagnostics.registeredListenerCount}
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-3 text-xs md:grid-cols-2">
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Last Spoken Request</div>
              <div className="mt-1 truncate font-mono text-emerald-300">
                {speechDiagnostics.lastSpokenRequest
                  ? `${speechDiagnostics.lastSpokenRequest.requestId} [${speechDiagnostics.lastSpokenRequest.triggerReason}] via ${speechDiagnostics.lastSpokenRequest.provider}`
                  : 'None yet'}
              </div>
            </div>
            <div className="rounded-xl border border-white/5 bg-surface-950/60 p-2.5">
              <div className="text-slate-400">Last Rejected Request</div>
              <div className="mt-1 truncate font-mono text-rose-300">
                {speechDiagnostics.lastRejectedRequest
                  ? `${speechDiagnostics.lastRejectedRequest.requestId}: ${speechDiagnostics.lastRejectedRequest.reason} (${speechDiagnostics.lastRejectedRequest.triggerReason})`
                  : 'None'}
              </div>
            </div>
          </div>

          {speechDiagnostics.recentEvents.length > 0 && (
            <div className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-white/5 bg-surface-950/70 p-2.5 font-mono text-[11px] text-slate-300">
              {speechDiagnostics.recentEvents.slice(0, 12).map((evt) => (
                <div key={evt.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="text-orange-300">[{evt.event}]</span>{' '}
                    {evt.requestId ?? ''} {evt.triggerReason ?? ''}
                    {evt.reason ? ` — ${evt.reason}` : ''}
                    {evt.provider ? ` (${evt.provider})` : ''}
                  </span>
                  <span className="shrink-0 text-slate-500">
                    {evt.timestamp.slice(11, 19)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};

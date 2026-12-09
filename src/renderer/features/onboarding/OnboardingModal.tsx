import React, { useEffect, useState } from 'react';
import { Chrome, Database, ShieldCheck, Sparkles, Monitor, X } from 'lucide-react';
import { Card, CardHeader } from '@renderer/components/Card';
import type { OnboardingCompletionInput } from '@shared/types';

export interface OnboardingModalProps {
  open: boolean;
  databasePath: string | null;
  initialTrackingEnabled: boolean;
  initialBrowserTrackingEnabled: boolean;
  initialCrashOptIn: boolean;
  onComplete: (input: OnboardingCompletionInput) => Promise<void>;
  onSkip: () => Promise<void>;
}

const TOTAL_STEPS = 4;

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  databasePath,
  initialTrackingEnabled,
  initialBrowserTrackingEnabled,
  initialCrashOptIn,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState(1);
  const [trackingEnabled, setTrackingEnabled] = useState(initialTrackingEnabled);
  const [browserTrackingEnabled, setBrowserTrackingEnabled] = useState(
    initialBrowserTrackingEnabled
  );
  const [crashOptIn, setCrashOptIn] = useState(initialCrashOptIn);
  const [submitting, setSubmitting] = useState(false);

  const prevOpenRef = React.useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setStep(1);
      setTrackingEnabled(initialTrackingEnabled);
      setBrowserTrackingEnabled(initialBrowserTrackingEnabled);
      setCrashOptIn(initialCrashOptIn);
    }
    prevOpenRef.current = open;
  }, [open, initialTrackingEnabled, initialBrowserTrackingEnabled, initialCrashOptIn]);

  const handleComplete = async () => {
    setSubmitting(true);
    try {
      await onComplete({
        trackingEnabled,
        browserTrackingEnabled,
        crashReportingOptIn: crashOptIn,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setSubmitting(true);
    try {
      await onSkip();
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        void onSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onSkip]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <Card className="w-full max-w-2xl border-orange-500/30 bg-surface-900 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div id="onboarding-modal-title" className="flex-1">
            <CardHeader
              title="Welcome to COMPANION Beta"
              subtitle={`Step ${step} of ${TOTAL_STEPS} — Calm, local-first Windows productivity companion`}
            />
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSkip()}
            aria-label="Close onboarding"
            className="rounded-xl border border-white/10 bg-surface-800 p-1.5 text-slate-300 hover:bg-surface-700 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-5">
        {/* Progress bar */}
        <div className="grid grid-cols-4 gap-2" aria-label="Onboarding steps">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-orange-500' : 'bg-white/10'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-orange-500/25 bg-orange-500/10 p-4 text-sm leading-relaxed text-orange-100">
              <div className="flex items-center gap-2 font-semibold text-white">
                <Sparkles className="h-4 w-4 text-orange-400" aria-hidden="true" />
                Your Floating Desktop Companion
              </div>
              <p className="mt-2 text-xs text-orange-100/90">
                COMPANION pairs a calm dashboard with an animated floating orange Cat
                on your Windows desktop. It helps you understand where your time goes,
                stay aligned with your personal goals, and reflect at the end of the day
                without noisy timers or judgment.
              </p>
            </div>
            <div className="grid gap-3 text-xs text-slate-300 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-surface-950/70 p-3.5">
                <div className="font-semibold text-white">Clicking &amp; Dragging the Cat</div>
                <p className="mt-1 text-slate-400">
                  Drag Milo anywhere on your screen. Click once to open or focus your
                  dashboard. Right-click for Pause, Hide Pet, or Settings.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-surface-950/70 p-3.5">
                <div className="font-semibold text-white">System Tray &amp; Always in Control</div>
                <p className="mt-1 text-slate-400">
                  Closing the dashboard keeps COMPANION quietly in your Windows tray. You
                  can pause monitoring or mute audio anytime with one click.
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs leading-relaxed text-emerald-100">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Monitor className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                How Desktop Activity &amp; Local Storage Work
              </div>
              <p className="mt-2">
                COMPANION&apos;s lightweight Rust monitor records only active executable
                names (e.g. <code className="font-mono">Code.exe</code>) and idle/lock
                intervals. It <strong>never</strong> captures keystrokes, screenshots,
                clipboard contents, passwords, or window titles.
              </p>
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 bg-surface-950/80 px-3 py-2 font-mono text-[11px] text-slate-200">
                <Database className="h-3.5 w-3.5 shrink-0 text-orange-400" />
                <span className="truncate">
                  Stored locally at: {databasePath ?? '%APPDATA%\\companion\\companion.db'}
                </span>
              </div>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/10 bg-surface-950/70 p-3.5">
              <div>
                <div className="text-sm font-medium text-white">
                  Enable desktop application tracking
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  You can pause or disable tracking anytime from Overview, Settings, or
                  the tray menu.
                </p>
              </div>
              <input
                type="checkbox"
                checked={trackingEnabled}
                onChange={(e) => setTrackingEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-orange-500"
              />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-surface-950/70 p-4 text-xs leading-relaxed text-slate-300">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Chrome className="h-4 w-4 text-orange-400" aria-hidden="true" />
                Optional Chrome Domain Tracking (Separate Extension)
              </div>
              <p className="mt-2">
                Desktop tracking works completely on its own without Chrome. If you also
                want website breakdown (e.g. <code className="font-mono">github.com</code>{' '}
                vs <code className="font-mono">youtube.com</code>), you can install the
                companion Chrome extension separately from{' '}
                <strong>Settings → Browser Domain Tracking</strong>.
              </p>
              <p className="mt-2 text-slate-400">
                The extension sends normalized domains only for the focused active tab,
                never tracks Incognito windows, and never captures full URLs, queries,
                or page contents.
              </p>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/10 bg-surface-950/70 p-3.5">
              <div>
                <div className="text-sm font-medium text-white">
                  Allow Chrome domain attribution when extension is connected
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Optional. Leave unchecked if you only want local desktop app tracking.
                </p>
              </div>
              <input
                type="checkbox"
                checked={browserTrackingEnabled}
                onChange={(e) => setBrowserTrackingEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-orange-500"
              />
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-surface-950/70 p-4 text-xs leading-relaxed text-slate-300">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Daily Reviews, Opt-In AI Insights &amp; Privacy
              </div>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-slate-300">
                <li>
                  <strong>Daily Reviews (22:00 local default):</strong> Generated
                  deterministically on your PC from SQLite totals.
                </li>
                <li>
                  <strong>Opt-In AI Insights:</strong> Off by default. If you choose to
                  enable an external AI provider in Settings, your API key is encrypted
                  using Windows DPAPI and only aggregated category/goal numbers are sent.
                </li>
                <li>
                  <strong>Diagnostics:</strong> Local logs auto-rotate and scrub tokens.
                  You can export a sanitized bundle manually in Settings anytime.
                </li>
              </ul>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-white/10 bg-surface-950/70 p-3.5">
              <div>
                <div className="text-sm font-medium text-white">
                  Opt in to anonymous crash diagnostics preference
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Off by default. Zero remote uploads occur automatically in this local-first
                  beta; manual export stays on your device.
                </p>
              </div>
              <input
                type="checkbox"
                checked={crashOptIn}
                onChange={(e) => setCrashOptIn(e.target.checked)}
                className="mt-1 h-4 w-4 accent-orange-500"
              />
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSkip()}
            className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-surface-700 disabled:opacity-50"
          >
            Skip for now
          </button>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-surface-700"
              >
                Back
              </button>
            )}
            {step < TOTAL_STEPS ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
                className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-orange-400"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleComplete()}
                className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Complete Setup'}
              </button>
            )}
          </div>
        </div>
        </div>
      </Card>
    </div>
  );
};

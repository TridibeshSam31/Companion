import React from 'react';
import { BellRing, Sparkles } from 'lucide-react';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';

export const DailyReviewInvitation: React.FC = () => {
  const {
    invitation,
    pendingReviewDate,
    acceptInvitation,
    dismissInvitation,
  } = useCompanionState();

  if (!invitation.visible || invitation.dismissedForSession) {
    return null;
  }

  return (
    <aside
      aria-label="Daily review invitation"
      className="relative overflow-hidden rounded-2xl border border-orange-500/30 bg-gradient-to-r from-orange-500/15 via-surface-900 to-surface-900 p-4 shadow-glow"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-orange-500/25 bg-surface-950/80">
            <OrangeCatSvg mood="curious" size={50} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300">
                <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                {invitation.title}
              </span>
              {pendingReviewDate && (
                <span className="rounded-full border border-orange-500/30 bg-orange-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-orange-200">
                  {pendingReviewDate}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm font-medium text-slate-100">
              {invitation.message}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              Your local activity summary is ready. Dismissing with &ldquo;Later&rdquo;
              pauses tonight&apos;s reminder without stopping tracking.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 self-end sm:self-center">
          <button
            type="button"
            onClick={dismissInvitation}
            className="rounded-xl border border-white/10 bg-surface-800/80 px-3.5 py-2 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:bg-surface-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400/60"
          >
            Later
          </button>
          <button
            type="button"
            onClick={acceptInvitation}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-md transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-orange-300"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Show me
          </button>
        </div>
      </div>
    </aside>
  );
};

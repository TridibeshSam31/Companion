import React from 'react';
import { Sparkles } from 'lucide-react';
import { DEMO_BADGE_LABEL, DEMO_DISCLAIMER } from '@renderer/mock-data/demo-data';
import { DemoBadge } from './Badge';

export const DemoNoticeBanner: React.FC = () => {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-500/20 bg-gradient-to-r from-orange-500/10 via-surface-900 to-surface-900 px-4 py-2.5 text-xs text-slate-300"
    >
      <div className="flex items-center gap-2.5">
        <Sparkles className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
        <span>{DEMO_DISCLAIMER}</span>
      </div>
      <DemoBadge label={DEMO_BADGE_LABEL} />
    </div>
  );
};

import React from 'react';
import { AlertCircle, CheckCircle, Lightbulb, Sparkles } from 'lucide-react';
import { Card, CardHeader } from '@renderer/components/Card';
import { DemoBadge } from '@renderer/components/Badge';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import { DEMO_DAILY_INSIGHT } from '@renderer/mock-data/demo-data';

export const InsightsPage: React.FC = () => {
  return (
    <div className="space-y-5">
      {/* Explicit Demo Insights Notice */}
      <Card className="border-orange-500/25 bg-gradient-to-br from-surface-900 via-surface-900 to-orange-950/20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-500/30 bg-surface-950">
              <OrangeCatSvg mood="curious" size={44} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-white">
                  Example Daily Summary
                </h2>
                <DemoBadge label="DEMO CONTENT · NO AI ACTIVE" />
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {DEMO_DAILY_INSIGHT.generatedLabel}
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                {DEMO_DAILY_INSIGHT.summary}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Positive Observations */}
        <Card>
          <CardHeader
            title="Positive Observations"
            subtitle="Sample strengths from demo day"
            rightSlot={<Sparkles className="h-4 w-4 text-emerald-400" />}
          />
          <ul className="space-y-3">
            {DEMO_DAILY_INSIGHT.positives.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-emerald-500/15 bg-surface-950/60 p-3 text-xs leading-relaxed text-slate-200"
              >
                <CheckCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Potential Improvement Areas */}
        <Card>
          <CardHeader
            title="Potential Improvement Areas"
            subtitle="Gentle demo reflection notes"
            rightSlot={<AlertCircle className="h-4 w-4 text-amber-400" />}
          />
          <ul className="space-y-3">
            {DEMO_DAILY_INSIGHT.improvements.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-amber-500/15 bg-surface-950/60 p-3 text-xs leading-relaxed text-slate-200"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Suggested Actions */}
        <Card>
          <CardHeader
            title="Suggested Actions"
            subtitle="Example next steps (Demo)"
            rightSlot={<Lightbulb className="h-4 w-4 text-orange-400" />}
          />
          <ul className="space-y-3">
            {DEMO_DAILY_INSIGHT.suggestedActions.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border border-orange-500/20 bg-surface-950/60 p-3 text-xs leading-relaxed text-slate-200"
              >
                <Lightbulb
                  className="mt-0.5 h-4 w-4 shrink-0 text-orange-400"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
};

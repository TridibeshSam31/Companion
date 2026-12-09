import React from 'react';
import type { HourlyActivityPoint } from '@shared/types';
import { CATEGORY_MAP } from '@shared/categories';

export interface HourlyTimelineChartProps {
  points: readonly HourlyActivityPoint[];
}

export const HourlyTimelineChart: React.FC<HourlyTimelineChartProps> = ({
  points,
}) => {
  const maxMinutes = 60;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
        {(
          ['productive', 'learning', 'communication', 'entertainment', 'unknown'] as const
        ).map((cat) => (
          <span key={cat} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: CATEGORY_MAP[cat].dotColor }}
              aria-hidden="true"
            />
            {CATEGORY_MAP[cat].label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-slate-700" aria-hidden="true" />
          Idle
        </span>
      </div>

      <div
        className="grid gap-2.5 pt-2"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, points.length)}, minmax(0, 1fr))`,
        }}
      >
        {points.map((point) => {
          const totalTracked =
            point.productiveMinutes +
            point.learningMinutes +
            point.communicationMinutes +
            point.entertainmentMinutes +
            point.unknownMinutes;
          const bucketScaleMax = Math.max(
            maxMinutes,
            totalTracked + point.idleMinutes
          );

          const segments = [
            {
              key: 'productive',
              value: point.productiveMinutes,
              color: CATEGORY_MAP.productive.dotColor,
            },
            {
              key: 'learning',
              value: point.learningMinutes,
              color: CATEGORY_MAP.learning.dotColor,
            },
            {
              key: 'communication',
              value: point.communicationMinutes,
              color: CATEGORY_MAP.communication.dotColor,
            },
            {
              key: 'entertainment',
              value: point.entertainmentMinutes,
              color: CATEGORY_MAP.entertainment.dotColor,
            },
            {
              key: 'unknown',
              value: point.unknownMinutes,
              color: CATEGORY_MAP.unknown.dotColor,
            },
            {
              key: 'idle',
              value: point.idleMinutes,
              color: '#334155',
            },
          ];

          return (
            <div key={point.hourLabel} className="flex flex-col items-center gap-2">
              <div
                className="flex h-32 w-full max-w-[44px] flex-col-reverse overflow-hidden rounded-xl border border-white/5 bg-surface-950/80 p-1"
                title={`${point.hourLabel}: ${totalTracked}m active, ${point.idleMinutes}m idle (Demo)`}
              >
                {segments.map((segment) => {
                  if (segment.value <= 0) {
                    return null;
                  }
                  const heightPercent = Math.min(
                    100,
                    Math.round((segment.value / bucketScaleMax) * 100)
                  );
                  return (
                    <div
                      key={segment.key}
                      className="w-full first:rounded-b-md last:rounded-t-md"
                      style={{
                        height: `${heightPercent}%`,
                        backgroundColor: segment.color,
                      }}
                    />
                  );
                })}
              </div>
              <div className="text-center">
                <div className="font-mono text-[11px] text-slate-300">
                  {point.hourLabel}
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  {totalTracked}m
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

import React from 'react';

export interface ProgressBarProps {
  value: number;
  max: number;
  barClassName?: string;
  ariaLabel?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max,
  barClassName = 'bg-gradient-to-r from-orange-500 to-amber-400',
  ariaLabel = 'Progress',
}) => {
  const safeMax = max > 0 ? max : 1;
  const percent = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2.5 w-full overflow-hidden rounded-full bg-surface-800"
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${barClassName}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
};

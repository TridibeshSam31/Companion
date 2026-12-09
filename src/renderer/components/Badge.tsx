import React from 'react';
import { CATEGORY_MAP } from '@shared/categories';
import type { ActivityCategory } from '@shared/types';

export interface DemoBadgeProps {
  label?: string;
  className?: string;
}

export const DemoBadge: React.FC<DemoBadgeProps> = ({
  label = 'DEMO DATA',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-orange-500/35 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-orange-300 ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-orange-400" aria-hidden="true" />
      {label}
    </span>
  );
};

export interface CategoryBadgeProps {
  category: ActivityCategory;
}

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({ category }) => {
  const meta = CATEGORY_MAP[category];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.dotColor }}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
};

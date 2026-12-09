import type { ActivityCategory } from './types';

export interface CategoryMeta {
  id: ActivityCategory;
  label: string;
  colorClass: string;
  barClass: string;
  badgeClass: string;
  dotColor: string;
  description: string;
}

export const ACTIVITY_CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'productive',
    label: 'Productive',
    colorClass: 'text-orange-300',
    barClass: 'bg-orange-500',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    dotColor: '#f97316',
    description: 'Deep work, coding, writing, and technical execution.',
  },
  {
    id: 'learning',
    label: 'Learning',
    colorClass: 'text-sky-300',
    barClass: 'bg-sky-400',
    badgeClass: 'bg-sky-400/15 text-sky-300 border-sky-400/30',
    dotColor: '#38bdf8',
    description: 'Documentation, study materials, and skill building.',
  },
  {
    id: 'communication',
    label: 'Communication',
    colorClass: 'text-emerald-300',
    barClass: 'bg-emerald-400',
    badgeClass: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30',
    dotColor: '#34d399',
    description: 'Team chat, study servers, and check-ins.',
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    colorClass: 'text-rose-300',
    barClass: 'bg-rose-400',
    badgeClass: 'bg-rose-400/15 text-rose-300 border-rose-400/30',
    dotColor: '#fb7185',
    description: 'Videos, streams, and casual leisure breaks.',
  },
  {
    id: 'neutral',
    label: 'Neutral',
    colorClass: 'text-violet-300',
    barClass: 'bg-violet-400',
    badgeClass: 'bg-violet-400/15 text-violet-300 border-violet-400/30',
    dotColor: '#a78bfa',
    description: 'General utilities, routine lookups, and neutral tools.',
  },
  {
    id: 'unknown',
    label: 'Unknown',
    colorClass: 'text-slate-300',
    barClass: 'bg-slate-400',
    badgeClass: 'bg-slate-400/15 text-slate-300 border-slate-400/30',
    dotColor: '#94a3b8',
    description: 'Uncategorized desktop tools or mixed sessions.',
  },
] as const;

export const VALID_ACTIVITY_CATEGORIES: readonly ActivityCategory[] = [
  'productive',
  'learning',
  'communication',
  'entertainment',
  'neutral',
  'unknown',
];

export const CATEGORY_MAP: Record<ActivityCategory, CategoryMeta> = {
  productive: ACTIVITY_CATEGORIES[0]!,
  learning: ACTIVITY_CATEGORIES[1]!,
  communication: ACTIVITY_CATEGORIES[2]!,
  entertainment: ACTIVITY_CATEGORIES[3]!,
  neutral: ACTIVITY_CATEGORIES[4]!,
  unknown: ACTIVITY_CATEGORIES[5]!,
};

export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) {
    return `${minutes}m`;
  }
  if (minutes === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${minutes}m`;
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) {
    return `${safe}s`;
  }
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours === 0) {
    return seconds > 0 && minutes < 10 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

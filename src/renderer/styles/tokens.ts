import type { MonitoringStatus, PetMood } from '@shared/types';

export const DESIGN_TOKENS = {
  colors: {
    bgCanvas: '#0b0c10',
    bgSurface: '#111319',
    bgElevated: '#161922',
    bgInteractive: '#1c202b',
    borderSubtle: 'rgba(255, 255, 255, 0.08)',
    borderFocus: 'rgba(249, 115, 22, 0.5)',
    accentPrimary: '#f97316',
    accentSoft: '#fb923c',
  },
  radii: {
    card: '1rem',
    control: '0.75rem',
    pill: '9999px',
  },
} as const;

export const MONITORING_STATUS_META: Record<
  MonitoringStatus,
  {
    label: string;
    description: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  active: {
    label: 'Active',
    description: 'Local Windows foreground & idle monitoring is running.',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
  paused: {
    label: 'Paused',
    description: 'Monitoring is paused. No activity is being recorded.',
    badgeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-200',
    dotClass: 'bg-amber-400',
  },
  starting: {
    label: 'Starting',
    description: 'Initializing SQLite storage and Windows activity monitor.',
    badgeClass: 'border-sky-500/35 bg-sky-500/15 text-sky-200',
    dotClass: 'bg-sky-400 animate-pulse',
  },
  recovering: {
    label: 'Recovering',
    description: 'Recovering session state and restarting monitor safely.',
    badgeClass: 'border-orange-500/35 bg-orange-500/15 text-orange-200',
    dotClass: 'bg-orange-400 animate-pulse',
  },
  unavailable: {
    label: 'Unavailable',
    description: 'Native Windows monitor sidecar is unavailable in this environment.',
    badgeClass: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
    dotClass: 'bg-slate-400',
  },
  error: {
    label: 'Error',
    description: 'Monitor encountered an error; check diagnostics in Settings.',
    badgeClass: 'border-rose-500/35 bg-rose-500/15 text-rose-200',
    dotClass: 'bg-rose-400',
  },
};

export const PET_MOOD_DESCRIPTIONS: Record<PetMood, string> = {
  happy: 'Milo is upbeat and glad to see you back!',
  curious: 'Milo is quietly keeping watch beside your active workspace.',
  sleeping: 'Milo is taking a peaceful nap while your desk is idle or locked.',
  concerned: 'Milo noticed monitoring or reporting needs attention—check Settings.',
  celebrating: 'Milo is cheering for your milestone progress today!',
  resting: 'Milo is resting calmly while activity tracking is paused.',
};

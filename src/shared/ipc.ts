import type {
  ActivityDashboardData,
  CompanionAppStateSnapshot,
  NavSection,
  PetMood,
} from './types';

export const IPC_CHANNELS = {
  OPEN_DASHBOARD: 'companion:open-dashboard',
  NAVIGATE_DASHBOARD: 'companion:navigate-dashboard',
  SHOW_PET: 'companion:show-pet',
  HIDE_PET: 'companion:hide-pet',
  SET_PET_VISIBLE: 'companion:set-pet-visible',
  SET_PET_MOOD: 'companion:set-pet-mood',
  MOVE_PET_BY: 'companion:move-pet-by',
  GET_APP_STATE: 'companion:get-app-state',
  DISMISS_INVITATION: 'companion:dismiss-invitation',
  ACCEPT_INVITATION: 'companion:accept-invitation',
  TRIGGER_DEMO_INVITATION: 'companion:trigger-demo-invitation',
  // Phase 1 real monitoring & SQLite channels
  GET_ACTIVITY_DATA: 'companion:get-activity-data',
  PAUSE_TRACKING: 'companion:pause-tracking',
  RESUME_TRACKING: 'companion:resume-tracking',
  SET_TRACKING_ENABLED: 'companion:set-tracking-enabled',
  UPDATE_MONITOR_SETTINGS: 'companion:update-monitor-settings',
  OPEN_PET_CONTEXT_MENU: 'companion:open-pet-context-menu',
  // Main -> Renderer push channels
  APP_STATE_CHANGED: 'companion:app-state-changed',
  DASHBOARD_NAVIGATE_EVENT: 'companion:dashboard-navigate',
  INVITATION_TRIGGERED_EVENT: 'companion:invitation-triggered',
  ACTIVITY_DATA_UPDATED: 'companion:activity-data-updated',
} as const;

export const VALID_NAV_SECTIONS: readonly NavSection[] = [
  'overview',
  'activity',
  'goals',
  'applications',
  'insights',
  'settings',
];

export const VALID_PET_MOODS: readonly PetMood[] = [
  'happy',
  'curious',
  'sleeping',
  'concerned',
  'resting',
];

export interface PetMoveDelta {
  deltaX: number;
  deltaY: number;
}

export interface MonitorSettingsUpdate {
  idleThresholdSeconds?: number;
  pollingIntervalMs?: number;
}

export function isValidNavSection(value: unknown): value is NavSection {
  return typeof value === 'string' && VALID_NAV_SECTIONS.includes(value as NavSection);
}

export function isValidPetMood(value: unknown): value is PetMood {
  return typeof value === 'string' && VALID_PET_MOODS.includes(value as PetMood);
}

export function isValidBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export function isValidPetMoveDelta(value: unknown): value is PetMoveDelta {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.deltaX === 'number' &&
    typeof candidate.deltaY === 'number' &&
    Number.isFinite(candidate.deltaX) &&
    Number.isFinite(candidate.deltaY) &&
    Math.abs(candidate.deltaX) <= 2000 &&
    Math.abs(candidate.deltaY) <= 2000
  );
}

export function isValidMonitorSettingsUpdate(
  value: unknown
): value is MonitorSettingsUpdate {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  if (keys.length === 0) {
    return false;
  }
  for (const key of keys) {
    if (key !== 'idleThresholdSeconds' && key !== 'pollingIntervalMs') {
      return false;
    }
  }
  if (candidate.idleThresholdSeconds !== undefined) {
    if (
      typeof candidate.idleThresholdSeconds !== 'number' ||
      !Number.isFinite(candidate.idleThresholdSeconds) ||
      candidate.idleThresholdSeconds < 10 ||
      candidate.idleThresholdSeconds > 3600
    ) {
      return false;
    }
  }
  if (candidate.pollingIntervalMs !== undefined) {
    if (
      typeof candidate.pollingIntervalMs !== 'number' ||
      !Number.isFinite(candidate.pollingIntervalMs) ||
      candidate.pollingIntervalMs < 250 ||
      candidate.pollingIntervalMs > 10000
    ) {
      return false;
    }
  }
  return true;
}

export interface CompanionBridgeApi {
  openDashboard: (section?: NavSection) => Promise<CompanionAppStateSnapshot>;
  navigateDashboard: (section: NavSection) => Promise<CompanionAppStateSnapshot>;
  showPet: () => Promise<CompanionAppStateSnapshot>;
  hidePet: () => Promise<CompanionAppStateSnapshot>;
  setPetVisible: (visible: boolean) => Promise<CompanionAppStateSnapshot>;
  setPetMood: (mood: PetMood) => Promise<CompanionAppStateSnapshot>;
  movePetBy: (delta: PetMoveDelta) => Promise<{ x: number; y: number } | null>;
  getAppState: () => Promise<CompanionAppStateSnapshot>;
  dismissInvitation: () => Promise<CompanionAppStateSnapshot>;
  acceptInvitation: () => Promise<CompanionAppStateSnapshot>;
  triggerDemoInvitation: () => Promise<CompanionAppStateSnapshot>;
  getActivityData: () => Promise<ActivityDashboardData>;
  pauseTracking: () => Promise<ActivityDashboardData>;
  resumeTracking: () => Promise<ActivityDashboardData>;
  setTrackingEnabled: (enabled: boolean) => Promise<ActivityDashboardData>;
  updateMonitorSettings: (
    update: MonitorSettingsUpdate
  ) => Promise<ActivityDashboardData>;
  openPetContextMenu: () => Promise<void>;
  onAppStateChanged: (
    listener: (snapshot: CompanionAppStateSnapshot) => void
  ) => () => void;
  onDashboardNavigate: (listener: (section: NavSection) => void) => () => void;
  onInvitationTriggered: (listener: () => void) => () => void;
  onActivityDataUpdated: (
    listener: (data: ActivityDashboardData) => void
  ) => () => void;
}

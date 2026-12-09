export type NavSection =
  | 'overview'
  | 'activity'
  | 'goals'
  | 'applications'
  | 'insights'
  | 'settings';

export type ActivityCategory =
  | 'productive'
  | 'learning'
  | 'entertainment'
  | 'communication'
  | 'unknown';

export type PetMood =
  | 'happy'
  | 'curious'
  | 'sleeping'
  | 'concerned'
  | 'resting';

export type MonitoringStatus =
  | 'active'
  | 'paused'
  | 'starting'
  | 'unavailable'
  | 'recovering'
  | 'error';

export type SessionType = 'active' | 'idle' | 'locked' | 'unknown';

export type SessionEndReason =
  | 'application_changed'
  | 'idle_threshold'
  | 'workstation_locked'
  | 'system_suspend'
  | 'tracking_paused'
  | 'application_shutdown'
  | 'recovery'
  | 'unknown';

export interface PersistedActivitySession {
  id: string;
  applicationId: string;
  applicationName: string;
  processId: number | null;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  sessionType: SessionType;
  endReason: SessionEndReason | null;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedApplicationSummary {
  id: string;
  executableName: string;
  displayName: string;
  totalActiveSeconds: number;
  sessionsCount: number;
  lastUsedAt: string | null;
}

export interface PersistedUserSettings {
  id: number;
  trackingEnabled: boolean;
  idleThresholdSeconds: number;
  pollingIntervalMs: number;
  petVisible: boolean;
  petX: number | null;
  petY: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CurrentForegroundSummary {
  applicationId: string;
  displayName: string;
  executableName: string;
  processId: number | null;
  startedAt: string;
}

export interface TodayActivitySummary {
  activeSeconds: number;
  idleSeconds: number;
  lockedSeconds: number;
  unknownSeconds: number;
  sessionsCount: number;
}

export interface ActivityDashboardData {
  loading?: boolean;
  monitoringStatus: MonitoringStatus;
  monitoringError: string | null;
  databaseError: string | null;
  currentApplication: CurrentForegroundSummary | null;
  todaySummary: TodayActivitySummary;
  applications: PersistedApplicationSummary[];
  recentSessions: PersistedActivitySession[];
  settings: PersistedUserSettings;
  petMood: PetMood;
}

export interface GoalItem {
  id: string;
  title: string;
  targetMinutes: number;
  completedMinutes: number;
  completed: boolean;
  category: ActivityCategory;
  notes?: string;
}

export interface MockApplication {
  id: string;
  name: string;
  executable: string;
  category: ActivityCategory;
  minutesToday: number;
  sessionsCount: number;
  description: string;
  isDemo: true;
}

export interface ActivitySession {
  id: string;
  appId: string;
  appName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  focusNote: string;
  isDemo: true;
}

export interface HourlyActivityPoint {
  hourLabel: string;
  hour24: number;
  productiveMinutes: number;
  learningMinutes: number;
  entertainmentMinutes: number;
  communicationMinutes: number;
  unknownMinutes: number;
  idleMinutes: number;
}

export interface PetObservation {
  id: string;
  mood: PetMood;
  timestamp: string;
  message: string;
  isDemo: true;
}

export interface DailyInsight {
  summary: string;
  positives: string[];
  improvements: string[];
  suggestedActions: string[];
  generatedLabel: string;
  isDemo: true;
}

export interface DemoSettings {
  launchOnStartupDemo: boolean;
  petVisible: boolean;
  petMoodPreference: PetMood | 'auto';
  eveningReminderDemo: boolean;
  reminderTimeLabel: string;
  privacyPauseDemo: boolean;
  privacyIgnorePrivateWindowsDemo: boolean;
  privacyLocalOnlyDemo: boolean;
  compactDensity: boolean;
  accentIntensity: 'warm' | 'soft';
}

export interface NotificationInvitationState {
  visible: boolean;
  dismissedForSession: boolean;
  title: string;
  message: string;
}

export interface CompanionAppStateSnapshot {
  petVisible: boolean;
  petMood: PetMood;
  invitationDismissed: boolean;
  activeSection: NavSection;
  monitoringStatus: MonitoringStatus;
  trackingEnabled: boolean;
  monitoringError: string | null;
}

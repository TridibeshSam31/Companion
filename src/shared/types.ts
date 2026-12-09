export type NavSection =
  | 'overview'
  | 'activity'
  | 'websites'
  | 'goals'
  | 'applications'
  | 'insights'
  | 'settings';

export type ActivityCategory =
  | 'productive'
  | 'learning'
  | 'entertainment'
  | 'communication'
  | 'neutral'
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

export type BrowserConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'paused'
  | 'unavailable';

export type SessionType = 'active' | 'idle' | 'locked' | 'unknown';

export type SessionEndReason =
  | 'application_changed'
  | 'domain_changed'
  | 'idle_threshold'
  | 'workstation_locked'
  | 'system_suspend'
  | 'tracking_paused'
  | 'browser_focus_lost'
  | 'browser_disconnected'
  | 'domain_excluded'
  | 'application_shutdown'
  | 'recovery'
  | 'unknown';

export type ClassificationSource =
  | 'user_override'
  | 'user_rule'
  | 'default_rule'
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

export interface BrowserSessionRecord {
  id: string;
  browserName: string;
  domain: string;
  parentActivitySessionId: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  endReason: SessionEndReason | null;
  createdAt: string;
}

export interface DomainRule {
  id: string;
  domainPattern: string;
  displayName: string;
  category: ActivityCategory;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BrowserConnectionRecord {
  id: string;
  browserName: string;
  connectionStatus: BrowserConnectionStatus;
  connectedAt: string;
  disconnectedAt: string | null;
}

export interface ActivityClassification {
  id: string;
  targetType: 'domain' | 'application';
  targetIdentifier: string;
  category: ActivityCategory;
  confidence: number;
  classificationSource: ClassificationSource;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedApplicationSummary {
  id: string;
  executableName: string;
  displayName: string;
  category: ActivityCategory;
  classificationSource: ClassificationSource;
  totalActiveSeconds: number;
  sessionsCount: number;
  lastUsedAt: string | null;
  associatedGoalId: string | null;
  associatedGoalTitle: string | null;
}

export interface WebsiteSummary {
  domain: string;
  displayName: string;
  category: ActivityCategory;
  classificationSource: ClassificationSource;
  isExcluded: boolean;
  totalSeconds: number;
  sessionsCount: number;
  lastVisitedAt: string | null;
  associatedGoalId: string | null;
  associatedGoalTitle: string | null;
}

export interface CategoryBreakdownTotals {
  productive: number;
  learning: number;
  communication: number;
  entertainment: number;
  neutral: number;
  unknown: number;
}

export interface PersistedUserSettings {
  id: number;
  trackingEnabled: boolean;
  browserTrackingEnabled: boolean;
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

export interface ActiveBrowserDomainSummary {
  browserName: string;
  domain: string;
  startedAt: string;
}

export interface TodayActivitySummary {
  activeSeconds: number;
  browserActiveSeconds: number;
  idleSeconds: number;
  lockedSeconds: number;
  unknownSeconds: number;
  sessionsCount: number;
}

export interface PersistedGoalItem {
  id: string;
  title: string;
  targetMinutes: number;
  completed: boolean;
  category: ActivityCategory;
  notes?: string;
  mappedApplications: string[];
  mappedDomains: string[];
  trackedSecondsToday: number;
  createdAt: string;
  updatedAt: string;
}

export type ActivityDatePreset = 'today' | 'yesterday' | 'last7days' | 'custom';

export interface ActivityFilterOptions {
  datePreset: ActivityDatePreset;
  startDate?: string;
  endDate?: string;
  category?: ActivityCategory | 'all';
  applicationId?: string | 'all';
  domain?: string | 'all';
}

export interface ActivityDashboardData {
  loading?: boolean;
  monitoringStatus: MonitoringStatus;
  monitoringError: string | null;
  databaseError: string | null;
  browserTrackingEnabled: boolean;
  browserConnectionStatus: BrowserConnectionStatus;
  nativeHostManifestRegistered?: boolean;
  currentApplication: CurrentForegroundSummary | null;
  activeBrowserDomain: ActiveBrowserDomainSummary | null;
  todaySummary: TodayActivitySummary;
  categoryTotalsSeconds: CategoryBreakdownTotals;
  applications: PersistedApplicationSummary[];
  websites: WebsiteSummary[];
  recentSessions: PersistedActivitySession[];
  browserSessionsByParent: Record<string, BrowserSessionRecord[]>;
  domainRules: DomainRule[];
  classifications: ActivityClassification[];
  goals: PersistedGoalItem[];
  excludedDomains: string[];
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
  browserTrackingEnabled: boolean;
  browserConnectionStatus: BrowserConnectionStatus;
  monitoringError: string | null;
}

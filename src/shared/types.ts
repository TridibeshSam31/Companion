export type NavSection =
  | 'overview'
  | 'activity'
  | 'websites'
  | 'goals'
  | 'applications'
  | 'review'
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
  | 'celebrating'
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

export interface CatSoundSettings {
  catVoiceEnabled: boolean;
  soundEffectsEnabled: boolean;
  voiceVolume: number;
  soundEffectsVolume: number;
  muteAll: boolean;
  startupGreetingEnabled: boolean;
  greetingCooldownMinutes: number;
  notificationDurationSeconds: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export const DEFAULT_CAT_SOUND_SETTINGS: CatSoundSettings = {
  catVoiceEnabled: true,
  soundEffectsEnabled: true,
  voiceVolume: 0.7,
  soundEffectsVolume: 0.6,
  muteAll: false,
  startupGreetingEnabled: true,
  greetingCooldownMinutes: 240,
  notificationDurationSeconds: 15,
  quietHoursEnabled: false,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',
};

export interface PersistedUserSettings extends Partial<CatSoundSettings> {
  id: number;
  trackingEnabled: boolean;
  browserTrackingEnabled: boolean;
  idleThresholdSeconds: number;
  pollingIntervalMs: number;
  petVisible: boolean;
  petX: number | null;
  petY: number | null;
  reviewTimeLocal: string;
  lastDismissedReviewDate: string | null;
  lastGreetingAt?: string | null;
  lastAppLaunchAt?: string | null;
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

export type TrackingCompleteness = 'none' | 'disabled' | 'partial' | 'complete';

export type RecommendationStatus =
  | 'pending'
  | 'accepted'
  | 'completed'
  | 'dismissed'
  | 'ignored';

export type AiProviderKind = 'none' | 'openai';

export type ReportGenerationStatus =
  | 'pending'
  | 'deterministic_only'
  | 'ai_enriched'
  | 'ai_failed';

export interface DailyGoalProgressSummary {
  goalId: string;
  title: string;
  category: ActivityCategory;
  targetMinutes: number;
  actualMinutes: number;
  completionPercent: number;
  remainingMinutes: number;
  contributingSessions: number;
  deltaFromPreviousDayMinutes: number | null;
}

export interface DailyAppMetric {
  applicationId: string;
  displayName: string;
  executableName: string;
  category: ActivityCategory;
  activeMinutes: number;
  sessionsCount: number;
}

export interface DailyDomainMetric {
  domain: string;
  displayName: string;
  category: ActivityCategory;
  activeMinutes: number;
  sessionsCount: number;
}

export interface DailyHabitMetrics {
  applicationSwitches: number;
  longestActiveSessionMinutes: number;
  idlePeriodsCount: number;
  browserActiveMinutes: number;
  learningDistributionByBlock: {
    morning: number;
    afternoon: number;
    evening: number;
    night: number;
  };
  entertainmentDistributionByBlock: {
    morning: number;
    afternoon: number;
    evening: number;
    night: number;
  };
}

export interface DailyReportComparison {
  previousReportDate: string | null;
  activeMinutesDelta: number | null;
  learningMinutesDelta: number | null;
  productiveMinutesDelta: number | null;
  entertainmentMinutesDelta: number | null;
  idleMinutesDelta: number | null;
}

export interface DailyReportMetrics {
  reportDate: string;
  timezone: string;
  trackingCompleteness: TrackingCompleteness;
  totalTrackedMinutes: number;
  activeMinutes: number;
  idleMinutes: number;
  lockedMinutes: number;
  browserActiveMinutes: number;
  categoriesMinutes: CategoryBreakdownTotals;
  goals: DailyGoalProgressSummary[];
  topApplications: DailyAppMetric[];
  topBrowsers: DailyAppMetric[];
  topDomains: DailyDomainMetric[];
  habits: DailyHabitMetrics;
  comparisonWithPreviousDay: DailyReportComparison;
}

export interface InsightHighlight {
  title: string;
  description: string;
  evidenceMetric: string;
}

export interface InsightImprovement {
  title: string;
  description: string;
  suggestion: string;
}

export interface TomorrowSuggestion {
  title: string;
  action: string;
  reason: string;
}

export interface AiStructuredInsights {
  summary: string;
  highlights: InsightHighlight[];
  improvements: InsightImprovement[];
  tomorrowSuggestions: TomorrowSuggestion[];
}

export interface ReportRecommendation {
  id: string;
  reportId: string;
  title: string;
  description: string;
  action: string;
  status: RecommendationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DailyReport {
  id: string;
  reportDate: string;
  timezone: string;
  generationStatus: ReportGenerationStatus;
  generatedAt: string;
  activeMinutes: number;
  idleMinutes: number;
  lockedMinutes: number;
  productiveMinutes: number;
  learningMinutes: number;
  entertainmentMinutes: number;
  communicationMinutes: number;
  neutralMinutes: number;
  unknownMinutes: number;
  goalCompletionSummary: DailyGoalProgressSummary[];
  metrics: DailyReportMetrics;
  aiSummary: string | null;
  aiInsights: AiStructuredInsights | null;
  aiProvider: string | null;
  aiModel: string | null;
  aiError: string | null;
  isMissedRecovery: boolean;
  recommendations: ReportRecommendation[];
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyDailyPoint {
  reportDate: string;
  activeMinutes: number;
  learningMinutes: number;
  productiveMinutes: number;
  entertainmentMinutes: number;
  trackingCompleteness: TrackingCompleteness;
}

export interface WeeklyMetrics {
  weekStartDate: string;
  weekEndDate: string;
  timezone: string;
  daysWithData: number;
  completeDays: number;
  partialDays: number;
  disabledDays: number;
  missingDays: number;
  hasSufficientTrendData: boolean;
  totalActiveMinutes: number;
  averageDailyActiveMinutes: number;
  learningMinutes: number;
  productiveMinutes: number;
  entertainmentMinutes: number;
  communicationMinutes: number;
  neutralMinutes: number;
  unknownMinutes: number;
  goalCompletionRatePercent: number;
  topApplications: DailyAppMetric[];
  topDomains: DailyDomainMetric[];
  dailyBreakdown: WeeklyDailyPoint[];
  previousWeekActiveMinutesDelta: number | null;
  previousWeekLearningMinutesDelta: number | null;
}

export interface WeeklyReport {
  id: string;
  weekStartDate: string;
  weekEndDate: string;
  timezone: string;
  metrics: WeeklyMetrics;
  aiSummary: string | null;
  aiInsights: AiStructuredInsights | null;
  generatedAt: string;
}

export interface AiSettings {
  id: number;
  provider: AiProviderKind;
  model: string;
  enabled: boolean;
  consentGiven: boolean;
  consentUpdatedAt: string | null;
  hasApiKey: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiSettingsUpdateInput {
  provider?: AiProviderKind;
  model?: string;
  enabled?: boolean;
  consentGiven?: boolean;
}

export interface InsightsTrendFilter {
  preset: 'today' | 'yesterday' | 'last7days' | 'last30days' | 'custom';
  startDate?: string;
  endDate?: string;
}

export type CatAnimationState =
  | 'idle'
  | 'noticing'
  | 'greeting'
  | 'talking'
  | 'curious'
  | 'happy'
  | 'celebrating'
  | 'sleeping'
  | 'concerned'
  | 'notification';

export type CatBubbleSide = 'left' | 'right' | 'top';

export type CatNotificationType =
  | 'startup_greeting'
  | 'daily_review'
  | 'goal_completed'
  | 'milestone'
  | 'activity_insight'
  | 'tracking_paused'
  | 'weekly_review';

export type CatSoundEffect =
  | 'notification_chime'
  | 'button_click'
  | 'celebration'
  | 'soft_idle'
  | 'none';

export interface CatNotificationAction {
  id: string;
  label: string;
  kind: 'primary' | 'secondary' | 'dismiss';
  targetSection?: NavSection;
}

export interface CatNotification {
  id: string;
  dedupeKey: string;
  type: CatNotificationType;
  title: string;
  message: string;
  priority: 'low' | 'normal' | 'high';
  createdAt: string;
  expiresAt: string | null;
  actions: CatNotificationAction[];
  voiceText: string | null;
  soundEffect: CatSoundEffect;
  dismissedAt: string | null;
  soundPlayedAt?: string | null;
}

export interface CatAudioCommand {
  command: 'play_notification' | 'play_sfx' | 'speak_text' | 'stop';
  notificationId?: string;
  soundEffect?: CatSoundEffect;
  voiceText?: string;
}

export interface CatSpeechLifecycleEvent {
  phase: 'start' | 'boundary' | 'end' | 'error';
  speechId?: string;
  charIndex?: number;
  charLength?: number;
}

export interface CompanionAppStateSnapshot {
  petVisible: boolean;
  petMood: PetMood;
  catAnimationState?: CatAnimationState;
  petMessage?: string | null;
  invitationDismissed: boolean;
  pendingReviewDate?: string | null;
  dailyReviewAvailable?: boolean;
  activeNotification?: CatNotification | null;
  bubbleSide?: CatBubbleSide;
  soundSettings?: CatSoundSettings;
  suppressLoudAudio?: boolean;
  speechPulse?: number;
  activeSection: NavSection;
  monitoringStatus: MonitoringStatus;
  trackingEnabled: boolean;
  browserTrackingEnabled: boolean;
  browserConnectionStatus: BrowserConnectionStatus;
  monitoringError: string | null;
}

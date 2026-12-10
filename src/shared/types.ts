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

export type CatVoiceId =
  | 'af_heart'
  | 'af_bella'
  | 'af_nicole'
  | 'af_sarah'
  | 'bf_emma'
  | 'sapi_fallback';

export interface CatVoiceOption {
  id: CatVoiceId;
  label: string;
  description: string;
  engine: 'kokoro_neural' | 'sapi_fallback';
  license: string;
}

export const CAT_VOICE_OPTIONS: readonly CatVoiceOption[] = [
  {
    id: 'af_heart',
    label: 'Heart — Warm & Expressive',
    description: 'Soft, warm feminine neural voice (Kokoro-82M default).',
    engine: 'kokoro_neural',
    license: 'Apache-2.0',
  },
  {
    id: 'af_bella',
    label: 'Bella — Playful & Gentle',
    description: 'Bright, friendly conversational neural voice (Kokoro-82M).',
    engine: 'kokoro_neural',
    license: 'Apache-2.0',
  },
  {
    id: 'af_nicole',
    label: 'Nicole — Calm & Cozy',
    description: 'Quiet late-evening study companion neural voice (Kokoro-82M).',
    engine: 'kokoro_neural',
    license: 'Apache-2.0',
  },
  {
    id: 'af_sarah',
    label: 'Sarah — Clear & Friendly',
    description: 'Smooth everyday conversational neural voice (Kokoro-82M).',
    engine: 'kokoro_neural',
    license: 'Apache-2.0',
  },
  {
    id: 'bf_emma',
    label: 'Emma — Soft British',
    description: 'Gentle British English feminine neural voice (Kokoro-82M).',
    engine: 'kokoro_neural',
    license: 'Apache-2.0',
  },
  {
    id: 'sapi_fallback',
    label: 'Windows SAPI5 — System Fallback',
    description: 'Zero-model local OS speech synthesizer fallback.',
    engine: 'sapi_fallback',
    license: 'Windows OS',
  },
] as const;

export const VOICE_AUDITION_SENTENCE =
  "Hey! It's great to see you. Let's make steady, calm progress on your goals today.";

export interface CatSoundSettings {
  catVoiceEnabled: boolean;
  soundEffectsEnabled: boolean;
  voiceVolume: number;
  soundEffectsVolume: number;
  voiceId: CatVoiceId;
  voiceSpeed: number;
  muteAll: boolean;
  startupGreetingEnabled: boolean;
  returnGreetingEnabled: boolean;
  greetingCooldownMinutes: number;
  responseCooldownSeconds: number;
  inactivityReturnMinutes: number;
  notificationDurationSeconds: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export const DEFAULT_CAT_SOUND_SETTINGS: CatSoundSettings = {
  catVoiceEnabled: true,
  soundEffectsEnabled: true,
  voiceVolume: 0.75,
  soundEffectsVolume: 0.6,
  voiceId: 'af_heart',
  voiceSpeed: 1.0,
  muteAll: false,
  startupGreetingEnabled: true,
  returnGreetingEnabled: false,
  greetingCooldownMinutes: 240,
  responseCooldownSeconds: 45,
  inactivityReturnMinutes: 15,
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
  lastSpokenResponseAt?: string | null;
  onboardingCompleted?: boolean;
  crashReportingOptIn?: boolean;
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

export type SpeechTriggerReason =
  | 'genuine_application_launch'
  | 'explicitly_requested_voice_preview'
  | 'user_initiated_interaction'
  | 'genuine_daily_review_notification'
  | 'meaningful_goal_milestone'
  | 'explicitly_configured_return_greeting';

export type SpeechPriority = 'low' | 'normal' | 'high' | 'critical';

export interface SpeechRequest {
  requestId: string;
  triggerReason: SpeechTriggerReason;
  createdAt: string;
  expiresAt: string;
  priority: SpeechPriority;
  lifecycleGenerationId: number;
  message: string;
  notificationId?: string;
}

export interface SpeechRejectedRecord {
  requestId: string;
  triggerReason: string;
  reason: string;
  lifecycleGenerationId: number;
  timestamp: string;
}

export interface SpeechSpokenRecord {
  requestId: string;
  triggerReason: SpeechTriggerReason;
  messagePreview: string;
  provider: 'kokoro_neural' | 'sapi_fallback' | 'browser_fallback' | 'none';
  lifecycleGenerationId: number;
  startedAt: string;
  completedAt: string | null;
}

export interface SpeechDiagnosticLogEntry {
  id: string;
  timestamp: string;
  event:
    | 'request_created'
    | 'request_accepted'
    | 'request_rejected'
    | 'provider_selected'
    | 'playback_started'
    | 'playback_completed'
    | 'playback_cancelled'
    | 'playback_failed'
    | 'duplicate_detected'
    | 'listener_changed'
    | 'shutdown_cleanup';
  triggerReason?: string;
  requestId?: string;
  reason?: string;
  provider?: string;
  lifecycleGenerationId: number;
}

export interface SpeechDiagnosticsSnapshot {
  isDev: boolean;
  electronInstanceCount: number;
  lifecycleState: 'initializing' | 'ready' | 'shutting_down' | 'stopped';
  lifecycleGenerationId: number;
  activeVoiceProvider: 'kokoro_neural' | 'sapi_fallback' | 'browser_fallback' | 'warming';
  activeRequestId: string | null;
  activeTriggerReason: SpeechTriggerReason | null;
  pendingQueueCount: number;
  registeredListenerCount: number;
  lastSpokenRequest: SpeechSpokenRecord | null;
  lastRejectedRequest: SpeechRejectedRecord | null;
  recentEvents: SpeechDiagnosticLogEntry[];
}

export interface CatAudioCommand {
  command: 'play_notification' | 'play_sfx' | 'speak_text' | 'stop' | 'play_wav_speech';
  notificationId?: string;
  speechId?: string;
  speechRequest?: SpeechRequest;
  lifecycleGenerationId?: number;
  soundEffect?: CatSoundEffect;
  voiceText?: string;
  wavDataUrl?: string;
  durationMs?: number;
  envelope?: number[];
}

export interface CatSpeechLifecycleEvent {
  phase: 'start' | 'boundary' | 'end' | 'error';
  speechId?: string;
  charIndex?: number;
  charLength?: number;
}

/** Renderer-confirmed result for a neural WAV playback request. */
export interface SpeechPlaybackReport {
  requestId: string;
  lifecycleGenerationId: number;
  phase: 'started' | 'completed' | 'failed';
  reason?: string;
}

export interface TrackingDiagnosticEvent {
  id: string;
  timestamp: string;
  kind:
    | 'monitor_lifecycle'
    | 'foreground_transition'
    | 'process_identity'
    | 'session_lifecycle'
    | 'state_transition'
    | 'sqlite_persist'
    | 'heartbeat';
  summary: string;
  detail?: string;
}

export interface TrackingDiagnosticsSnapshot {
  isDev: boolean;
  monitoringStatus: MonitoringStatus;
  activeSessionId: string | null;
  activeApplicationId: string | null;
  activeApplicationName: string | null;
  currentSessionSeconds: number;
  lastHeartbeatAt: string | null;
  lastPersistAt: string | null;
  lastPersistError: string | null;
  recentEvents: TrackingDiagnosticEvent[];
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
  voiceEngineActive?: 'kokoro_neural' | 'sapi_fallback' | 'browser_fallback' | 'warming';
  activeSection: NavSection;
  monitoringStatus: MonitoringStatus;
  trackingEnabled: boolean;
  browserTrackingEnabled: boolean;
  browserConnectionStatus: BrowserConnectionStatus;
  monitoringError: string | null;
}

export interface OnboardingCompletionInput {
  trackingEnabled?: boolean;
  browserTrackingEnabled?: boolean;
  crashReportingOptIn?: boolean;
}

export interface AppReleaseMetadata {
  version: string;
  isPackaged: boolean;
  userDataDir: string;
  databasePath: string;
  extensionResourcePath: string;
  extensionPackagePath: string | null;
  nativeHostBinaryPath: string;
}

export type UpdateStatusState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not_available'
  | 'downloading'
  | 'downloaded'
  | 'unconfigured'
  | 'error';

export interface AppUpdateStatus {
  status: UpdateStatusState;
  currentVersion: string;
  availableVersion: string | null;
  releaseDate: string | null;
  progressPercent: number | null;
  downloadedVersion: string | null;
  message: string;
  isConfigured: boolean;
  feedUrl: string | null;
  lastCheckedAt: string | null;
}

export interface DiagnosticErrorEntry {
  timestamp: string;
  source: string;
  message: string;
}

export interface SanitizedDiagnosticBundle {
  exportedAt: string;
  appVersion: string;
  osPlatform: string;
  osRelease: string;
  osArch: string;
  electronVersion: string;
  nodeVersion: string;
  isPackaged: boolean;
  monitoringStatus: MonitoringStatus;
  databaseStatus: {
    initialized: boolean;
    lastPersistAt: string | null;
    lastPersistError: string | null;
  };
  sidecarStatus: MonitoringStatus;
  extensionStatus: BrowserConnectionStatus;
  lastHeartbeatAt: string | null;
  updateStatus: AppUpdateStatus;
  crashReportingOptIn: boolean;
  recentErrors: DiagnosticErrorEntry[];
  recentLogLines: string[];
}

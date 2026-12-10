import type {
  ActivityCategory,
  ActivityDashboardData,
  ActivityFilterOptions,
  AiSettings,
  AiSettingsUpdateInput,
  AppReleaseMetadata,
  AppUpdateStatus,
  CatAudioCommand,
  CatNotification,
  CatNotificationType,
  CatSoundEffect,
  CatSoundSettings,
  CatSpeechLifecycleEvent,
  CatVoiceId,
  CompanionAppStateSnapshot,
  DailyReport,
  InsightsTrendFilter,
  NavSection,
  OnboardingCompletionInput,
  PetMood,
  RecommendationStatus,
  ReportRecommendation,
  SanitizedDiagnosticBundle,
  SpeechDiagnosticsSnapshot,
  SpeechPlaybackReport,
  SpeechTriggerReason,
  TrackingDiagnosticsSnapshot,
  WeeklyReport,
} from './types';
import { CAT_VOICE_OPTIONS } from './types';
import { VALID_ACTIVITY_CATEGORIES } from './categories';
import { isValidNormalizedDomain } from './domain';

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
  // Phase 2 browser tracking, classification, rules, and goal mapping channels
  SET_BROWSER_TRACKING_ENABLED: 'companion:set-browser-tracking-enabled',
  CLEAR_BROWSER_HISTORY: 'companion:clear-browser-history',
  SET_CLASSIFICATION: 'companion:set-classification',
  RESET_CLASSIFICATION: 'companion:reset-classification',
  UPSERT_DOMAIN_RULE: 'companion:upsert-domain-rule',
  DELETE_DOMAIN_RULE: 'companion:delete-domain-rule',
  CREATE_GOAL: 'companion:create-goal',
  UPDATE_GOAL: 'companion:update-goal',
  DELETE_GOAL: 'companion:delete-goal',
  SET_GOAL_MAPPINGS: 'companion:set-goal-mappings',
  REGISTER_NATIVE_HOST: 'companion:register-native-host',
  // Phase 3 Daily Review, Insights, Recommendations & AI Settings channels
  GENERATE_DAILY_REPORT: 'companion:generate-daily-report',
  GET_DAILY_REPORTS: 'companion:get-daily-reports',
  GET_DAILY_REPORT: 'companion:get-daily-report',
  GENERATE_WEEKLY_REPORT: 'companion:generate-weekly-report',
  GET_WEEKLY_REPORTS: 'companion:get-weekly-reports',
  UPDATE_RECOMMENDATION_STATUS: 'companion:update-recommendation-status',
  GET_AI_SETTINGS: 'companion:get-ai-settings',
  UPDATE_AI_SETTINGS: 'companion:update-ai-settings',
  SET_AI_API_KEY: 'companion:set-ai-api-key',
  CLEAR_AI_API_KEY: 'companion:clear-ai-api-key',
  DELETE_AI_REPORTS: 'companion:delete-ai-reports',
  UPDATE_REVIEW_TIME: 'companion:update-review-time',
  // Cat Notification & Sound System channels
  ACT_ON_NOTIFICATION: 'companion:act-on-notification',
  DISMISS_CAT_NOTIFICATION: 'companion:dismiss-cat-notification',
  TRIGGER_CAT_NOTIFICATION: 'companion:trigger-cat-notification',
  UPDATE_CAT_SOUND_SETTINGS: 'companion:update-cat-sound-settings',
  TEST_CAT_VOICE: 'companion:test-cat-voice',
  TEST_NOTIFICATION_SOUND: 'companion:test-notification-sound',
  REPORT_CAT_TALKING_STATE: 'companion:report-cat-talking-state',
  REPORT_CAT_SPEECH_PLAYBACK: 'companion:report-cat-speech-playback',
  SPEAK_OFFLINE_FALLBACK: 'companion:speak-offline-fallback',
  STOP_OFFLINE_SPEECH: 'companion:stop-offline-speech',
  NOTIFY_PET_READY: 'companion:notify-pet-ready',
  CAT_INTERACTED: 'companion:cat-interacted',
  PREVIEW_STARTUP_GREETING: 'companion:preview-startup-greeting',
  AUDITION_CAT_VOICE: 'companion:audition-cat-voice',
  GET_TRACKING_DIAGNOSTICS: 'companion:get-tracking-diagnostics',
  GET_SPEECH_DIAGNOSTICS: 'companion:get-speech-diagnostics',
  // Phase 4 onboarding, release, updates & diagnostics
  COMPLETE_ONBOARDING: 'companion:complete-onboarding',
  SET_CRASH_REPORTING_OPT_IN: 'companion:set-crash-reporting-opt-in',
  GET_RELEASE_METADATA: 'companion:get-release-metadata',
  OPEN_EXTENSION_FOLDER: 'companion:open-extension-folder',
  GET_UPDATE_STATUS: 'companion:get-update-status',
  CHECK_FOR_UPDATES: 'companion:check-for-updates',
  DOWNLOAD_UPDATE: 'companion:download-update',
  INSTALL_UPDATE: 'companion:install-update',
  GET_DIAGNOSTICS_BUNDLE: 'companion:get-diagnostics-bundle',
  EXPORT_DIAGNOSTICS: 'companion:export-diagnostics',
  // Main -> Renderer push channels
  APP_STATE_CHANGED: 'companion:app-state-changed',
  DASHBOARD_NAVIGATE_EVENT: 'companion:dashboard-navigate',
  INVITATION_TRIGGERED_EVENT: 'companion:invitation-triggered',
  ACTIVITY_DATA_UPDATED: 'companion:activity-data-updated',
  DAILY_REPORT_UPDATED: 'companion:daily-report-updated',
  CAT_AUDIO_COMMAND: 'companion:cat-audio-command',
  CAT_SPEECH_EVENT: 'companion:cat-speech-event',
  UPDATE_STATUS_CHANGED: 'companion:update-status-changed',
} as const;

export const VALID_NAV_SECTIONS: readonly NavSection[] = [
  'overview',
  'activity',
  'websites',
  'goals',
  'applications',
  'review',
  'insights',
  'settings',
];

export const VALID_PET_MOODS: readonly PetMood[] = [
  'happy',
  'curious',
  'sleeping',
  'concerned',
  'celebrating',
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

export interface ClassificationUpdateInput {
  targetType: 'domain' | 'application';
  targetIdentifier: string;
  category: ActivityCategory;
}

export interface DomainRuleInput {
  domainPattern: string;
  displayName?: string;
  category: ActivityCategory;
  isEnabled: boolean;
}

export interface GoalCreateInput {
  title: string;
  targetMinutes: number;
  category: ActivityCategory;
  notes?: string;
  mappedApplications?: string[];
  mappedDomains?: string[];
}

export interface GoalUpdateInput {
  id: string;
  title?: string;
  targetMinutes?: number;
  completed?: boolean;
  category?: ActivityCategory;
  notes?: string;
}

export interface GoalMappingsUpdateInput {
  goalId: string;
  mappedApplications: string[];
  mappedDomains: string[];
}

export function isValidNavSection(value: unknown): value is NavSection {
  return typeof value === 'string' && VALID_NAV_SECTIONS.includes(value as NavSection);
}

export function isValidPetMood(value: unknown): value is PetMood {
  return typeof value === 'string' && VALID_PET_MOODS.includes(value as PetMood);
}

export function isValidActivityCategory(value: unknown): value is ActivityCategory {
  return (
    typeof value === 'string' &&
    VALID_ACTIVITY_CATEGORIES.includes(value as ActivityCategory)
  );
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

export function isValidClassificationUpdate(
  value: unknown
): value is ClassificationUpdateInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    (candidate.targetType === 'domain' || candidate.targetType === 'application') &&
    typeof candidate.targetIdentifier === 'string' &&
    candidate.targetIdentifier.trim().length > 0 &&
    isValidActivityCategory(candidate.category)
  );
}

export function isValidDomainRuleInput(value: unknown): value is DomainRuleInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.domainPattern !== 'string' || !candidate.domainPattern.trim()) {
    return false;
  }
  const cleaned = candidate.domainPattern.trim().replace(/^\*\./, '');
  if (!isValidNormalizedDomain(cleaned)) {
    return false;
  }
  return (
    (candidate.displayName === undefined || typeof candidate.displayName === 'string') &&
    isValidActivityCategory(candidate.category) &&
    typeof candidate.isEnabled === 'boolean'
  );
}

export function isValidGoalCreateInput(value: unknown): value is GoalCreateInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const c = value as Record<string, unknown>;
  return (
    typeof c.title === 'string' &&
    c.title.trim().length > 0 &&
    typeof c.targetMinutes === 'number' &&
    Number.isFinite(c.targetMinutes) &&
    c.targetMinutes >= 5 &&
    c.targetMinutes <= 720 &&
    isValidActivityCategory(c.category)
  );
}

export function isValidGoalUpdateInput(value: unknown): value is GoalUpdateInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const c = value as Record<string, unknown>;
  if (typeof c.id !== 'string' || !c.id.trim()) {
    return false;
  }
  if (c.title !== undefined && (typeof c.title !== 'string' || !c.title.trim())) {
    return false;
  }
  if (
    c.targetMinutes !== undefined &&
    (typeof c.targetMinutes !== 'number' ||
      !Number.isFinite(c.targetMinutes) ||
      c.targetMinutes < 5 ||
      c.targetMinutes > 720)
  ) {
    return false;
  }
  if (c.completed !== undefined && typeof c.completed !== 'boolean') {
    return false;
  }
  if (c.category !== undefined && !isValidActivityCategory(c.category)) {
    return false;
  }
  return true;
}

export function isValidGoalMappingsUpdate(
  value: unknown
): value is GoalMappingsUpdateInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const c = value as Record<string, unknown>;
  return (
    typeof c.goalId === 'string' &&
    c.goalId.trim().length > 0 &&
    Array.isArray(c.mappedApplications) &&
    c.mappedApplications.every((item) => typeof item === 'string') &&
    Array.isArray(c.mappedDomains) &&
    c.mappedDomains.every((item) => typeof item === 'string')
  );
}

export function isValidActivityFilters(value: unknown): value is ActivityFilterOptions {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const c = value as Record<string, unknown>;
  return (
    c.datePreset === 'today' ||
    c.datePreset === 'yesterday' ||
    c.datePreset === 'last7days' ||
    c.datePreset === 'custom'
  );
}

export function isValidLocalDateString(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isValidReviewTimeLocal(value: unknown): value is string {
  return (
    typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim())
  );
}

export function isValidRecommendationStatus(
  value: unknown
): value is RecommendationStatus {
  return (
    value === 'pending' ||
    value === 'accepted' ||
    value === 'completed' ||
    value === 'dismissed' ||
    value === 'ignored'
  );
}

export function isValidAiSettingsUpdate(
  value: unknown
): value is AiSettingsUpdateInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const c = value as Record<string, unknown>;
  if (c.provider !== undefined && c.provider !== 'none' && c.provider !== 'openai') {
    return false;
  }
  if (c.model !== undefined && (typeof c.model !== 'string' || !c.model.trim())) {
    return false;
  }
  if (c.enabled !== undefined && typeof c.enabled !== 'boolean') {
    return false;
  }
  if (c.consentGiven !== undefined && typeof c.consentGiven !== 'boolean') {
    return false;
  }
  return true;
}

export type CatSoundSettingsUpdate = Partial<CatSoundSettings>;

export const VALID_CAT_NOTIFICATION_TYPES: readonly CatNotificationType[] = [
  'startup_greeting',
  'daily_review',
  'goal_completed',
  'milestone',
  'activity_insight',
  'tracking_paused',
  'weekly_review',
];

export const VALID_CAT_SOUND_EFFECTS: readonly CatSoundEffect[] = [
  'notification_chime',
  'button_click',
  'celebration',
  'soft_idle',
  'none',
];

export const VALID_SPEECH_TRIGGER_REASONS: readonly SpeechTriggerReason[] = [
  'genuine_application_launch',
  'explicitly_requested_voice_preview',
  'user_initiated_interaction',
  'genuine_daily_review_notification',
  'meaningful_goal_milestone',
  'explicitly_configured_return_greeting',
];

export function isValidSpeechTriggerReason(
  value: unknown
): value is SpeechTriggerReason {
  return (
    typeof value === 'string' &&
    VALID_SPEECH_TRIGGER_REASONS.includes(value as SpeechTriggerReason)
  );
}

export function isValidOnboardingInput(
  value: unknown
): value is OnboardingCompletionInput {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const c = value as Record<string, unknown>;
  if (
    c.trackingEnabled !== undefined &&
    typeof c.trackingEnabled !== 'boolean'
  ) {
    return false;
  }
  if (
    c.browserTrackingEnabled !== undefined &&
    typeof c.browserTrackingEnabled !== 'boolean'
  ) {
    return false;
  }
  if (
    c.crashReportingOptIn !== undefined &&
    typeof c.crashReportingOptIn !== 'boolean'
  ) {
    return false;
  }
  return true;
}

export function isValidCatNotificationType(
  value: unknown
): value is CatNotificationType {
  return (
    typeof value === 'string' &&
    VALID_CAT_NOTIFICATION_TYPES.includes(value as CatNotificationType)
  );
}

export function isValidCatSoundEffect(value: unknown): value is CatSoundEffect {
  return (
    typeof value === 'string' &&
    VALID_CAT_SOUND_EFFECTS.includes(value as CatSoundEffect)
  );
}

export function isValidCatVoiceId(value: unknown): value is CatVoiceId {
  return (
    typeof value === 'string' &&
    CAT_VOICE_OPTIONS.some((option) => option.id === value)
  );
}

export function isValidCatSoundSettingsUpdate(
  value: unknown
): value is CatSoundSettingsUpdate {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const c = value as Record<string, unknown>;
  if (c.catVoiceEnabled !== undefined && typeof c.catVoiceEnabled !== 'boolean') {
    return false;
  }
  if (c.voiceId !== undefined && !isValidCatVoiceId(c.voiceId)) {
    return false;
  }
  if (
    c.voiceSpeed !== undefined &&
    (typeof c.voiceSpeed !== 'number' ||
      !Number.isFinite(c.voiceSpeed) ||
      c.voiceSpeed < 0.75 ||
      c.voiceSpeed > 1.35)
  ) {
    return false;
  }
  if (
    c.responseCooldownSeconds !== undefined &&
    (typeof c.responseCooldownSeconds !== 'number' ||
      !Number.isFinite(c.responseCooldownSeconds) ||
      c.responseCooldownSeconds < 0 ||
      c.responseCooldownSeconds > 3600)
  ) {
    return false;
  }
  if (
    c.inactivityReturnMinutes !== undefined &&
    (typeof c.inactivityReturnMinutes !== 'number' ||
      !Number.isFinite(c.inactivityReturnMinutes) ||
      c.inactivityReturnMinutes < 1 ||
      c.inactivityReturnMinutes > 480)
  ) {
    return false;
  }
  if (
    c.soundEffectsEnabled !== undefined &&
    typeof c.soundEffectsEnabled !== 'boolean'
  ) {
    return false;
  }
  if (c.muteAll !== undefined && typeof c.muteAll !== 'boolean') {
    return false;
  }
  if (
    c.startupGreetingEnabled !== undefined &&
    typeof c.startupGreetingEnabled !== 'boolean'
  ) {
    return false;
  }
  if (
    c.returnGreetingEnabled !== undefined &&
    typeof c.returnGreetingEnabled !== 'boolean'
  ) {
    return false;
  }
  if (
    c.greetingCooldownMinutes !== undefined &&
    (typeof c.greetingCooldownMinutes !== 'number' ||
      !Number.isFinite(c.greetingCooldownMinutes) ||
      c.greetingCooldownMinutes < 0 ||
      c.greetingCooldownMinutes > 10080)
  ) {
    return false;
  }
  if (c.quietHoursEnabled !== undefined && typeof c.quietHoursEnabled !== 'boolean') {
    return false;
  }
  if (
    c.voiceVolume !== undefined &&
    (typeof c.voiceVolume !== 'number' ||
      !Number.isFinite(c.voiceVolume) ||
      c.voiceVolume < 0 ||
      c.voiceVolume > 1)
  ) {
    return false;
  }
  if (
    c.soundEffectsVolume !== undefined &&
    (typeof c.soundEffectsVolume !== 'number' ||
      !Number.isFinite(c.soundEffectsVolume) ||
      c.soundEffectsVolume < 0 ||
      c.soundEffectsVolume > 1)
  ) {
    return false;
  }
  if (
    c.notificationDurationSeconds !== undefined &&
    (typeof c.notificationDurationSeconds !== 'number' ||
      !Number.isFinite(c.notificationDurationSeconds) ||
      c.notificationDurationSeconds < 0 ||
      c.notificationDurationSeconds > 300)
  ) {
    return false;
  }
  if (c.quietHoursStart !== undefined && !isValidReviewTimeLocal(c.quietHoursStart)) {
    return false;
  }
  if (c.quietHoursEnd !== undefined && !isValidReviewTimeLocal(c.quietHoursEnd)) {
    return false;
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
  getActivityData: (filters?: ActivityFilterOptions) => Promise<ActivityDashboardData>;
  pauseTracking: () => Promise<ActivityDashboardData>;
  resumeTracking: () => Promise<ActivityDashboardData>;
  setTrackingEnabled: (enabled: boolean) => Promise<ActivityDashboardData>;
  updateMonitorSettings: (
    update: MonitorSettingsUpdate
  ) => Promise<ActivityDashboardData>;
  openPetContextMenu: () => Promise<void>;
  // Phase 2 IPC methods
  setBrowserTrackingEnabled: (enabled: boolean) => Promise<ActivityDashboardData>;
  clearBrowserHistory: () => Promise<ActivityDashboardData>;
  setClassification: (
    input: ClassificationUpdateInput
  ) => Promise<ActivityDashboardData>;
  resetClassification: (
    targetType: 'domain' | 'application',
    targetIdentifier: string
  ) => Promise<ActivityDashboardData>;
  upsertDomainRule: (rule: DomainRuleInput) => Promise<ActivityDashboardData>;
  deleteDomainRule: (domainPattern: string) => Promise<ActivityDashboardData>;
  createGoal: (input: GoalCreateInput) => Promise<ActivityDashboardData>;
  updateGoal: (input: GoalUpdateInput) => Promise<ActivityDashboardData>;
  deleteGoal: (goalId: string) => Promise<ActivityDashboardData>;
  setGoalMappings: (
    input: GoalMappingsUpdateInput
  ) => Promise<ActivityDashboardData>;
  registerNativeHost: (extensionId: string) => Promise<{
    ok: boolean;
    manifestPath: string;
    message: string;
  }>;
  // Phase 3 IPC methods
  generateDailyReport: (
    reportDate?: string,
    options?: { forceRegenerate?: boolean }
  ) => Promise<DailyReport>;
  getDailyReports: (limit?: number, filter?: InsightsTrendFilter) => Promise<DailyReport[]>;
  getDailyReport: (reportDate: string) => Promise<DailyReport | null>;
  generateWeeklyReport: (weekStartDate?: string) => Promise<WeeklyReport>;
  getWeeklyReports: (limit?: number) => Promise<WeeklyReport[]>;
  updateRecommendationStatus: (
    recommendationId: string,
    status: RecommendationStatus
  ) => Promise<ReportRecommendation>;
  getAiSettings: () => Promise<AiSettings>;
  updateAiSettings: (input: AiSettingsUpdateInput) => Promise<AiSettings>;
  setAiApiKey: (apiKey: string) => Promise<AiSettings>;
  clearAiApiKey: () => Promise<AiSettings>;
  deleteAiReports: () => Promise<{ clearedCount: number }>;
  updateReviewTime: (reviewTimeLocal: string) => Promise<ActivityDashboardData>;
  // Cat Notification & Sound System methods
  actOnNotification: (
    notificationId: string,
    actionId: string
  ) => Promise<CompanionAppStateSnapshot>;
  dismissCatNotification: (
    notificationId: string
  ) => Promise<CompanionAppStateSnapshot>;
  triggerCatNotification: (
    type: CatNotificationType,
    reportDate?: string
  ) => Promise<CatNotification | null>;
  updateCatSoundSettings: (
    updates: CatSoundSettingsUpdate
  ) => Promise<ActivityDashboardData>;
  testCatVoice: (text?: string) => Promise<void>;
  testNotificationSound: (effect?: CatSoundEffect) => Promise<void>;
  reportCatTalkingState: (talking: boolean) => Promise<void>;
  reportCatSpeechPlayback?: (report: SpeechPlaybackReport) => Promise<void>;
  speakOfflineFallback: (
    text: string,
    volume: number,
    meta?: { requestId?: string; lifecycleGenerationId?: number }
  ) => Promise<boolean>;
  stopOfflineSpeech: () => Promise<void>;
  notifyPetReady?: () => Promise<void>;
  catInteracted?: () => Promise<CompanionAppStateSnapshot>;
  previewStartupGreeting?: () => Promise<CatNotification | null>;
  auditionCatVoice?: (voiceId: CatVoiceId, voiceSpeed?: number) => Promise<void>;
  getTrackingDiagnostics?: () => Promise<TrackingDiagnosticsSnapshot | null>;
  getSpeechDiagnostics?: () => Promise<SpeechDiagnosticsSnapshot | null>;
  // Phase 4 methods
  completeOnboarding?: (input?: OnboardingCompletionInput) => Promise<ActivityDashboardData>;
  setCrashReportingOptIn?: (optIn: boolean) => Promise<ActivityDashboardData>;
  getReleaseMetadata?: () => Promise<AppReleaseMetadata | null>;
  openExtensionFolder?: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  getUpdateStatus?: () => Promise<AppUpdateStatus | null>;
  checkForUpdates?: () => Promise<AppUpdateStatus | null>;
  downloadUpdate?: () => Promise<AppUpdateStatus | null>;
  installUpdate?: () => Promise<{ ok: boolean; message: string }>;
  getDiagnosticsBundle?: () => Promise<SanitizedDiagnosticBundle | null>;
  exportDiagnostics?: () => Promise<{
    ok: boolean;
    filePath?: string;
    cancelled?: boolean;
    error?: string;
  }>;
  onUpdateStatusChanged?: (listener: (status: AppUpdateStatus) => void) => () => void;
  onAppStateChanged: (
    listener: (snapshot: CompanionAppStateSnapshot) => void
  ) => () => void;
  onDashboardNavigate: (listener: (section: NavSection) => void) => () => void;
  onInvitationTriggered: (listener: () => void) => () => void;
  onActivityDataUpdated: (
    listener: (data: ActivityDashboardData) => void
  ) => () => void;
  onDailyReportUpdated: (listener: (report: DailyReport) => void) => () => void;
  onCatAudioCommand: (listener: (cmd: CatAudioCommand) => void) => () => void;
  onCatSpeechEvent?: (
    listener: (event: CatSpeechLifecycleEvent) => void
  ) => () => void;
}

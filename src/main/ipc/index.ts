import {
  ipcMain as electronIpcMain,
  type IpcMain,
  type IpcMainInvokeEvent,
} from 'electron';
import {
  IPC_CHANNELS,
  isValidActivityFilters,
  isValidAiSettingsUpdate,
  isValidBoolean,
  isValidCatNotificationType,
  isValidCatSoundEffect,
  isValidCatSoundSettingsUpdate,
  isValidCatVoiceId,
  isValidClassificationUpdate,
  isValidDomainRuleInput,
  isValidGoalCreateInput,
  isValidGoalMappingsUpdate,
  isValidGoalUpdateInput,
  isValidLocalDateString,
  isValidMonitorSettingsUpdate,
  isValidNavSection,
  isValidOnboardingInput,
  isValidPetMood,
  isValidPetMoveDelta,
  isValidRecommendationStatus,
  isValidReviewTimeLocal,
  type CatSoundSettingsUpdate,
  type ClassificationUpdateInput,
  type DomainRuleInput,
  type GoalCreateInput,
  type GoalMappingsUpdateInput,
  type GoalUpdateInput,
  type MonitorSettingsUpdate,
} from '@shared/ipc';
import type {
  ActivityDashboardData,
  ActivityFilterOptions,
  AiSettings,
  AiSettingsUpdateInput,
  AppReleaseMetadata,
  AppUpdateStatus,
  CatNotification,
  CatNotificationType,
  CatSoundEffect,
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
  TrackingDiagnosticsSnapshot,
  WeeklyReport,
} from '@shared/types';
import { isValidChromeExtensionId } from '../browser/native-host-registration';
import type { PetPosition } from '../windows/pet-window';

export interface CompanionIpcController {
  openDashboard: (section?: NavSection) => CompanionAppStateSnapshot;
  navigateDashboard: (section: NavSection) => CompanionAppStateSnapshot;
  showPet: () => CompanionAppStateSnapshot;
  hidePet: () => CompanionAppStateSnapshot;
  setPetVisible: (visible: boolean) => CompanionAppStateSnapshot;
  setPetMood: (mood: PetMood) => CompanionAppStateSnapshot;
  movePetBy: (deltaX: number, deltaY: number) => PetPosition | null;
  getAppState: () => CompanionAppStateSnapshot;
  dismissInvitation: () => CompanionAppStateSnapshot;
  acceptInvitation: () => CompanionAppStateSnapshot;
  triggerDemoInvitation: () => CompanionAppStateSnapshot;
  getActivityData?: (filters?: ActivityFilterOptions) => ActivityDashboardData;
  pauseTracking?: () => ActivityDashboardData;
  resumeTracking?: () => ActivityDashboardData;
  setTrackingEnabled?: (enabled: boolean) => ActivityDashboardData;
  updateMonitorSettings?: (update: MonitorSettingsUpdate) => ActivityDashboardData;
  openPetContextMenu?: () => void;
  // Phase 2
  setBrowserTrackingEnabled?: (enabled: boolean) => ActivityDashboardData;
  clearBrowserHistory?: () => ActivityDashboardData;
  setClassification?: (input: ClassificationUpdateInput) => ActivityDashboardData;
  resetClassification?: (
    targetType: 'domain' | 'application',
    targetIdentifier: string
  ) => ActivityDashboardData;
  upsertDomainRule?: (rule: DomainRuleInput) => ActivityDashboardData;
  deleteDomainRule?: (domainPattern: string) => ActivityDashboardData;
  createGoal?: (input: GoalCreateInput) => ActivityDashboardData;
  updateGoal?: (input: GoalUpdateInput) => ActivityDashboardData;
  deleteGoal?: (goalId: string) => ActivityDashboardData;
  setGoalMappings?: (input: GoalMappingsUpdateInput) => ActivityDashboardData;
  registerNativeHost?: (extensionId: string) => {
    ok: boolean;
    manifestPath: string;
    message: string;
  };
  // Phase 3
  generateDailyReport?: (
    reportDate?: string,
    options?: { forceRegenerate?: boolean }
  ) => Promise<DailyReport>;
  getDailyReports?: (limit?: number, filter?: InsightsTrendFilter) => DailyReport[];
  getDailyReport?: (reportDate: string) => DailyReport | null;
  generateWeeklyReport?: (weekStartDate?: string) => Promise<WeeklyReport>;
  getWeeklyReports?: (limit?: number) => WeeklyReport[];
  updateRecommendationStatus?: (
    recommendationId: string,
    status: RecommendationStatus
  ) => ReportRecommendation;
  getAiSettings?: () => AiSettings;
  updateAiSettings?: (input: AiSettingsUpdateInput) => AiSettings;
  setAiApiKey?: (apiKey: string) => AiSettings;
  clearAiApiKey?: () => AiSettings;
  deleteAiReports?: () => { clearedCount: number };
  updateReviewTime?: (reviewTimeLocal: string) => ActivityDashboardData;
  // Cat Notification & Sound System
  actOnNotification?: (
    notificationId: string,
    actionId: string
  ) => CompanionAppStateSnapshot;
  dismissCatNotification?: (notificationId: string) => CompanionAppStateSnapshot;
  triggerCatNotification?: (
    type: CatNotificationType,
    reportDate?: string
  ) => CatNotification | null;
  updateCatSoundSettings?: (
    updates: CatSoundSettingsUpdate
  ) => ActivityDashboardData;
  testCatVoice?: (text?: string) => void;
  testNotificationSound?: (effect?: CatSoundEffect) => void;
  reportCatTalkingState?: (talking: boolean) => void;
  reportCatSpeechPlayback?: (report: SpeechPlaybackReport) => void;
  speakOfflineFallback?: (
    text: string,
    volume: number,
    meta?: { requestId?: string; lifecycleGenerationId?: number }
  ) => Promise<boolean>;
  stopOfflineSpeech?: () => void;
  notifyPetReady?: () => void;
  catInteracted?: () => CompanionAppStateSnapshot;
  previewStartupGreeting?: () => CatNotification | null;
  auditionCatVoice?: (voiceId: CatVoiceId, voiceSpeed?: number) => Promise<void> | void;
  getTrackingDiagnostics?: () => TrackingDiagnosticsSnapshot | null;
  getSpeechDiagnostics?: () => SpeechDiagnosticsSnapshot | null;
  // Phase 4 onboarding, release, updates & diagnostics
  completeOnboarding?: (input?: OnboardingCompletionInput) => ActivityDashboardData;
  setCrashReportingOptIn?: (optIn: boolean) => ActivityDashboardData;
  getReleaseMetadata?: () => AppReleaseMetadata;
  openExtensionFolder?: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  getUpdateStatus?: () => AppUpdateStatus | null;
  checkForUpdates?: () => Promise<AppUpdateStatus | null>;
  downloadUpdate?: () => Promise<AppUpdateStatus | null>;
  installUpdate?: () => { ok: boolean; message: string };
  getDiagnosticsBundle?: () => SanitizedDiagnosticBundle | null;
  exportDiagnostics?: () => Promise<{
    ok: boolean;
    filePath?: string;
    cancelled?: boolean;
    error?: string;
  }>;
}

export interface RegisterIpcOptions {
  ipcMainApi?: Pick<IpcMain, 'handle' | 'removeHandler'>;
  isAllowedSender?: (senderUrl: string) => boolean;
}

function assertAuthorizedSender(
  event: IpcMainInvokeEvent,
  isAllowedSender?: (senderUrl: string) => boolean
): void {
  if (!isAllowedSender) {
    return;
  }
  const senderUrl = event.senderFrame?.url ?? '';
  if (!senderUrl || !isAllowedSender(senderUrl)) {
    throw new Error('Unauthorized IPC sender frame');
  }
}

export function registerIpcHandlers(
  controller: CompanionIpcController,
  options: RegisterIpcOptions | Pick<IpcMain, 'handle' | 'removeHandler'> = {}
): void {
  const normalizedOptions: RegisterIpcOptions =
    'handle' in options ? { ipcMainApi: options } : options;
  const ipcMainApi = normalizedOptions.ipcMainApi ?? electronIpcMain;
  const isAllowedSender = normalizedOptions.isAllowedSender;

  const channelsToClean = [
    IPC_CHANNELS.OPEN_DASHBOARD,
    IPC_CHANNELS.NAVIGATE_DASHBOARD,
    IPC_CHANNELS.SHOW_PET,
    IPC_CHANNELS.HIDE_PET,
    IPC_CHANNELS.SET_PET_VISIBLE,
    IPC_CHANNELS.SET_PET_MOOD,
    IPC_CHANNELS.MOVE_PET_BY,
    IPC_CHANNELS.GET_APP_STATE,
    IPC_CHANNELS.DISMISS_INVITATION,
    IPC_CHANNELS.ACCEPT_INVITATION,
    IPC_CHANNELS.TRIGGER_DEMO_INVITATION,
    IPC_CHANNELS.GET_ACTIVITY_DATA,
    IPC_CHANNELS.PAUSE_TRACKING,
    IPC_CHANNELS.RESUME_TRACKING,
    IPC_CHANNELS.SET_TRACKING_ENABLED,
    IPC_CHANNELS.UPDATE_MONITOR_SETTINGS,
    IPC_CHANNELS.OPEN_PET_CONTEXT_MENU,
    IPC_CHANNELS.SET_BROWSER_TRACKING_ENABLED,
    IPC_CHANNELS.CLEAR_BROWSER_HISTORY,
    IPC_CHANNELS.SET_CLASSIFICATION,
    IPC_CHANNELS.RESET_CLASSIFICATION,
    IPC_CHANNELS.UPSERT_DOMAIN_RULE,
    IPC_CHANNELS.DELETE_DOMAIN_RULE,
    IPC_CHANNELS.CREATE_GOAL,
    IPC_CHANNELS.UPDATE_GOAL,
    IPC_CHANNELS.DELETE_GOAL,
    IPC_CHANNELS.SET_GOAL_MAPPINGS,
    IPC_CHANNELS.REGISTER_NATIVE_HOST,
    IPC_CHANNELS.GENERATE_DAILY_REPORT,
    IPC_CHANNELS.GET_DAILY_REPORTS,
    IPC_CHANNELS.GET_DAILY_REPORT,
    IPC_CHANNELS.GENERATE_WEEKLY_REPORT,
    IPC_CHANNELS.GET_WEEKLY_REPORTS,
    IPC_CHANNELS.UPDATE_RECOMMENDATION_STATUS,
    IPC_CHANNELS.GET_AI_SETTINGS,
    IPC_CHANNELS.UPDATE_AI_SETTINGS,
    IPC_CHANNELS.SET_AI_API_KEY,
    IPC_CHANNELS.CLEAR_AI_API_KEY,
    IPC_CHANNELS.DELETE_AI_REPORTS,
    IPC_CHANNELS.UPDATE_REVIEW_TIME,
    IPC_CHANNELS.ACT_ON_NOTIFICATION,
    IPC_CHANNELS.DISMISS_CAT_NOTIFICATION,
    IPC_CHANNELS.TRIGGER_CAT_NOTIFICATION,
    IPC_CHANNELS.UPDATE_CAT_SOUND_SETTINGS,
    IPC_CHANNELS.TEST_CAT_VOICE,
    IPC_CHANNELS.TEST_NOTIFICATION_SOUND,
    IPC_CHANNELS.REPORT_CAT_TALKING_STATE,
    IPC_CHANNELS.REPORT_CAT_SPEECH_PLAYBACK,
    IPC_CHANNELS.SPEAK_OFFLINE_FALLBACK,
    IPC_CHANNELS.STOP_OFFLINE_SPEECH,
    IPC_CHANNELS.NOTIFY_PET_READY,
    IPC_CHANNELS.CAT_INTERACTED,
    IPC_CHANNELS.PREVIEW_STARTUP_GREETING,
    IPC_CHANNELS.AUDITION_CAT_VOICE,
    IPC_CHANNELS.GET_TRACKING_DIAGNOSTICS,
    IPC_CHANNELS.GET_SPEECH_DIAGNOSTICS,
    IPC_CHANNELS.COMPLETE_ONBOARDING,
    IPC_CHANNELS.SET_CRASH_REPORTING_OPT_IN,
    IPC_CHANNELS.GET_RELEASE_METADATA,
    IPC_CHANNELS.OPEN_EXTENSION_FOLDER,
    IPC_CHANNELS.GET_UPDATE_STATUS,
    IPC_CHANNELS.CHECK_FOR_UPDATES,
    IPC_CHANNELS.DOWNLOAD_UPDATE,
    IPC_CHANNELS.INSTALL_UPDATE,
    IPC_CHANNELS.GET_DIAGNOSTICS_BUNDLE,
    IPC_CHANNELS.EXPORT_DIAGNOSTICS,
  ];

  for (const channel of channelsToClean) {
    ipcMainApi.removeHandler(channel);
  }

  ipcMainApi.handle(IPC_CHANNELS.OPEN_DASHBOARD, (event, section?: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (section !== undefined && !isValidNavSection(section)) {
      throw new TypeError('Invalid navigation section for openDashboard');
    }
    return controller.openDashboard(section);
  });

  ipcMainApi.handle(IPC_CHANNELS.NAVIGATE_DASHBOARD, (event, section: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidNavSection(section)) {
      throw new TypeError('Invalid navigation section for navigateDashboard');
    }
    return controller.navigateDashboard(section);
  });

  ipcMainApi.handle(IPC_CHANNELS.SHOW_PET, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.showPet();
  });

  ipcMainApi.handle(IPC_CHANNELS.HIDE_PET, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.hidePet();
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_PET_VISIBLE, (event, visible: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidBoolean(visible)) {
      throw new TypeError('Invalid boolean argument for setPetVisible');
    }
    return controller.setPetVisible(visible);
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_PET_MOOD, (event, mood: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidPetMood(mood)) {
      throw new TypeError('Invalid pet mood argument for setPetMood');
    }
    return controller.setPetMood(mood);
  });

  ipcMainApi.handle(IPC_CHANNELS.MOVE_PET_BY, (event, delta: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidPetMoveDelta(delta)) {
      throw new TypeError('Invalid delta position payload for movePetBy');
    }
    return controller.movePetBy(delta.deltaX, delta.deltaY);
  });

  ipcMainApi.handle(IPC_CHANNELS.GET_APP_STATE, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.getAppState();
  });

  ipcMainApi.handle(IPC_CHANNELS.DISMISS_INVITATION, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.dismissInvitation();
  });

  ipcMainApi.handle(IPC_CHANNELS.ACCEPT_INVITATION, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.acceptInvitation();
  });

  ipcMainApi.handle(IPC_CHANNELS.TRIGGER_DEMO_INVITATION, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.triggerDemoInvitation();
  });

  ipcMainApi.handle(IPC_CHANNELS.GET_ACTIVITY_DATA, (event, filters?: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (filters !== undefined && !isValidActivityFilters(filters)) {
      throw new TypeError('Invalid activity filter options');
    }
    if (!controller.getActivityData) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.getActivityData(filters);
  });

  ipcMainApi.handle(IPC_CHANNELS.PAUSE_TRACKING, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.pauseTracking) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.pauseTracking();
  });

  ipcMainApi.handle(IPC_CHANNELS.RESUME_TRACKING, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.resumeTracking) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.resumeTracking();
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_TRACKING_ENABLED, (event, enabled: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidBoolean(enabled)) {
      throw new TypeError('Invalid boolean argument for setTrackingEnabled');
    }
    if (!controller.setTrackingEnabled) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.setTrackingEnabled(enabled);
  });

  ipcMainApi.handle(IPC_CHANNELS.UPDATE_MONITOR_SETTINGS, (event, update: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidMonitorSettingsUpdate(update)) {
      throw new TypeError('Invalid monitor settings payload');
    }
    if (!controller.updateMonitorSettings) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.updateMonitorSettings(update);
  });

  ipcMainApi.handle(IPC_CHANNELS.OPEN_PET_CONTEXT_MENU, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    controller.openPetContextMenu?.();
  });

  ipcMainApi.handle(
    IPC_CHANNELS.SET_BROWSER_TRACKING_ENABLED,
    (event, enabled: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (!isValidBoolean(enabled)) {
        throw new TypeError('Invalid boolean argument for setBrowserTrackingEnabled');
      }
      if (!controller.setBrowserTrackingEnabled) {
        throw new Error('Activity monitor service unavailable');
      }
      return controller.setBrowserTrackingEnabled(enabled);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.CLEAR_BROWSER_HISTORY, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.clearBrowserHistory) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.clearBrowserHistory();
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_CLASSIFICATION, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidClassificationUpdate(input)) {
      throw new TypeError('Invalid classification update payload');
    }
    if (!controller.setClassification) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.setClassification(input);
  });

  ipcMainApi.handle(
    IPC_CHANNELS.RESET_CLASSIFICATION,
    (event, targetType: unknown, targetIdentifier: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (
        (targetType !== 'domain' && targetType !== 'application') ||
        typeof targetIdentifier !== 'string' ||
        !targetIdentifier.trim()
      ) {
        throw new TypeError('Invalid resetClassification arguments');
      }
      if (!controller.resetClassification) {
        throw new Error('Activity monitor service unavailable');
      }
      return controller.resetClassification(targetType, targetIdentifier);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.UPSERT_DOMAIN_RULE, (event, rule: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidDomainRuleInput(rule)) {
      throw new TypeError('Invalid domain rule payload');
    }
    if (!controller.upsertDomainRule) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.upsertDomainRule(rule);
  });

  ipcMainApi.handle(IPC_CHANNELS.DELETE_DOMAIN_RULE, (event, pattern: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (typeof pattern !== 'string' || !pattern.trim()) {
      throw new TypeError('Invalid domain pattern');
    }
    if (!controller.deleteDomainRule) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.deleteDomainRule(pattern);
  });

  ipcMainApi.handle(IPC_CHANNELS.CREATE_GOAL, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidGoalCreateInput(input)) {
      throw new TypeError('Invalid createGoal payload');
    }
    if (!controller.createGoal) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.createGoal(input);
  });

  ipcMainApi.handle(IPC_CHANNELS.UPDATE_GOAL, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidGoalUpdateInput(input)) {
      throw new TypeError('Invalid updateGoal payload');
    }
    if (!controller.updateGoal) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.updateGoal(input);
  });

  ipcMainApi.handle(IPC_CHANNELS.DELETE_GOAL, (event, goalId: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (typeof goalId !== 'string' || !goalId.trim()) {
      throw new TypeError('Invalid goalId');
    }
    if (!controller.deleteGoal) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.deleteGoal(goalId);
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_GOAL_MAPPINGS, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidGoalMappingsUpdate(input)) {
      throw new TypeError('Invalid setGoalMappings payload');
    }
    if (!controller.setGoalMappings) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.setGoalMappings(input);
  });

  ipcMainApi.handle(IPC_CHANNELS.REGISTER_NATIVE_HOST, (event, extensionId: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (typeof extensionId !== 'string' || !isValidChromeExtensionId(extensionId)) {
      throw new TypeError('Invalid Chrome Extension ID');
    }
    if (!controller.registerNativeHost) {
      throw new Error('Native host registration unavailable');
    }
    return controller.registerNativeHost(extensionId);
  });

  // Phase 3 handlers
  ipcMainApi.handle(
    IPC_CHANNELS.GENERATE_DAILY_REPORT,
    (event, reportDate?: unknown, options?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (reportDate !== undefined && !isValidLocalDateString(reportDate)) {
        throw new TypeError('Invalid reportDate (expected YYYY-MM-DD)');
      }
      if (
        options !== undefined &&
        (typeof options !== 'object' ||
          options === null ||
          Array.isArray(options) ||
          ((options as Record<string, unknown>).forceRegenerate !== undefined &&
            typeof (options as Record<string, unknown>).forceRegenerate !== 'boolean'))
      ) {
        throw new TypeError('Invalid generateDailyReport options');
      }
      if (!controller.generateDailyReport) {
        throw new Error('Daily report service unavailable');
      }
      return controller.generateDailyReport(
        reportDate,
        options as { forceRegenerate?: boolean } | undefined
      );
    }
  );

  ipcMainApi.handle(
    IPC_CHANNELS.GET_DAILY_REPORTS,
    (event, limit?: unknown, filter?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (
        limit !== undefined &&
        (typeof limit !== 'number' || !Number.isFinite(limit) || limit < 1 || limit > 365)
      ) {
        throw new TypeError('Invalid limit');
      }
      if (filter !== undefined && (typeof filter !== 'object' || filter === null)) {
        throw new TypeError('Invalid insights filter');
      }
      if (!controller.getDailyReports) {
        throw new Error('Reports repository unavailable');
      }
      return controller.getDailyReports(limit, filter as InsightsTrendFilter | undefined);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.GET_DAILY_REPORT, (event, reportDate: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidLocalDateString(reportDate)) {
      throw new TypeError('Invalid reportDate');
    }
    if (!controller.getDailyReport) {
      throw new Error('Reports repository unavailable');
    }
    return controller.getDailyReport(reportDate);
  });

  ipcMainApi.handle(
    IPC_CHANNELS.GENERATE_WEEKLY_REPORT,
    (event, weekStartDate?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (weekStartDate !== undefined && !isValidLocalDateString(weekStartDate)) {
        throw new TypeError('Invalid weekStartDate');
      }
      if (!controller.generateWeeklyReport) {
        throw new Error('Weekly report service unavailable');
      }
      return controller.generateWeeklyReport(weekStartDate);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.GET_WEEKLY_REPORTS, (event, limit?: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (
      limit !== undefined &&
      (typeof limit !== 'number' || !Number.isFinite(limit) || limit < 1 || limit > 52)
    ) {
      throw new TypeError('Invalid limit');
    }
    if (!controller.getWeeklyReports) {
      throw new Error('Reports repository unavailable');
    }
    return controller.getWeeklyReports(limit);
  });

  ipcMainApi.handle(
    IPC_CHANNELS.UPDATE_RECOMMENDATION_STATUS,
    (event, recommendationId: unknown, status: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (typeof recommendationId !== 'string' || !recommendationId.trim()) {
        throw new TypeError('Invalid recommendationId');
      }
      if (!isValidRecommendationStatus(status)) {
        throw new TypeError('Invalid recommendation status');
      }
      if (!controller.updateRecommendationStatus) {
        throw new Error('Recommendations service unavailable');
      }
      return controller.updateRecommendationStatus(recommendationId, status);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.GET_AI_SETTINGS, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.getAiSettings) {
      throw new Error('AI settings unavailable');
    }
    return controller.getAiSettings();
  });

  ipcMainApi.handle(IPC_CHANNELS.UPDATE_AI_SETTINGS, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidAiSettingsUpdate(input)) {
      throw new TypeError('Invalid AI settings payload');
    }
    if (!controller.updateAiSettings) {
      throw new Error('AI settings unavailable');
    }
    return controller.updateAiSettings(input);
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_AI_API_KEY, (event, apiKey: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (typeof apiKey !== 'string' || !apiKey.trim()) {
      throw new TypeError('Invalid API key');
    }
    if (!controller.setAiApiKey) {
      throw new Error('AI credential storage unavailable');
    }
    return controller.setAiApiKey(apiKey);
  });

  ipcMainApi.handle(IPC_CHANNELS.CLEAR_AI_API_KEY, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.clearAiApiKey) {
      throw new Error('AI credential storage unavailable');
    }
    return controller.clearAiApiKey();
  });

  ipcMainApi.handle(IPC_CHANNELS.DELETE_AI_REPORTS, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.deleteAiReports) {
      throw new Error('Reports repository unavailable');
    }
    return controller.deleteAiReports();
  });

  ipcMainApi.handle(IPC_CHANNELS.UPDATE_REVIEW_TIME, (event, reviewTimeLocal: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidReviewTimeLocal(reviewTimeLocal)) {
      throw new TypeError('Invalid reviewTimeLocal (expected HH:MM 24h)');
    }
    if (!controller.updateReviewTime) {
      throw new Error('Review time setting unavailable');
    }
    return controller.updateReviewTime(reviewTimeLocal);
  });

  ipcMainApi.handle(
    IPC_CHANNELS.ACT_ON_NOTIFICATION,
    (event, notificationId: unknown, actionId: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (
        typeof notificationId !== 'string' ||
        !notificationId.trim() ||
        typeof actionId !== 'string' ||
        !actionId.trim()
      ) {
        throw new TypeError('Invalid notification action arguments');
      }
      if (!controller.actOnNotification) {
        throw new Error('Cat notification handler unavailable');
      }
      return controller.actOnNotification(notificationId, actionId);
    }
  );

  ipcMainApi.handle(
    IPC_CHANNELS.DISMISS_CAT_NOTIFICATION,
    (event, notificationId: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (typeof notificationId !== 'string' || !notificationId.trim()) {
        throw new TypeError('Invalid notificationId');
      }
      if (!controller.dismissCatNotification) {
        throw new Error('Cat notification handler unavailable');
      }
      return controller.dismissCatNotification(notificationId);
    }
  );

  ipcMainApi.handle(
    IPC_CHANNELS.TRIGGER_CAT_NOTIFICATION,
    (event, type: unknown, reportDate?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (!isValidCatNotificationType(type)) {
        throw new TypeError('Invalid notification type');
      }
      if (reportDate !== undefined && !isValidLocalDateString(reportDate)) {
        throw new TypeError('Invalid reportDate');
      }
      if (!controller.triggerCatNotification) {
        throw new Error('Cat notification handler unavailable');
      }
      return controller.triggerCatNotification(type, reportDate);
    }
  );

  ipcMainApi.handle(
    IPC_CHANNELS.UPDATE_CAT_SOUND_SETTINGS,
    (event, updates: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (!isValidCatSoundSettingsUpdate(updates)) {
        throw new TypeError('Invalid cat sound settings payload');
      }
      if (!controller.updateCatSoundSettings) {
        throw new Error('Sound settings handler unavailable');
      }
      return controller.updateCatSoundSettings(updates);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.TEST_CAT_VOICE, (event, text?: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (text !== undefined && typeof text !== 'string') {
      throw new TypeError('Invalid voice test text');
    }
    controller.testCatVoice?.(text);
  });

  ipcMainApi.handle(
    IPC_CHANNELS.TEST_NOTIFICATION_SOUND,
    (event, effect?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (effect !== undefined && !isValidCatSoundEffect(effect)) {
        throw new TypeError('Invalid sound effect');
      }
      controller.testNotificationSound?.(effect);
    }
  );

  ipcMainApi.handle(
    IPC_CHANNELS.REPORT_CAT_TALKING_STATE,
    (event, talking: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (!isValidBoolean(talking)) {
        throw new TypeError('Invalid talking state boolean');
      }
      controller.reportCatTalkingState?.(talking);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.REPORT_CAT_SPEECH_PLAYBACK, (event, report: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (
      typeof report !== 'object' ||
      report === null ||
      Array.isArray(report)
    ) {
      throw new TypeError('Invalid speech playback report');
    }
    const raw = report as Record<string, unknown>;
    if (
      typeof raw.requestId !== 'string' ||
      !raw.requestId.trim() ||
      typeof raw.lifecycleGenerationId !== 'number' ||
      !Number.isFinite(raw.lifecycleGenerationId) ||
      (raw.phase !== 'started' && raw.phase !== 'completed' && raw.phase !== 'failed') ||
      (raw.reason !== undefined && typeof raw.reason !== 'string')
    ) {
      throw new TypeError('Invalid speech playback report');
    }
    controller.reportCatSpeechPlayback?.({
      requestId: raw.requestId,
      lifecycleGenerationId: raw.lifecycleGenerationId,
      phase: raw.phase,
      reason: raw.reason,
    });
  });

  ipcMainApi.handle(
    IPC_CHANNELS.SPEAK_OFFLINE_FALLBACK,
    (event, text: unknown, volume: unknown, meta?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (
        typeof text !== 'string' ||
        !text.trim() ||
        typeof volume !== 'number' ||
        !Number.isFinite(volume) ||
        volume < 0 ||
        volume > 1
      ) {
        throw new TypeError('Invalid offline speech fallback arguments');
      }
      let normalizedMeta:
        | { requestId?: string; lifecycleGenerationId?: number }
        | undefined;
      if (meta !== undefined) {
        if (typeof meta !== 'object' || meta === null) {
          throw new TypeError('Invalid offline speech metadata');
        }
        const raw = meta as Record<string, unknown>;
        if (raw.requestId !== undefined && typeof raw.requestId !== 'string') {
          throw new TypeError('Invalid speech requestId');
        }
        if (
          raw.lifecycleGenerationId !== undefined &&
          (typeof raw.lifecycleGenerationId !== 'number' ||
            !Number.isFinite(raw.lifecycleGenerationId))
        ) {
          throw new TypeError('Invalid lifecycleGenerationId');
        }
        normalizedMeta = {
          requestId: raw.requestId,
          lifecycleGenerationId: raw.lifecycleGenerationId,
        };
      }
      if (!controller.speakOfflineFallback) {
        return false;
      }
      return controller.speakOfflineFallback(text, volume, normalizedMeta);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.STOP_OFFLINE_SPEECH, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    controller.stopOfflineSpeech?.();
  });

  ipcMainApi.handle(IPC_CHANNELS.NOTIFY_PET_READY, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    controller.notifyPetReady?.();
  });

  ipcMainApi.handle(IPC_CHANNELS.CAT_INTERACTED, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.catInteracted) {
      throw new Error('Cat interaction handler unavailable');
    }
    return controller.catInteracted();
  });

  ipcMainApi.handle(IPC_CHANNELS.PREVIEW_STARTUP_GREETING, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.previewStartupGreeting) {
      throw new Error('Startup greeting preview unavailable');
    }
    return controller.previewStartupGreeting();
  });

  ipcMainApi.handle(
    IPC_CHANNELS.AUDITION_CAT_VOICE,
    (event, voiceId: unknown, voiceSpeed?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (!isValidCatVoiceId(voiceId)) {
        throw new TypeError('Invalid voiceId');
      }
      if (
        voiceSpeed !== undefined &&
        (typeof voiceSpeed !== 'number' ||
          !Number.isFinite(voiceSpeed) ||
          voiceSpeed < 0.75 ||
          voiceSpeed > 1.35)
      ) {
        throw new TypeError('Invalid voiceSpeed');
      }
      return controller.auditionCatVoice?.(voiceId, voiceSpeed);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.GET_TRACKING_DIAGNOSTICS, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.getTrackingDiagnostics?.() ?? null;
  });

  ipcMainApi.handle(IPC_CHANNELS.GET_SPEECH_DIAGNOSTICS, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.getSpeechDiagnostics?.() ?? null;
  });

  ipcMainApi.handle(
    IPC_CHANNELS.COMPLETE_ONBOARDING,
    (event, input?: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (input !== undefined && !isValidOnboardingInput(input)) {
        throw new TypeError('Invalid onboarding input');
      }
      if (!controller.completeOnboarding) {
        throw new Error('Onboarding handler unavailable');
      }
      return controller.completeOnboarding(input);
    }
  );

  ipcMainApi.handle(
    IPC_CHANNELS.SET_CRASH_REPORTING_OPT_IN,
    (event, optIn: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (!isValidBoolean(optIn)) {
        throw new TypeError('Invalid boolean for crashReportingOptIn');
      }
      if (!controller.setCrashReportingOptIn) {
        throw new Error('Diagnostics preference handler unavailable');
      }
      return controller.setCrashReportingOptIn(optIn);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.GET_RELEASE_METADATA, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.getReleaseMetadata) {
      throw new Error('Release metadata unavailable');
    }
    return controller.getReleaseMetadata();
  });

  ipcMainApi.handle(IPC_CHANNELS.OPEN_EXTENSION_FOLDER, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.openExtensionFolder) {
      return { ok: false, error: 'Extension folder handler unavailable' };
    }
    return controller.openExtensionFolder();
  });

  ipcMainApi.handle(IPC_CHANNELS.GET_UPDATE_STATUS, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.getUpdateStatus?.() ?? null;
  });

  ipcMainApi.handle(IPC_CHANNELS.CHECK_FOR_UPDATES, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.checkForUpdates?.() ?? null;
  });

  ipcMainApi.handle(IPC_CHANNELS.DOWNLOAD_UPDATE, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.downloadUpdate?.() ?? null;
  });

  ipcMainApi.handle(IPC_CHANNELS.INSTALL_UPDATE, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return (
      controller.installUpdate?.() ?? {
        ok: false,
        message: 'Updater unavailable',
      }
    );
  });

  ipcMainApi.handle(IPC_CHANNELS.GET_DIAGNOSTICS_BUNDLE, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    return controller.getDiagnosticsBundle?.() ?? null;
  });

  ipcMainApi.handle(IPC_CHANNELS.EXPORT_DIAGNOSTICS, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.exportDiagnostics) {
      return { ok: false, error: 'Diagnostics export unavailable' };
    }
    return controller.exportDiagnostics();
  });
}

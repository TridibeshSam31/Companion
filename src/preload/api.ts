import { ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  IPC_CHANNELS,
  isValidActivityCategory,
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
  type CompanionBridgeApi,
  type DomainRuleInput,
  type GoalCreateInput,
  type GoalMappingsUpdateInput,
  type GoalUpdateInput,
  type MonitorSettingsUpdate,
  type PetMoveDelta,
} from '@shared/ipc';
import type {
  ActivityDashboardData,
  ActivityFilterOptions,
  AiSettingsUpdateInput,
  AppUpdateStatus,
  CatAudioCommand,
  CatNotificationType,
  CatSoundEffect,
  CatSpeechLifecycleEvent,
  CatVoiceId,
  CompanionAppStateSnapshot,
  DailyReport,
  InsightsTrendFilter,
  NavSection,
  OnboardingCompletionInput,
  PetMood,
  RecommendationStatus,
  SpeechPlaybackReport,
} from '@shared/types';

export function createCompanionBridgeApi(
  ipc: Pick<typeof ipcRenderer, 'invoke' | 'on' | 'removeListener'> = ipcRenderer
): CompanionBridgeApi {
  return {
    openDashboard: (section?: NavSection) => {
      if (section !== undefined && !isValidNavSection(section)) {
        return Promise.reject(new TypeError('Invalid dashboard section'));
      }
      return ipc.invoke(IPC_CHANNELS.OPEN_DASHBOARD, section);
    },

    navigateDashboard: (section: NavSection) => {
      if (!isValidNavSection(section)) {
        return Promise.reject(new TypeError('Invalid dashboard section'));
      }
      return ipc.invoke(IPC_CHANNELS.NAVIGATE_DASHBOARD, section);
    },

    showPet: () => ipc.invoke(IPC_CHANNELS.SHOW_PET),
    hidePet: () => ipc.invoke(IPC_CHANNELS.HIDE_PET),

    setPetVisible: (visible: boolean) => {
      if (!isValidBoolean(visible)) {
        return Promise.reject(new TypeError('Invalid pet visibility boolean'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_PET_VISIBLE, visible);
    },

    setPetMood: (mood: PetMood) => {
      if (!isValidPetMood(mood)) {
        return Promise.reject(new TypeError('Invalid pet mood'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_PET_MOOD, mood);
    },

    movePetBy: (delta: PetMoveDelta) => {
      if (!isValidPetMoveDelta(delta)) {
        return Promise.reject(new TypeError('Invalid pet movement delta'));
      }
      return ipc.invoke(IPC_CHANNELS.MOVE_PET_BY, delta);
    },

    getAppState: () => ipc.invoke(IPC_CHANNELS.GET_APP_STATE),
    dismissInvitation: () => ipc.invoke(IPC_CHANNELS.DISMISS_INVITATION),
    acceptInvitation: () => ipc.invoke(IPC_CHANNELS.ACCEPT_INVITATION),
    triggerDemoInvitation: () => ipc.invoke(IPC_CHANNELS.TRIGGER_DEMO_INVITATION),

    getActivityData: (filters?: ActivityFilterOptions) => {
      if (filters !== undefined && !isValidActivityFilters(filters)) {
        return Promise.reject(new TypeError('Invalid activity filters'));
      }
      return ipc.invoke(IPC_CHANNELS.GET_ACTIVITY_DATA, filters);
    },

    pauseTracking: () => ipc.invoke(IPC_CHANNELS.PAUSE_TRACKING),
    resumeTracking: () => ipc.invoke(IPC_CHANNELS.RESUME_TRACKING),

    setTrackingEnabled: (enabled: boolean) => {
      if (!isValidBoolean(enabled)) {
        return Promise.reject(new TypeError('Invalid tracking enabled boolean'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_TRACKING_ENABLED, enabled);
    },

    updateMonitorSettings: (update: MonitorSettingsUpdate) => {
      if (!isValidMonitorSettingsUpdate(update)) {
        return Promise.reject(new TypeError('Invalid monitor settings update'));
      }
      return ipc.invoke(IPC_CHANNELS.UPDATE_MONITOR_SETTINGS, update);
    },

    openPetContextMenu: () => ipc.invoke(IPC_CHANNELS.OPEN_PET_CONTEXT_MENU),

    setBrowserTrackingEnabled: (enabled: boolean) => {
      if (!isValidBoolean(enabled)) {
        return Promise.reject(new TypeError('Invalid browser tracking enabled boolean'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_BROWSER_TRACKING_ENABLED, enabled);
    },

    clearBrowserHistory: () => ipc.invoke(IPC_CHANNELS.CLEAR_BROWSER_HISTORY),

    setClassification: (input: ClassificationUpdateInput) => {
      if (!isValidClassificationUpdate(input)) {
        return Promise.reject(new TypeError('Invalid classification payload'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_CLASSIFICATION, input);
    },

    resetClassification: (targetType, targetIdentifier) => {
      if (
        (targetType !== 'domain' && targetType !== 'application') ||
        typeof targetIdentifier !== 'string' ||
        !targetIdentifier.trim()
      ) {
        return Promise.reject(new TypeError('Invalid resetClassification payload'));
      }
      return ipc.invoke(
        IPC_CHANNELS.RESET_CLASSIFICATION,
        targetType,
        targetIdentifier
      );
    },

    upsertDomainRule: (rule: DomainRuleInput) => {
      if (!isValidDomainRuleInput(rule)) {
        return Promise.reject(new TypeError('Invalid domain rule payload'));
      }
      return ipc.invoke(IPC_CHANNELS.UPSERT_DOMAIN_RULE, rule);
    },

    deleteDomainRule: (domainPattern: string) => {
      if (typeof domainPattern !== 'string' || !domainPattern.trim()) {
        return Promise.reject(new TypeError('Invalid domain pattern'));
      }
      return ipc.invoke(IPC_CHANNELS.DELETE_DOMAIN_RULE, domainPattern);
    },

    createGoal: (input: GoalCreateInput) => {
      if (!isValidGoalCreateInput(input)) {
        return Promise.reject(new TypeError('Invalid createGoal payload'));
      }
      return ipc.invoke(IPC_CHANNELS.CREATE_GOAL, input);
    },

    updateGoal: (input: GoalUpdateInput) => {
      if (!isValidGoalUpdateInput(input)) {
        return Promise.reject(new TypeError('Invalid updateGoal payload'));
      }
      return ipc.invoke(IPC_CHANNELS.UPDATE_GOAL, input);
    },

    deleteGoal: (goalId: string) => {
      if (typeof goalId !== 'string' || !goalId.trim()) {
        return Promise.reject(new TypeError('Invalid goalId'));
      }
      return ipc.invoke(IPC_CHANNELS.DELETE_GOAL, goalId);
    },

    setGoalMappings: (input: GoalMappingsUpdateInput) => {
      if (!isValidGoalMappingsUpdate(input)) {
        return Promise.reject(new TypeError('Invalid goal mappings payload'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_GOAL_MAPPINGS, input);
    },

    registerNativeHost: (extensionId: string) => {
      if (typeof extensionId !== 'string' || !/^[a-p]{32}$/.test(extensionId.trim())) {
        return Promise.reject(new TypeError('Invalid Chrome Extension ID'));
      }
      return ipc.invoke(IPC_CHANNELS.REGISTER_NATIVE_HOST, extensionId.trim());
    },

    generateDailyReport: (
      reportDate?: string,
      options?: { forceRegenerate?: boolean }
    ) => {
      if (reportDate !== undefined && !isValidLocalDateString(reportDate)) {
        return Promise.reject(new TypeError('Invalid reportDate'));
      }
      return ipc.invoke(IPC_CHANNELS.GENERATE_DAILY_REPORT, reportDate, options);
    },

    getDailyReports: (limit?: number, filter?: InsightsTrendFilter) => {
      return ipc.invoke(IPC_CHANNELS.GET_DAILY_REPORTS, limit, filter);
    },

    getDailyReport: (reportDate: string) => {
      if (!isValidLocalDateString(reportDate)) {
        return Promise.reject(new TypeError('Invalid reportDate'));
      }
      return ipc.invoke(IPC_CHANNELS.GET_DAILY_REPORT, reportDate);
    },

    generateWeeklyReport: (weekStartDate?: string) => {
      if (weekStartDate !== undefined && !isValidLocalDateString(weekStartDate)) {
        return Promise.reject(new TypeError('Invalid weekStartDate'));
      }
      return ipc.invoke(IPC_CHANNELS.GENERATE_WEEKLY_REPORT, weekStartDate);
    },

    getWeeklyReports: (limit?: number) => {
      return ipc.invoke(IPC_CHANNELS.GET_WEEKLY_REPORTS, limit);
    },

    updateRecommendationStatus: (
      recommendationId: string,
      status: RecommendationStatus
    ) => {
      if (typeof recommendationId !== 'string' || !recommendationId.trim()) {
        return Promise.reject(new TypeError('Invalid recommendationId'));
      }
      if (!isValidRecommendationStatus(status)) {
        return Promise.reject(new TypeError('Invalid recommendation status'));
      }
      return ipc.invoke(
        IPC_CHANNELS.UPDATE_RECOMMENDATION_STATUS,
        recommendationId,
        status
      );
    },

    getAiSettings: () => ipc.invoke(IPC_CHANNELS.GET_AI_SETTINGS),

    updateAiSettings: (input: AiSettingsUpdateInput) => {
      if (!isValidAiSettingsUpdate(input)) {
        return Promise.reject(new TypeError('Invalid AI settings payload'));
      }
      return ipc.invoke(IPC_CHANNELS.UPDATE_AI_SETTINGS, input);
    },

    setAiApiKey: (apiKey: string) => {
      if (typeof apiKey !== 'string' || !apiKey.trim()) {
        return Promise.reject(new TypeError('Invalid API key'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_AI_API_KEY, apiKey);
    },

    clearAiApiKey: () => ipc.invoke(IPC_CHANNELS.CLEAR_AI_API_KEY),

    deleteAiReports: () => ipc.invoke(IPC_CHANNELS.DELETE_AI_REPORTS),

    updateReviewTime: (reviewTimeLocal: string) => {
      if (!isValidReviewTimeLocal(reviewTimeLocal)) {
        return Promise.reject(new TypeError('Invalid review time (HH:MM)'));
      }
      return ipc.invoke(IPC_CHANNELS.UPDATE_REVIEW_TIME, reviewTimeLocal);
    },

    actOnNotification: (notificationId: string, actionId: string) => {
      if (
        typeof notificationId !== 'string' ||
        !notificationId.trim() ||
        typeof actionId !== 'string' ||
        !actionId.trim()
      ) {
        return Promise.reject(new TypeError('Invalid notification action arguments'));
      }
      return ipc.invoke(IPC_CHANNELS.ACT_ON_NOTIFICATION, notificationId, actionId);
    },

    dismissCatNotification: (notificationId: string) => {
      if (typeof notificationId !== 'string' || !notificationId.trim()) {
        return Promise.reject(new TypeError('Invalid notificationId'));
      }
      return ipc.invoke(IPC_CHANNELS.DISMISS_CAT_NOTIFICATION, notificationId);
    },

    triggerCatNotification: (type: CatNotificationType, reportDate?: string) => {
      if (!isValidCatNotificationType(type)) {
        return Promise.reject(new TypeError('Invalid notification type'));
      }
      if (reportDate !== undefined && !isValidLocalDateString(reportDate)) {
        return Promise.reject(new TypeError('Invalid reportDate'));
      }
      return ipc.invoke(IPC_CHANNELS.TRIGGER_CAT_NOTIFICATION, type, reportDate);
    },

    updateCatSoundSettings: (updates: CatSoundSettingsUpdate) => {
      if (!isValidCatSoundSettingsUpdate(updates)) {
        return Promise.reject(new TypeError('Invalid cat sound settings payload'));
      }
      return ipc.invoke(IPC_CHANNELS.UPDATE_CAT_SOUND_SETTINGS, updates);
    },

    testCatVoice: (text?: string) => {
      if (text !== undefined && typeof text !== 'string') {
        return Promise.reject(new TypeError('Invalid voice test text'));
      }
      return ipc.invoke(IPC_CHANNELS.TEST_CAT_VOICE, text);
    },

    testNotificationSound: (effect?: CatSoundEffect) => {
      if (effect !== undefined && !isValidCatSoundEffect(effect)) {
        return Promise.reject(new TypeError('Invalid sound effect'));
      }
      return ipc.invoke(IPC_CHANNELS.TEST_NOTIFICATION_SOUND, effect);
    },

    reportCatTalkingState: (talking: boolean) => {
      if (!isValidBoolean(talking)) {
        return Promise.reject(new TypeError('Invalid talking boolean'));
      }
      return ipc.invoke(IPC_CHANNELS.REPORT_CAT_TALKING_STATE, talking);
    },
    reportCatSpeechPlayback: (report: SpeechPlaybackReport) => {
      if (
        !report ||
        typeof report.requestId !== 'string' ||
        !report.requestId.trim() ||
        typeof report.lifecycleGenerationId !== 'number' ||
        !Number.isFinite(report.lifecycleGenerationId) ||
        !['started', 'completed', 'failed'].includes(report.phase) ||
        (report.reason !== undefined && typeof report.reason !== 'string')
      ) {
        return Promise.reject(new TypeError('Invalid speech playback report'));
      }
      return ipc.invoke(IPC_CHANNELS.REPORT_CAT_SPEECH_PLAYBACK, report);
    },

    speakOfflineFallback: (
      text: string,
      volume: number,
      meta?: { requestId?: string; lifecycleGenerationId?: number }
    ) => {
      if (
        typeof text !== 'string' ||
        !text.trim() ||
        typeof volume !== 'number' ||
        !Number.isFinite(volume) ||
        volume < 0 ||
        volume > 1
      ) {
        return Promise.reject(new TypeError('Invalid offline speech arguments'));
      }
      if (meta !== undefined && (typeof meta !== 'object' || meta === null)) {
        return Promise.reject(new TypeError('Invalid offline speech metadata'));
      }
      return ipc.invoke(IPC_CHANNELS.SPEAK_OFFLINE_FALLBACK, text, volume, meta);
    },

    stopOfflineSpeech: () => ipc.invoke(IPC_CHANNELS.STOP_OFFLINE_SPEECH),

    notifyPetReady: () => ipc.invoke(IPC_CHANNELS.NOTIFY_PET_READY),

    catInteracted: () => ipc.invoke(IPC_CHANNELS.CAT_INTERACTED),

    previewStartupGreeting: () => ipc.invoke(IPC_CHANNELS.PREVIEW_STARTUP_GREETING),

    auditionCatVoice: (voiceId: CatVoiceId, voiceSpeed?: number) => {
      if (!isValidCatVoiceId(voiceId)) {
        return Promise.reject(new TypeError('Invalid voiceId'));
      }
      if (
        voiceSpeed !== undefined &&
        (typeof voiceSpeed !== 'number' ||
          !Number.isFinite(voiceSpeed) ||
          voiceSpeed < 0.75 ||
          voiceSpeed > 1.35)
      ) {
        return Promise.reject(new TypeError('Invalid voiceSpeed'));
      }
      return ipc.invoke(IPC_CHANNELS.AUDITION_CAT_VOICE, voiceId, voiceSpeed);
    },

    getTrackingDiagnostics: () => ipc.invoke(IPC_CHANNELS.GET_TRACKING_DIAGNOSTICS),
    getSpeechDiagnostics: () => ipc.invoke(IPC_CHANNELS.GET_SPEECH_DIAGNOSTICS),
    completeOnboarding: (input?: OnboardingCompletionInput) => {
      if (input !== undefined && !isValidOnboardingInput(input)) {
        return Promise.reject(new TypeError('Invalid onboarding input'));
      }
      return ipc.invoke(IPC_CHANNELS.COMPLETE_ONBOARDING, input);
    },
    setCrashReportingOptIn: (optIn: boolean) => {
      if (!isValidBoolean(optIn)) {
        return Promise.reject(new TypeError('Invalid boolean for crashReportingOptIn'));
      }
      return ipc.invoke(IPC_CHANNELS.SET_CRASH_REPORTING_OPT_IN, optIn);
    },
    getReleaseMetadata: () => ipc.invoke(IPC_CHANNELS.GET_RELEASE_METADATA),
    openExtensionFolder: () => ipc.invoke(IPC_CHANNELS.OPEN_EXTENSION_FOLDER),
    getUpdateStatus: () => ipc.invoke(IPC_CHANNELS.GET_UPDATE_STATUS),
    checkForUpdates: () => ipc.invoke(IPC_CHANNELS.CHECK_FOR_UPDATES),
    downloadUpdate: () => ipc.invoke(IPC_CHANNELS.DOWNLOAD_UPDATE),
    installUpdate: () => ipc.invoke(IPC_CHANNELS.INSTALL_UPDATE),
    getDiagnosticsBundle: () => ipc.invoke(IPC_CHANNELS.GET_DIAGNOSTICS_BUNDLE),
    exportDiagnostics: () => ipc.invoke(IPC_CHANNELS.EXPORT_DIAGNOSTICS),
    onUpdateStatusChanged: (listener: (status: AppUpdateStatus) => void) => {
      const wrapped = (_event: IpcRendererEvent, status: AppUpdateStatus) => {
        listener(status);
      };
      ipc.on(IPC_CHANNELS.UPDATE_STATUS_CHANGED, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.UPDATE_STATUS_CHANGED, wrapped);
      };
    },

    onAppStateChanged: (listener: (snapshot: CompanionAppStateSnapshot) => void) => {
      const wrapped = (
        _event: IpcRendererEvent,
        snapshot: CompanionAppStateSnapshot
      ) => {
        listener(snapshot);
      };
      ipc.on(IPC_CHANNELS.APP_STATE_CHANGED, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.APP_STATE_CHANGED, wrapped);
      };
    },

    onDashboardNavigate: (listener: (section: NavSection) => void) => {
      const wrapped = (_event: IpcRendererEvent, section: NavSection) => {
        if (isValidNavSection(section)) {
          listener(section);
        }
      };
      ipc.on(IPC_CHANNELS.DASHBOARD_NAVIGATE_EVENT, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.DASHBOARD_NAVIGATE_EVENT, wrapped);
      };
    },

    onInvitationTriggered: (listener: () => void) => {
      const wrapped = () => {
        listener();
      };
      ipc.on(IPC_CHANNELS.INVITATION_TRIGGERED_EVENT, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.INVITATION_TRIGGERED_EVENT, wrapped);
      };
    },

    onActivityDataUpdated: (listener: (data: ActivityDashboardData) => void) => {
      const wrapped = (_event: IpcRendererEvent, data: ActivityDashboardData) => {
        listener(data);
      };
      ipc.on(IPC_CHANNELS.ACTIVITY_DATA_UPDATED, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.ACTIVITY_DATA_UPDATED, wrapped);
      };
    },

    onDailyReportUpdated: (listener: (report: DailyReport) => void) => {
      const wrapped = (_event: IpcRendererEvent, report: DailyReport) => {
        listener(report);
      };
      ipc.on(IPC_CHANNELS.DAILY_REPORT_UPDATED, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.DAILY_REPORT_UPDATED, wrapped);
      };
    },

    onCatAudioCommand: (listener: (cmd: CatAudioCommand) => void) => {
      const wrapped = (_event: IpcRendererEvent, cmd: CatAudioCommand) => {
        listener(cmd);
      };
      ipc.on(IPC_CHANNELS.CAT_AUDIO_COMMAND, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.CAT_AUDIO_COMMAND, wrapped);
      };
    },

    onCatSpeechEvent: (listener: (event: CatSpeechLifecycleEvent) => void) => {
      const wrapped = (_event: IpcRendererEvent, speechEvent: CatSpeechLifecycleEvent) => {
        listener(speechEvent);
      };
      ipc.on(IPC_CHANNELS.CAT_SPEECH_EVENT, wrapped);
      return () => {
        ipc.removeListener(IPC_CHANNELS.CAT_SPEECH_EVENT, wrapped);
      };
    },
  };
}

// Re-export type guard check so unused import check stays clean
void isValidActivityCategory;

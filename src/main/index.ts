import { Notification, app, dialog, Menu, powerMonitor, session, shell } from 'electron';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  IPC_CHANNELS,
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
  CatAudioCommand,
  CatNotification,
  CatNotificationType,
  CatSoundEffect,
  CatSoundSettings,
  CatVoiceId,
  CompanionAppStateSnapshot,
  DailyReport,
  InsightsTrendFilter,
  NavSection,
  PetMood,
  SpeechTriggerReason,
} from '@shared/types';
import { KokoroNeuralVoiceEngine } from './audio/kokoro-voice-engine';
import { OfflineWindowsSapiVoice } from './audio/offline-sapi-voice';
import {
  BrowserPipeServer,
  type CompanionStatusPush,
} from './browser/named-pipe-server';
import {
  NATIVE_HOST_NAME,
  isNativeHostManifestPresent,
  registerNativeMessagingHostWindows,
  resolveNativeHostBinaryPath,
} from './browser/native-host-registration';
import { ReportsRepository } from './database/reports-repository';
import { CompanionSqliteDatabase } from './database/sqlite-database';
import { DiagnosticsManager } from './diagnostics/diagnostics-manager';
import { registerIpcHandlers, type CompanionIpcController } from './ipc';
import {
  ActivityMonitorService,
  resolveDefaultSidecarPath,
} from './monitoring/activity-monitor-service';
import {
  CatDialogueManager,
  mapCategoryToTriggerReason,
  type DialogueCategory,
  type DialoguePriorityLevel,
} from './notifications/cat-dialogue-manager';
import {
  CatNotificationManager,
  isWithinQuietHours,
  normalizeCatSoundSettings,
  type CreateCatNotificationInput,
} from './notifications/cat-notification-manager';
import { NotificationCoordinator } from './notifications/notification-manager';
import { PetStateManager } from './pet/pet-state-manager';
import { AiProviderFactory } from './services/ai/ai-provider.factory';
import { SecureCredentialStore } from './services/ai/credential-store';
import { InsightGeneratorService } from './services/ai/insight-generator.service';
import { DailyAggregationService } from './services/analytics/daily-aggregation.service';
import {
  formatLocalDateKey,
  getSystemTimezone,
  shiftLocalDateKey,
} from './services/analytics/time-normalization.service';
import { DailyReviewSchedulerService } from './services/review/daily-review-scheduler.service';
import { UpdateService } from './services/update/update-service';
import { TrayManager } from './tray/tray-manager';
import { BubbleWindowManager } from './windows/bubble-window';
import { DashboardWindowManager } from './windows/dashboard-window';
import {
  PET_WINDOW_HEIGHT,
  PET_WINDOW_WIDTH,
  PetWindowManager,
} from './windows/pet-window';
import { buildContentSecurityPolicy, isAllowedNavigationUrl } from './windows/security';

const devServerUrl = process.env.VITE_DEV_SERVER_URL;
const preloadPath = resolve(__dirname, '../preload/index.js');
const rendererIndexPath = resolve(__dirname, '../renderer/index.html');
const rendererPetPath = resolve(__dirname, '../renderer/pet.html');
const rendererBubblePath = resolve(__dirname, '../renderer/bubble.html');
const appRootDir = resolve(__dirname, '../..');

// Preserve %APPDATA%\companion across dev and packaged ("COMPANION") builds so user SQLite
// databases and Native Messaging configs survive updates unless --user-data-dir is overridden.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), 'companion'));
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else if (typeof app.commandLine?.appendSwitch === 'function') {
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
}

let isQuitting = false;
const coordinator = new NotificationCoordinator();
const petStateManager = new PetStateManager();
const sapiVoice = new OfflineWindowsSapiVoice();
const kokoroVoiceEngine = new KokoroNeuralVoiceEngine();
const dialogueManager = new CatDialogueManager({
  isDev: !app.isPackaged,
});
dialogueManager.setElectronInstanceCount(gotSingleInstanceLock ? 1 : 0);

let db: CompanionSqliteDatabase | null = null;
let reportsRepo: ReportsRepository | null = null;
let dailyAggregationService: DailyAggregationService | null = null;
let insightGeneratorService: InsightGeneratorService | null = null;
let reviewSchedulerService: DailyReviewSchedulerService | null = null;
let catNotificationManager: CatNotificationManager | null = null;
const credentialStore = new SecureCredentialStore();
const celebratedGoalKeys = new Set<string>();
let activityService: ActivityMonitorService | null = null;
let browserPipeServer: BrowserPipeServer | null = null;
let trayManager: TrayManager | null = null;
let petManager: PetWindowManager | null = null;
let bubbleManager: BubbleWindowManager | null = null;
let dashboardManager: DashboardWindowManager | null = null;
let diagnosticsManager: DiagnosticsManager | null = null;
let updateService: UpdateService | null = null;
let updateCheckTimer: NodeJS.Timeout | null = null;
let currentDbPath = '';
let isCatTalking = false;
let speechPulse = 0;
let lastAudioEngineUsed:
  | 'kokoro_neural'
  | 'sapi_fallback'
  | 'browser_fallback'
  | 'warming' = 'warming';
let petRendererReady = false;
const pendingAudioCommands: CatAudioCommand[] = [];
let launchContext: { isFirstLaunch: boolean; prevAppLaunchAt: string | null } = {
  isFirstLaunch: false,
  prevAppLaunchAt: null,
};
let bubbleExpiryTimer: NodeJS.Timeout | null = null;
let transientReactionTimer: NodeJS.Timeout | null = null;

function isAudioSuppressed(soundSettings: CatSoundSettings): boolean {
  if (soundSettings.muteAll) return true;
  if (isWithinQuietHours(soundSettings, new Date())) return true;
  if (dashboardManager?.getWindow()?.isFullScreen()) return true;
  if (sapiVoice.getLastKnownFullscreen()) return true;
  return false;
}

function isAudioCommandStillValid(cmd: CatAudioCommand): boolean {
  const currentGen = dialogueManager.getLifecycleGenerationId();
  if (
    typeof cmd.lifecycleGenerationId === 'number' &&
    cmd.lifecycleGenerationId !== currentGen
  ) {
    return false;
  }
  if (cmd.speechRequest) {
    const expMs = Date.parse(cmd.speechRequest.expiresAt);
    if (!Number.isFinite(expMs) || Date.now() >= expMs) {
      return false;
    }
    const auth = dialogueManager.isAuthorizedForPlayback(
      cmd.speechRequest.requestId,
      cmd.speechRequest.lifecycleGenerationId
    );
    if (!auth.ok) {
      return false;
    }
  }
  return true;
}

function sendCatAudioCommand(cmd: CatAudioCommand): void {
  const stamped: CatAudioCommand = {
    ...cmd,
    lifecycleGenerationId:
      cmd.lifecycleGenerationId ?? dialogueManager.getLifecycleGenerationId(),
  };
  const petWin = petManager?.getWindow();
  if (
    !petRendererReady ||
    !petWin ||
    petWin.isDestroyed() ||
    petWin.webContents.isLoading()
  ) {
    if (stamped.command === 'stop') {
      pendingAudioCommands.length = 0;
    }
    pendingAudioCommands.push(stamped);
    return;
  }
  if (!isAudioCommandStillValid(stamped)) {
    return;
  }
  petWin.webContents.send(IPC_CHANNELS.CAT_AUDIO_COMMAND, stamped);
}

function flushPendingCatAudioCommands(): void {
  const petWin = petManager?.getWindow();
  if (!petRendererReady || !petWin || petWin.isDestroyed()) {
    return;
  }
  while (pendingAudioCommands.length > 0) {
    const nextCmd = pendingAudioCommands.shift();
    if (nextCmd && isAudioCommandStillValid(nextCmd)) {
      petWin.webContents.send(IPC_CHANNELS.CAT_AUDIO_COMMAND, nextCmd);
    }
  }
}

function isTrackingActive(): boolean {
  return activityService?.getMonitoringStatus() === 'active';
}

function buildBrowserStatusPush(): CompanionStatusPush {
  const settings = db?.getUserSettings();
  const data = activityService?.getDashboardData();
  return {
    type: 'companion_status',
    connected: true,
    tracking_enabled: settings?.trackingEnabled ?? true,
    browser_tracking_enabled: settings?.browserTrackingEnabled ?? true,
    paused: activityService?.getMonitoringStatus() === 'paused',
    today_browser_seconds: data?.todaySummary.browserActiveSeconds ?? 0,
    excluded_domains: data?.excludedDomains ?? [],
  };
}

function buildFullSnapshot(): CompanionAppStateSnapshot {
  const settings = db?.getUserSettings();
  const soundSettings = normalizeCatSoundSettings(settings);
  const suppressLoudAudio = isAudioSuppressed(soundSettings);
  const petMood = petStateManager.getMood();
  coordinator.setPetMood(petMood);
  coordinator.setPetMessage(petStateManager.getMessage());

  const activeNotification = catNotificationManager?.getActiveNotification() ?? null;
  const base = coordinator.toSnapshot(
    petManager?.isVisible() ?? false,
    activityService?.getMonitoringStatus() ?? 'starting',
    settings?.trackingEnabled ?? true,
    activityService?.getMonitoringError() ?? null,
    settings?.browserTrackingEnabled ?? true,
    activityService?.getBrowserConnectionStatus() ?? 'disconnected'
  );

  return {
    ...base,
    activeNotification,
    bubbleSide: bubbleManager?.getSide() ?? 'left',
    soundSettings,
    suppressLoudAudio,
    catAnimationState: isCatTalking
      ? 'talking'
      : activeNotification
        ? 'notification'
        : petMood === 'resting'
          ? 'idle'
          : petMood,
    speechPulse,
    voiceEngineActive: kokoroVoiceEngine.isReady()
      ? lastAudioEngineUsed === 'sapi_fallback'
        ? 'sapi_fallback'
        : 'kokoro_neural'
      : lastAudioEngineUsed,
  };
}

function broadcastAppState(): CompanionAppStateSnapshot {
  const snapshot = buildFullSnapshot();
  trayManager?.refresh(snapshot.petVisible, isTrackingActive());

  for (const win of [
    dashboardManager?.getWindow(),
    petManager?.getWindow(),
    bubbleManager?.getWindow(),
  ]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.APP_STATE_CHANGED, snapshot);
    }
  }
  return snapshot;
}

function finishManagedSpeech(
  requestId: string,
  options: { failed?: boolean; reason?: string } = {}
): void {
  const nextQueued = dialogueManager.markSpeechFinished({
    requestId,
    failed: options.failed,
    reason: options.reason,
  });
  if (nextQueued) {
    void dispatchManagedAudioCue({
      category: nextQueued.category,
      triggerReason: nextQueued.triggerReason,
      priority: nextQueued.priority,
      soundEffect: nextQueued.soundEffect,
      voiceText: nextQueued.text,
      notificationId: nextQueued.notificationId,
    });
  }
  broadcastAppState();
}

const fallbackAttemptedRequestIds = new Set<string>();

async function playSapiFallback(
  request: { requestId: string; text: string; lifecycleGenerationId: number },
  reason: string
): Promise<void> {
  if (fallbackAttemptedRequestIds.has(request.requestId)) {
    return;
  }
  fallbackAttemptedRequestIds.add(request.requestId);
  if (fallbackAttemptedRequestIds.size > 500) {
    const oldest = fallbackAttemptedRequestIds.values().next().value;
    if (typeof oldest === 'string') {
      fallbackAttemptedRequestIds.delete(oldest);
    }
  }

  const settings = normalizeCatSoundSettings(db?.getUserSettings());
  if (
    isQuitting ||
    !settings.catVoiceEnabled ||
    isAudioSuppressed(settings) ||
    settings.voiceVolume <= 0 ||
    !dialogueManager.isAuthorizedForPlayback(
      request.requestId,
      request.lifecycleGenerationId
    ).ok
  ) {
    finishManagedSpeech(request.requestId, { failed: true, reason });
    return;
  }

  lastAudioEngineUsed = 'sapi_fallback';
  dialogueManager.setActiveVoiceProvider('sapi_fallback');
  dialogueManager.markPlaybackStarted(request.requestId, 'sapi_fallback');
  broadcastAppState();
  const played = await sapiVoice.speak(request.text, settings.voiceVolume);
  finishManagedSpeech(request.requestId, {
    failed: !played,
    reason: played ? undefined : `${reason}:sapi_playback_failed`,
  });
}

async function dispatchManagedAudioCue(params: {
  category: DialogueCategory;
  triggerReason?: SpeechTriggerReason;
  priority: DialoguePriorityLevel;
  soundEffect: CatSoundEffect;
  voiceText?: string | null;
  notificationId?: string;
  explicitUserAction?: boolean;
  overrideVoiceId?: CatVoiceId;
  overrideSpeed?: number;
}): Promise<void> {
  if (isQuitting) {
    return;
  }
  const settings = db?.getUserSettings();
  const soundSettings = normalizeCatSoundSettings(settings);
  if (isAudioSuppressed(soundSettings)) {
    return;
  }

  const trimmedText = params.voiceText?.trim() ?? '';
  if (!trimmedText || !soundSettings.catVoiceEnabled || soundSettings.voiceVolume <= 0) {
    if (params.soundEffect !== 'none' && soundSettings.soundEffectsEnabled) {
      sendCatAudioCommand({
        command: params.notificationId ? 'play_notification' : 'play_sfx',
        notificationId: params.notificationId,
        soundEffect: params.soundEffect,
      });
    }
    return;
  }

  const resolvedTrigger =
    params.triggerReason ??
    mapCategoryToTriggerReason(params.category, params.explicitUserAction);

  const decision = dialogueManager.decideSpeechDispatch({
    category: params.category,
    triggerReason: resolvedTrigger,
    priority: params.priority,
    text: trimmedText,
    soundEffect: params.soundEffect,
    notificationId: params.notificationId,
    explicitUserAction: params.explicitUserAction,
    settings,
  });

  if (decision.action !== 'speak_now') {
    if (
      params.soundEffect !== 'none' &&
      params.notificationId &&
      soundSettings.soundEffectsEnabled &&
      decision.action !== 'queue'
    ) {
      sendCatAudioCommand({
        command: 'play_sfx',
        soundEffect: params.soundEffect,
      });
    }
    return;
  }

  const req = decision.request;
  const chosenVoice = params.overrideVoiceId ?? soundSettings.voiceId;
  const chosenSpeed = params.overrideSpeed ?? soundSettings.voiceSpeed;
  db?.updateUserSettings({ lastSpokenResponseAt: new Date().toISOString() });

  let wavPayload:
    | { wavDataUrl: string; durationMs: number; envelope: number[] }
    | null = null;
  if (chosenVoice !== 'sapi_fallback') {
    wavPayload = await kokoroVoiceEngine.synthesize(req.text, {
      voiceId: chosenVoice,
      speed: chosenSpeed,
    });
  }

  if (
    isQuitting ||
    !dialogueManager.isAuthorizedForPlayback(req.requestId, req.lifecycleGenerationId).ok
  ) {
    return;
  }

  if (wavPayload) {
    lastAudioEngineUsed = 'kokoro_neural';
    dialogueManager.setActiveVoiceProvider('kokoro_neural');
    dialogueManager.markPlaybackStarted(req.requestId, 'kokoro_neural');
    if (req.notificationId) {
      sendCatAudioCommand({
        command: 'play_notification',
        notificationId: req.notificationId,
        speechId: req.requestId,
        speechRequest: req,
        lifecycleGenerationId: req.lifecycleGenerationId,
        soundEffect: req.soundEffect,
        voiceText: req.text,
        wavDataUrl: wavPayload.wavDataUrl,
        durationMs: wavPayload.durationMs,
        envelope: wavPayload.envelope,
      });
    } else {
      sendCatAudioCommand({
        command: 'play_wav_speech',
        speechId: req.requestId,
        speechRequest: req,
        lifecycleGenerationId: req.lifecycleGenerationId,
        voiceText: req.text,
        wavDataUrl: wavPayload.wavDataUrl,
        durationMs: wavPayload.durationMs,
        envelope: wavPayload.envelope,
      });
    }
    broadcastAppState();
    return;
  }

  // SAPI runs in the main process, so fallback remains audible while the dashboard
  // is minimized or the pet renderer is restarting. Completion comes from the OS worker.
  void playSapiFallback(req, 'kokoro_synthesis_unavailable');
}

function presentCatNotification(
  input: CreateCatNotificationInput,
  options: {
    category?: DialogueCategory;
    triggerReason?: SpeechTriggerReason;
    explicitUserAction?: boolean;
  } = {}
): CatNotification | null {
  if (!catNotificationManager) {
    return null;
  }
  const { notification, shouldPlayAudio } = catNotificationManager.dispatch(input);
  if (!notification) {
    return null;
  }

  // Keep the floating Cat visible above normal desktop windows; never auto-open Dashboard.
  petManager?.show();
  db?.updateUserSettings({ petVisible: true });

  const petWin = petManager?.getWindow();
  if (petWin && !petWin.isDestroyed()) {
    bubbleManager?.show(petWin.getBounds());
  }

  if (updateCheckTimer) {
    clearTimeout(updateCheckTimer);
    updateCheckTimer = null;
  }
  if (bubbleExpiryTimer) {
    clearTimeout(bubbleExpiryTimer);
    bubbleExpiryTimer = null;
  }
  if (notification.expiresAt) {
    const msLeft = Math.max(1000, Date.parse(notification.expiresAt) - Date.now());
    bubbleExpiryTimer = setTimeout(() => {
      bubbleManager?.hide();
      broadcastAppState();
    }, msLeft);
    bubbleExpiryTimer.unref?.();
  }

  const settings = db?.getUserSettings();
  const soundSettings = normalizeCatSoundSettings(settings);
  if (shouldPlayAudio && !isAudioSuppressed(soundSettings)) {
    catNotificationManager.markSoundPlayed(notification.id);
    const category: DialogueCategory =
      options.category ??
      (notification.type === 'daily_review'
        ? 'daily_review'
        : notification.type === 'goal_completed'
          ? 'goal_completed'
          : notification.type === 'startup_greeting'
            ? 'startup'
            : notification.type === 'tracking_paused'
              ? 'tracking_paused'
              : 'returning');
    const priority: DialoguePriorityLevel =
      notification.type === 'daily_review' ? 'high' : notification.priority;
    void dispatchManagedAudioCue({
      category,
      triggerReason: options.triggerReason,
      priority,
      soundEffect: notification.soundEffect,
      voiceText: notification.voiceText,
      notificationId: notification.id,
      explicitUserAction: options.explicitUserAction,
    });
  }

  broadcastAppState();
  return notification;
}

function broadcastDailyReport(report: DailyReport): void {
  for (const win of [dashboardManager?.getWindow(), petManager?.getWindow()]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.DAILY_REPORT_UPDATED, report);
    }
  }
}

function broadcastActivityData(data: ActivityDashboardData): void {
  const todayKey = formatLocalDateKey();
  for (const goal of data.goals) {
    const milestoneKey = `${todayKey}:${goal.id}`;
    if (
      !celebratedGoalKeys.has(milestoneKey) &&
      goal.trackedSecondsToday >= goal.targetMinutes * 60 &&
      goal.targetMinutes > 0
    ) {
      celebratedGoalKeys.add(milestoneKey);
      petStateManager.triggerGoalMilestone(goal.title);
      const settings = db?.getUserSettings();
      const soundSettings = normalizeCatSoundSettings(settings);
      const builtGoal = dialogueManager.buildEventNotification({
        type: 'goal_completed',
        reportDate: milestoneKey,
        goalTitle: goal.title,
        durationSeconds: soundSettings.notificationDurationSeconds,
        settings,
      });
      if (builtGoal.eligible) {
        presentCatNotification(builtGoal.notificationInput, {
          category: 'goal_completed',
          triggerReason: builtGoal.triggerReason ?? 'meaningful_goal_milestone',
        });
      }
    }
  }

  broadcastAppState();
  browserPipeServer?.broadcastStatus(buildBrowserStatusPush());
  for (const win of [dashboardManager?.getWindow(), petManager?.getWindow()]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.ACTIVITY_DATA_UPDATED, data);
    }
  }
}

const controller: CompanionIpcController = {
  openDashboard: (section?: NavSection) => {
    if (section) {
      coordinator.setActiveSection(section);
    }
    dashboardManager?.openOrFocus(section);
    return broadcastAppState();
  },
  navigateDashboard: (section: NavSection) => {
    coordinator.setActiveSection(section);
    dashboardManager?.openOrFocus(section);
    return broadcastAppState();
  },
  showPet: () => {
    petManager?.show();
    db?.updateUserSettings({ petVisible: true });
    return broadcastAppState();
  },
  hidePet: () => {
    petManager?.hide();
    db?.updateUserSettings({ petVisible: false });
    return broadcastAppState();
  },
  setPetVisible: (visible: boolean) => {
    petManager?.setVisible(visible);
    db?.updateUserSettings({ petVisible: visible });
    return broadcastAppState();
  },
  setPetMood: (mood: PetMood) => {
    petStateManager.setManualMood(mood);
    return broadcastAppState();
  },
  movePetBy: (deltaX: number, deltaY: number) => {
    return petManager?.moveBy(deltaX, deltaY) ?? null;
  },
  getAppState: () => buildFullSnapshot(),
  dismissInvitation: () => {
    coordinator.dismissInvitationForSession();
    const pendingDate =
      coordinator.getPendingReviewDate() ?? formatLocalDateKey();
    db?.updateUserSettings({ lastDismissedReviewDate: pendingDate });
    const active = catNotificationManager?.getActiveNotification();
    if (active) {
      catNotificationManager?.dismiss(active.id);
    }
    bubbleManager?.hide();
    dialogueManager.clearSpeechQueue('invitation_dismissed');
    sendCatAudioCommand({ command: 'stop' });
    sapiVoice.stop();
    return broadcastAppState();
  },
  acceptInvitation: () => {
    coordinator.acceptInvitation();
    petStateManager.triggerWakeUpReaction();
    const active = catNotificationManager?.getActiveNotification();
    if (active) {
      catNotificationManager?.dismiss(active.id);
    }
    bubbleManager?.hide();
    dashboardManager?.openOrFocus('review');
    return broadcastAppState();
  },
  triggerDemoInvitation: () => {
    const todayKey = formatLocalDateKey();
    coordinator.triggerDemoInvitation(todayKey);
    petStateManager.setDailyReviewReady(todayKey);
    if (catNotificationManager) {
      const soundSettings = normalizeCatSoundSettings(db?.getUserSettings());
      // Interactive manual test trigger uses a fresh unique key so the user can preview repeatedly.
      presentCatNotification(
        {
          ...catNotificationManager.buildDailyReviewNotification(
            todayKey,
            soundSettings.notificationDurationSeconds
          ),
          dedupeKey: `daily_review_preview:${Date.now()}`,
        },
        {
          explicitUserAction: true,
          triggerReason: 'explicitly_requested_voice_preview',
        }
      );
    }
    return broadcastAppState();
  },
  getActivityData: (filters?: ActivityFilterOptions) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.getDashboardData(filters);
  },
  pauseTracking: () => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.pause();
  },
  resumeTracking: () => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.resume();
  },
  setTrackingEnabled: (enabled: boolean) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.setTrackingEnabled(enabled);
  },
  updateMonitorSettings: (update: MonitorSettingsUpdate) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.updateMonitorSettings(update);
  },
  setBrowserTrackingEnabled: (enabled: boolean) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.setBrowserTrackingEnabled(enabled);
  },
  clearBrowserHistory: () => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.clearBrowserHistory();
  },
  setClassification: (input: ClassificationUpdateInput) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.setClassification(input);
  },
  resetClassification: (targetType, targetIdentifier) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.resetClassification(targetType, targetIdentifier);
  },
  upsertDomainRule: (rule: DomainRuleInput) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.upsertDomainRule(rule);
  },
  deleteDomainRule: (domainPattern: string) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.deleteDomainRule(domainPattern);
  },
  createGoal: (input: GoalCreateInput) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.createGoal(input);
  },
  updateGoal: (input: GoalUpdateInput) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.updateGoal(input);
  },
  deleteGoal: (goalId: string) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.deleteGoal(goalId);
  },
  setGoalMappings: (input: GoalMappingsUpdateInput) => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.setGoalMappings(input);
  },
  registerNativeHost: (extensionId: string) => {
    const manifestPath = join(
      app.getPath('userData'),
      'native-messaging',
      `${NATIVE_HOST_NAME}.json`
    );
    const hostExePath = resolveNativeHostBinaryPath(appRootDir);
    const result = registerNativeMessagingHostWindows({
      manifestPath,
      hostExePath,
      extensionId,
    });
    if (activityService) {
      broadcastActivityData(activityService.getDashboardData());
    }
    return result;
  },
  generateDailyReport: async (reportDate?: string, options?: { forceRegenerate?: boolean }) => {
    if (!insightGeneratorService) {
      throw new Error('Insight generator is not initialized');
    }
    const targetDate = reportDate ?? formatLocalDateKey();
    const report = await insightGeneratorService.generateDailyReport(
      targetDate,
      options
    );
    petStateManager.setDailyReviewReady(report.reportDate);
    coordinator.markDailyReviewAvailable(report.reportDate, false);
    broadcastDailyReport(report);
    broadcastAppState();
    return report;
  },
  getDailyReports: (limit?: number, filter?: InsightsTrendFilter) => {
    if (!reportsRepo) {
      return [];
    }
    let startDate = filter?.startDate;
    let endDate = filter?.endDate;
    const todayKey = formatLocalDateKey();
    if (filter?.preset === 'today') {
      startDate = todayKey;
      endDate = todayKey;
    } else if (filter?.preset === 'yesterday') {
      const yest = shiftLocalDateKey(todayKey, -1);
      startDate = yest;
      endDate = yest;
    } else if (filter?.preset === 'last7days') {
      startDate = shiftLocalDateKey(todayKey, -6);
      endDate = todayKey;
    } else if (filter?.preset === 'last30days') {
      startDate = shiftLocalDateKey(todayKey, -29);
      endDate = todayKey;
    }
    return reportsRepo.listDailyReports({ limit, startDate, endDate });
  },
  getDailyReport: (reportDate: string) => {
    return reportsRepo?.getDailyReportByDate(reportDate) ?? null;
  },
  generateWeeklyReport: async (weekStartDate?: string) => {
    if (!insightGeneratorService) {
      throw new Error('Insight generator is not initialized');
    }
    return insightGeneratorService.generateWeeklyReport(
      weekStartDate ?? formatLocalDateKey()
    );
  },
  getWeeklyReports: (limit?: number) => {
    return reportsRepo?.listWeeklyReports(limit) ?? [];
  },
  updateRecommendationStatus: (recommendationId, status) => {
    if (!reportsRepo) {
      throw new Error('Reports repository is not initialized');
    }
    return reportsRepo.updateRecommendationStatus(recommendationId, status);
  },
  getAiSettings: () => {
    if (!reportsRepo) {
      throw new Error('Reports repository is not initialized');
    }
    return reportsRepo.getAiSettings();
  },
  updateAiSettings: (input) => {
    if (!reportsRepo) {
      throw new Error('Reports repository is not initialized');
    }
    return reportsRepo.updateAiSettings(input);
  },
  setAiApiKey: (apiKey: string) => {
    if (!reportsRepo) {
      throw new Error('Reports repository is not initialized');
    }
    const encrypted = credentialStore.encryptSecret(apiKey);
    return reportsRepo.setEncryptedApiKey(encrypted);
  },
  clearAiApiKey: () => {
    if (!reportsRepo) {
      throw new Error('Reports repository is not initialized');
    }
    return reportsRepo.setEncryptedApiKey(null);
  },
  deleteAiReports: () => {
    if (!reportsRepo) {
      return { clearedCount: 0 };
    }
    const clearedCount = reportsRepo.deleteAiReports();
    return { clearedCount };
  },
  updateReviewTime: (reviewTimeLocal: string) => {
    if (!db || !activityService) {
      throw new Error('Database is not initialized');
    }
    db.updateUserSettings({ reviewTimeLocal });
    const data = activityService.getDashboardData();
    broadcastActivityData(data);
    return data;
  },
  actOnNotification: (notificationId: string, actionId: string) => {
    const active = catNotificationManager?.getActiveNotification();
    const action = active?.actions.find((a) => a.id === actionId);
    catNotificationManager?.dismiss(notificationId);
    bubbleManager?.hide();
    sendCatAudioCommand({ command: 'stop' });
    sapiVoice.stop();

    if (action?.kind === 'dismiss') {
      if (active?.type === 'daily_review') {
        const reviewDate = active.dedupeKey.split(':')[1] ?? formatLocalDateKey();
        coordinator.dismissInvitationForSession();
        db?.updateUserSettings({ lastDismissedReviewDate: reviewDate });
      }
      return broadcastAppState();
    }

    const targetSection: NavSection =
      action?.targetSection ??
      (active?.type === 'goal_completed' ? 'goals' : 'review');
    coordinator.acceptInvitation();
    coordinator.setActiveSection(targetSection);
    petStateManager.triggerWakeUpReaction();
    dashboardManager?.openOrFocus(targetSection);
    return broadcastAppState();
  },
  dismissCatNotification: (notificationId: string) => {
    const dismissed = catNotificationManager?.dismiss(notificationId);
    if (dismissed?.type === 'daily_review') {
      const reviewDate = dismissed.dedupeKey.split(':')[1] ?? formatLocalDateKey();
      coordinator.dismissInvitationForSession();
      db?.updateUserSettings({ lastDismissedReviewDate: reviewDate });
    }
    bubbleManager?.hide();
    dialogueManager.clearSpeechQueue();
    sendCatAudioCommand({ command: 'stop' });
    sapiVoice.stop();
    return broadcastAppState();
  },
  triggerCatNotification: (type: CatNotificationType, reportDate?: string) => {
    const settings = db?.getUserSettings();
    const soundSettings = normalizeCatSoundSettings(settings);
    if (type === 'startup_greeting') {
      const built = dialogueManager.evaluateStartupGreeting({
        settings: settings!,
        isFirstLaunch: false,
        prevAppLaunchAt: launchContext.prevAppLaunchAt,
        isPreview: true,
      });
      if (built.notificationInput) {
        petStateManager.setTransientReaction('happy', null, 4000);
        return presentCatNotification(built.notificationInput, {
          category: built.category ?? 'startup',
          explicitUserAction: true,
        });
      }
      return null;
    }

    const built = dialogueManager.buildEventNotification({
      type,
      reportDate,
      durationSeconds: soundSettings.notificationDurationSeconds,
      settings,
    });
    return presentCatNotification(
      {
        ...built.notificationInput,
        dedupeKey: `manual:${type}:${Date.now()}`,
      },
      { explicitUserAction: true }
    );
  },
  updateCatSoundSettings: (updates: CatSoundSettingsUpdate) => {
    if (!db || !activityService) {
      throw new Error('Database is not initialized');
    }
    db.updateUserSettings(updates);
    if (updates.muteAll) {
      dialogueManager.clearSpeechQueue();
      sendCatAudioCommand({ command: 'stop' });
      sapiVoice.stop();
    }
    const data = activityService.getDashboardData();
    broadcastActivityData(data);
    return data;
  },
  testCatVoice: (text?: string) => {
    petManager?.show();
    const spoken = text?.trim() || dialogueManager.getAuditionSentence();
    void dispatchManagedAudioCue({
      category: 'explicit_test',
      triggerReason: 'explicitly_requested_voice_preview',
      priority: 'high',
      soundEffect: 'none',
      voiceText: spoken,
      explicitUserAction: true,
    });
  },
  auditionCatVoice: async (voiceId: CatVoiceId, voiceSpeed?: number) => {
    petManager?.show();
    await dispatchManagedAudioCue({
      category: 'audition',
      triggerReason: 'explicitly_requested_voice_preview',
      priority: 'high',
      soundEffect: 'none',
      voiceText: dialogueManager.getAuditionSentence(),
      explicitUserAction: true,
      overrideVoiceId: voiceId,
      overrideSpeed: voiceSpeed,
    });
  },
  getTrackingDiagnostics: () => {
    return activityService?.getTrackingDiagnostics() ?? null;
  },
  getSpeechDiagnostics: () => {
    return dialogueManager.getDiagnosticsSnapshot();
  },
  completeOnboarding: (input) => {
    if (!db || !activityService) {
      throw new Error('Database is not initialized');
    }
    const updates: Parameters<CompanionSqliteDatabase['updateUserSettings']>[0] = {
      onboardingCompleted: true,
    };
    if (typeof input?.trackingEnabled === 'boolean') {
      updates.trackingEnabled = input.trackingEnabled;
    }
    if (typeof input?.browserTrackingEnabled === 'boolean') {
      updates.browserTrackingEnabled = input.browserTrackingEnabled;
    }
    if (typeof input?.crashReportingOptIn === 'boolean') {
      updates.crashReportingOptIn = input.crashReportingOptIn;
    }
    db.updateUserSettings(updates);
    if (input?.trackingEnabled === false && isTrackingActive()) {
      activityService.pause();
    } else if (input?.trackingEnabled === true && !isTrackingActive()) {
      activityService.resume();
    }
    const data = activityService.getDashboardData();
    broadcastActivityData(data);
    return data;
  },
  setCrashReportingOptIn: (optIn: boolean) => {
    if (!db || !activityService) {
      throw new Error('Database is not initialized');
    }
    db.updateUserSettings({ crashReportingOptIn: optIn });
    const data = activityService.getDashboardData();
    broadcastActivityData(data);
    return data;
  },
  getReleaseMetadata: () => {
    const userDataDir = app.getPath('userData');
    const paths = resolveExtensionResourcePaths();
    return {
      version: app.getVersion(),
      isPackaged: app.isPackaged,
      userDataDir,
      databasePath: currentDbPath || join(userDataDir, 'companion.db'),
      extensionResourcePath: paths.extensionResourcePath,
      extensionPackagePath: paths.extensionPackagePath,
      nativeHostBinaryPath: resolveNativeHostBinaryPath(appRootDir),
    };
  },
  openExtensionFolder: async () => {
    const { extensionResourcePath } = resolveExtensionResourcePaths();
    if (!existsSync(extensionResourcePath)) {
      return {
        ok: false,
        error: `Extension folder not found at ${extensionResourcePath}`,
      };
    }
    const errMsg = await shell.openPath(extensionResourcePath);
    if (errMsg) {
      return { ok: false, error: errMsg };
    }
    return { ok: true, path: extensionResourcePath };
  },
  getUpdateStatus: () => updateService?.getStatus() ?? null,
  checkForUpdates: async () => (updateService ? updateService.checkForUpdates() : null),
  downloadUpdate: async () => (updateService ? updateService.downloadUpdate() : null),
  installUpdate: () =>
    updateService?.installAndRestart() ?? {
      ok: false,
      message: 'Update service is not initialized.',
    },
  getDiagnosticsBundle: () => buildCurrentDiagnosticsBundle(),
  exportDiagnostics: async () => {
    const bundle = buildCurrentDiagnosticsBundle();
    if (!bundle) {
      return { ok: false, error: 'Diagnostics manager is not initialized.' };
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    const parentWin = dashboardManager?.getWindow();
    const saveOpts = {
      title: 'Export Sanitized COMPANION Diagnostics',
      defaultPath: join(app.getPath('documents'), `companion-diagnostics-${dateStamp}.json`),
      filters: [{ name: 'JSON Diagnostics', extensions: ['json'] }],
    };
    const result = parentWin
      ? await dialog.showSaveDialog(parentWin, saveOpts)
      : await dialog.showSaveDialog(saveOpts);
    if (result.canceled || !result.filePath) {
      return { ok: false, cancelled: true };
    }
    try {
      writeFileSync(result.filePath, JSON.stringify(bundle, null, 2), 'utf8');
      diagnosticsManager?.log('info', 'diagnostics', `Exported diagnostic bundle.`);
      return { ok: true, filePath: result.filePath };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: msg };
    }
  },
  testNotificationSound: (effect?: CatSoundEffect) => {
    petManager?.show();
    sendCatAudioCommand({
      command: 'play_sfx',
      soundEffect: effect ?? 'notification_chime',
    });
  },
  reportCatTalkingState: (talking: boolean) => {
    isCatTalking = talking;
    if (!talking) {
      const diag = dialogueManager.getDiagnosticsSnapshot();
      // Only browser fallback relies on visual talking-state stop as speech completion.
      // Kokoro WAV playback must settle via reportCatSpeechPlayback('completed' | 'failed')
      // so a WAV playback error can still trigger Windows SAPI fallback once.
      if (diag.activeRequestId && diag.activeVoiceProvider === 'browser_fallback') {
        finishManagedSpeech(diag.activeRequestId);
      }
    }
    broadcastAppState();
  },
  reportCatSpeechPlayback: (report) => {
    const authorized = dialogueManager.isAuthorizedForPlayback(
      report.requestId,
      report.lifecycleGenerationId
    );
    if (!authorized.ok) {
      return;
    }
    if (report.phase === 'started') {
      lastAudioEngineUsed = 'kokoro_neural';
      dialogueManager.markPlaybackStarted(report.requestId, 'kokoro_neural');
      broadcastAppState();
      return;
    }
    if (report.phase === 'completed') {
      finishManagedSpeech(report.requestId);
      return;
    }
    // Audio generation is not playback. A renderer playback failure must be
    // surfaced and retried through the independent Windows SAPI worker.
    void playSapiFallback(
      {
        requestId: report.requestId,
        text: dialogueManager.getActiveSpeechText() ?? '',
        lifecycleGenerationId: report.lifecycleGenerationId,
      },
      report.reason ?? 'renderer_wav_playback_failed'
    );
  },
  speakOfflineFallback: (
    text: string,
    volume: number,
    meta?: { requestId?: string; lifecycleGenerationId?: number }
  ) => {
    const soundSettings = normalizeCatSoundSettings(db?.getUserSettings());
    if (isQuitting || !soundSettings.catVoiceEnabled || isAudioSuppressed(soundSettings)) {
      return Promise.resolve(false);
    }
    // Single Speech Authority enforcement: reject offline SAPI calls without an authorized Main SpeechRequest.
    if (
      !meta?.requestId ||
      !dialogueManager.isAuthorizedForPlayback(meta.requestId, meta.lifecycleGenerationId).ok
    ) {
      return Promise.resolve(false);
    }
    return sapiVoice.speak(text, volume);
  },
  stopOfflineSpeech: () => {
    dialogueManager.clearSpeechQueue('renderer_stop_offline_speech');
    sapiVoice.stop();
    isCatTalking = false;
    broadcastAppState();
  },
  notifyPetReady: () => {
    petRendererReady = true;
    dialogueManager.setRegisteredListenerCount(1);
    flushPendingCatAudioCommands();
    void evaluateAndRunStartupGreeting();
  },
  catInteracted: () => {
    // Ordinary clicks perform a subtle visual reaction ONLY (no repetitive spoken greetings)
    // and open/focus the existing Dashboard without creating duplicates.
    dialogueManager.handleOrdinaryCatClick();
    if (transientReactionTimer) {
      clearTimeout(transientReactionTimer);
      transientReactionTimer = null;
    }
    petStateManager.setTransientReaction('curious', null, 450);
    broadcastAppState();

    transientReactionTimer = setTimeout(() => {
      petStateManager.setTransientReaction('happy', null, 1500);
      broadcastAppState();
      transientReactionTimer = setTimeout(() => {
        if (activityService && petStateManager.getMood() !== 'celebrating') {
          petStateManager.setTransientReaction('resting', null, 50);
          broadcastAppState();
        }
      }, 1550);
      transientReactionTimer.unref?.();
    }, 320);
    transientReactionTimer.unref?.();

    const soundSettings = normalizeCatSoundSettings(db?.getUserSettings());
    if (!isAudioSuppressed(soundSettings) && soundSettings.soundEffectsEnabled) {
      sendCatAudioCommand({ command: 'play_sfx', soundEffect: 'soft_idle' });
    }

    dashboardManager?.openOrFocus();
    return broadcastAppState();
  },
  previewStartupGreeting: () => {
    if (!db) {
      return null;
    }
    const settings = db.getUserSettings();
    const built = dialogueManager.evaluateStartupGreeting({
      settings,
      isFirstLaunch: false,
      prevAppLaunchAt: launchContext.prevAppLaunchAt,
      isPreview: true,
    });
    if (!built.notificationInput) {
      return null;
    }
    petStateManager.setTransientReaction('happy', null, 4000);
    return presentCatNotification(built.notificationInput, {
      category: built.category ?? 'startup',
      explicitUserAction: true,
    });
  },
  openPetContextMenu: () => {
    const petWin = petManager?.getWindow();
    if (!petWin || petWin.isDestroyed()) {
      return;
    }
    const trackingActive = isTrackingActive();
    const menu = Menu.buildFromTemplate([
      {
        label: 'Open Dashboard',
        click: () => controller.openDashboard(),
      },
      {
        label: trackingActive ? 'Pause Tracking' : 'Resume Tracking',
        click: () => {
          if (trackingActive) {
            controller.pauseTracking?.();
          } else {
            controller.resumeTracking?.();
          }
        },
      },
      {
        label: 'Hide Pet',
        click: () => controller.hidePet(),
      },
      { type: 'separator' },
      {
        label: 'Settings',
        click: () => controller.navigateDashboard('settings'),
      },
    ]);
    menu.popup({ window: petWin });
  },
};

function resolveExtensionResourcePaths(): {
  extensionResourcePath: string;
  extensionPackagePath: string | null;
} {
  const packagedExt =
    app.isPackaged && typeof process.resourcesPath === 'string'
      ? join(process.resourcesPath, 'extension')
      : '';
  const extensionResourcePath =
    packagedExt && existsSync(packagedExt)
      ? packagedExt
      : join(appRootDir, 'extension/dist');

  const packageDir =
    app.isPackaged && typeof process.resourcesPath === 'string'
      ? join(process.resourcesPath, 'extension-package')
      : join(appRootDir, 'dist/extension');

  let extensionPackagePath: string | null = null;
  if (existsSync(packageDir)) {
    const zipMatch = readdirSync(packageDir).find(
      (f) => f.startsWith('companion-chrome-extension-') && f.endsWith('.zip')
    );
    if (zipMatch) {
      extensionPackagePath = join(packageDir, zipMatch);
    }
  }
  return { extensionResourcePath, extensionPackagePath };
}

function resolveDashboardIconPath(): string | undefined {
  const candidates = [
    join(appRootDir, 'build/icon.png'),
    join(appRootDir, 'build/icon.ico'),
  ];
  return candidates.find((p) => existsSync(p));
}

function buildCurrentDiagnosticsBundle() {
  if (!diagnosticsManager) {
    return null;
  }
  const settings = db?.getUserSettings();
  const persist = db?.getPersistenceStatus();
  const trackDiag = activityService?.getTrackingDiagnostics();
  return diagnosticsManager.buildSanitizedBundle({
    monitoringStatus: activityService?.getMonitoringStatus() ?? 'starting',
    databaseInitialized: Boolean(db),
    lastPersistAt: persist?.lastPersistAt ?? null,
    lastPersistError: persist?.lastPersistError ?? null,
    extensionStatus: activityService?.getBrowserConnectionStatus() ?? 'disconnected',
    lastHeartbeatAt: trackDiag?.lastHeartbeatAt ?? null,
    updateStatus: updateService?.getStatus() ?? {
      status: 'unconfigured',
      currentVersion: app.getVersion(),
      availableVersion: null,
      releaseDate: null,
      progressPercent: null,
      downloadedVersion: null,
      message: 'Update service unavailable',
      isConfigured: false,
      feedUrl: null,
      lastCheckedAt: null,
    },
    crashReportingOptIn: settings?.crashReportingOptIn ?? false,
  });
}

function installSecurityHeaders(): void {
  const csp = buildContentSecurityPolicy(devServerUrl);
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });
}

async function initializeCompanionApp(): Promise<void> {
  installSecurityHeaders();

  const userDataDir = app.getPath('userData');
  const dbPath = join(userDataDir, 'companion.db');
  currentDbPath = dbPath;

  diagnosticsManager = new DiagnosticsManager({
    userDataDir,
    appVersion: app.getVersion(),
    isPackaged: app.isPackaged,
  });
  diagnosticsManager.log('info', 'lifecycle', `Starting COMPANION v${app.getVersion()}`);

  process.on('uncaughtException', (err) => {
    diagnosticsManager?.recordUnhandledError('main.uncaughtException', err);
  });
  process.on('unhandledRejection', (reason) => {
    diagnosticsManager?.recordUnhandledError('main.unhandledRejection', reason);
  });
  app.on('render-process-gone', (_evt, _wc, details) => {
    diagnosticsManager?.log('error', 'renderer', `render-process-gone: ${details.reason}`);
  });
  app.on('child-process-gone', (_evt, details) => {
    diagnosticsManager?.log(
      'error',
      'child-process',
      `child-process-gone (${details.type}): ${details.reason}`
    );
  });

  const nativeManifestPath = join(
    userDataDir,
    'native-messaging',
    `${NATIVE_HOST_NAME}.json`
  );

  db = new CompanionSqliteDatabase(dbPath);
  await db.initialize();
  const initialSettings = db.getUserSettings();
  launchContext = {
    isFirstLaunch: !initialSettings.lastAppLaunchAt,
    prevAppLaunchAt: initialSettings.lastAppLaunchAt ?? null,
  };
  db.updateUserSettings({ lastAppLaunchAt: new Date().toISOString() });

  reportsRepo = new ReportsRepository(db);
  catNotificationManager = new CatNotificationManager(db);

  updateService = new UpdateService({
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    userDataDir,
    databasePath: dbPath,
    prepareForRestart: () => {
      performGracefulShutdown();
      db?.close();
    },
    onStatusChanged: (status) => {
      const dash = dashboardManager?.getWindow();
      if (dash && !dash.isDestroyed()) {
        dash.webContents.send(IPC_CHANNELS.UPDATE_STATUS_CHANGED, status);
      }
    },
    onLogError: (msg) => diagnosticsManager?.log('error', 'updater', msg),
  });

  sapiVoice.setEventListener((speechEvent) => {
    const petWin = petManager?.getWindow();
    if (petWin && !petWin.isDestroyed()) {
      petWin.webContents.send(IPC_CHANNELS.CAT_SPEECH_EVENT, speechEvent);
    }
    if (speechEvent.phase === 'start') {
      isCatTalking = true;
      speechPulse += 1;
      broadcastAppState();
    } else if (speechEvent.phase === 'boundary') {
      speechPulse += 1;
    } else if (speechEvent.phase === 'end' || speechEvent.phase === 'error') {
      isCatTalking = false;
      broadcastAppState();
    }
  });
  const initialSoundSettings = normalizeCatSoundSettings(initialSettings);
  kokoroVoiceEngine.setCacheDir(join(userDataDir, 'models', 'kokoro'));
  if (!initialSoundSettings.muteAll && initialSoundSettings.catVoiceEnabled) {
    void sapiVoice.warmUp();
    void kokoroVoiceEngine.warmUp().then((ready) => {
      if (ready) {
        lastAudioEngineUsed = 'kokoro_neural';
        dialogueManager.setActiveVoiceProvider('kokoro_neural');
        broadcastAppState();
      }
    });
  }
  dialogueManager.setLifecycleReady();

  dailyAggregationService = new DailyAggregationService({
    getSessionsOverlappingWindow: (startIso, endIso) =>
      db!.getSessionsOverlappingWindow(startIso, endIso),
    getBrowserSessionsOverlappingWindow: (startIso, endIso) =>
      db!.getBrowserSessionsOverlappingWindow(startIso, endIso),
    getApplicationsMetadataMap: () => db!.getApplicationsMetadataMap(),
    getClassifications: () => db!.getClassifications(),
    getDomainRules: () => db!.getDomainRules(),
    getGoals: (startIso, nowIso) => db!.getGoals(startIso, nowIso),
    isTrackingEnabled: () => db!.getUserSettings().trackingEnabled,
    getDailyReportByDate: (dateKey) =>
      reportsRepo?.getDailyReportByDate(dateKey) ?? null,
  });

  const providerFactory = new AiProviderFactory({
    credentialStore,
    getEncryptedApiKey: () => reportsRepo?.getEncryptedApiKey() ?? null,
  });

  insightGeneratorService = new InsightGeneratorService({
    reportsRepo,
    dailyAggregation: dailyAggregationService,
    providerFactory,
    timezoneProvider: getSystemTimezone,
  });

  reviewSchedulerService = new DailyReviewSchedulerService({
    reportsRepo,
    insightGenerator: insightGeneratorService,
    hasActivityOnDate: (_dateKey, startIso, endIso) =>
      (db?.getSessionsOverlappingWindow(startIso, endIso).length ?? 0) > 0,
    isTrackingEnabled: () => db?.getUserSettings().trackingEnabled ?? true,
    getReviewTimeLocal: () => db?.getUserSettings().reviewTimeLocal ?? '22:00',
    getLastDismissedReviewDate: () =>
      db?.getUserSettings().lastDismissedReviewDate ?? null,
    onReportGenerated: (report, notifyUser) => {
      petStateManager.setDailyReviewReady(report.reportDate);
      coordinator.markDailyReviewAvailable(report.reportDate, notifyUser);
      broadcastDailyReport(report);
      if (notifyUser && catNotificationManager) {
        const settings = db?.getUserSettings();
        const built = dialogueManager.buildEventNotification({
          type: 'daily_review',
          reportDate: report.reportDate,
          durationSeconds: 0,
          settings,
        });
        // Show floating Cat + attached speech bubble cleanly WITHOUT opening/focusing Dashboard.
        presentCatNotification(built.notificationInput, {
          category: 'daily_review',
          triggerReason: 'genuine_daily_review_notification',
        });
      }
      broadcastAppState();
    },
    onReportFailed: (_dateKey, errorMsg) => {
      petStateManager.setReportFailed(errorMsg);
      broadcastAppState();
    },
    onNotificationClick: () => {
      coordinator.acceptInvitation();
      dashboardManager?.openOrFocus('review');
      broadcastAppState();
    },
    desktopNotification: {
      isSupported: () => Notification.isSupported(),
      showReviewReadyNotification: (opts) => {
        const notification = new Notification({
          title: opts.title,
          body: opts.body,
        });
        notification.on('click', () => opts.onClick());
        notification.show();
      },
    },
  });

  activityService = new ActivityMonitorService({
    db,
    petStateManager,
    isDev: !app.isPackaged,
    sidecarBinaryPath: resolveDefaultSidecarPath(appRootDir),
    isBrowserPipeConnected: () => browserPipeServer?.hasAuthenticatedClient() ?? false,
    isNativeHostManifestPresent: () => isNativeHostManifestPresent(nativeManifestPath),
    onDataUpdated: (data) => {
      broadcastActivityData(data);
    },
    onCompanionEvent: (evt) => {
      const settings = db?.getUserSettings();
      const soundSettings = normalizeCatSoundSettings(settings);
      if (evt === 'tracking_paused') {
        const built = dialogueManager.buildEventNotification({
          type: 'tracking_paused',
          durationSeconds: soundSettings.notificationDurationSeconds,
          settings,
        });
        petStateManager.setTransientReaction(
          'concerned',
          built.notificationInput.message,
          2600
        );
        broadcastAppState();
        presentCatNotification(built.notificationInput, {
          category: 'tracking_paused',
        });
      } else if (evt === 'user_returned') {
        const built = dialogueManager.buildEventNotification({
          type: 'activity_insight',
          durationSeconds: soundSettings.notificationDurationSeconds,
          settings,
        });
        if (built.eligible) {
          presentCatNotification(built.notificationInput, {
            category: 'returning',
            triggerReason: 'explicitly_configured_return_greeting',
          });
        }
      }
    },
  });

  browserPipeServer = new BrowserPipeServer({
    userDataDir,
    onBrowserEvent: (event) => {
      activityService?.ingestBrowserEvent(event);
    },
    onControlCommand: (command) => {
      if (command === 'open_dashboard') {
        controller.openDashboard('activity');
      } else if (command === 'pause') {
        controller.pauseTracking?.();
      } else if (command === 'resume') {
        controller.resumeTracking?.();
      }
    },
    getStatusPayload: () => buildBrowserStatusPush(),
  });
  await browserPipeServer.start();

  petManager = new PetWindowManager({
    preloadPath,
    petHtmlPath: rendererPetPath,
    devServerUrl,
    initialVisible: initialSettings.petVisible,
    initialPosition: {
      x: initialSettings.petX,
      y: initialSettings.petY,
    },
    onVisibilityChanged: (visible) => {
      if (!visible) {
        bubbleManager?.hide();
      } else if (catNotificationManager?.getActiveNotification()) {
        const petWin = petManager?.getWindow();
        if (petWin && !petWin.isDestroyed()) {
          bubbleManager?.show(petWin.getBounds());
        }
      }
      broadcastAppState();
    },
    onPositionChanged: (pos) => {
      db?.updateUserSettings({ petX: pos.x, petY: pos.y });
      bubbleManager?.anchorToPet({
        x: pos.x,
        y: pos.y,
        width: PET_WINDOW_WIDTH,
        height: PET_WINDOW_HEIGHT,
      });
    },
  });

  bubbleManager = new BubbleWindowManager({
    preloadPath,
    bubbleHtmlPath: rendererBubblePath,
    devServerUrl,
    onSideChanged: () => {
      broadcastAppState();
    },
  });

  dashboardManager = new DashboardWindowManager({
    preloadPath,
    rendererHtmlPath: rendererIndexPath,
    devServerUrl,
    icon: resolveDashboardIconPath(),
  });

  trayManager = new TrayManager({
    openDashboard: () => controller.openDashboard(),
    showPet: () => controller.showPet(),
    hidePet: () => controller.hidePet(),
    toggleTracking: () => {
      if (isTrackingActive()) {
        controller.pauseTracking?.();
      } else {
        controller.resumeTracking?.();
      }
    },
    openSettings: () => controller.navigateDashboard('settings'),
    quit: () => {
      isQuitting = true;
      app.quit();
    },
  });

  registerIpcHandlers(controller, {
    isAllowedSender: (senderUrl) => isAllowedNavigationUrl(senderUrl, devServerUrl),
  });

  trayManager.init(initialSettings.petVisible, initialSettings.trackingEnabled);
  const petWin = petManager.create();
  petWin.webContents.on('did-start-loading', () => {
    petRendererReady = false;
    dialogueManager.setRegisteredListenerCount(0);
  });
  petWin.on('closed', () => {
    petRendererReady = false;
    dialogueManager.setRegisteredListenerCount(0);
  });
  bubbleManager.create(petWin.getBounds());
  if (catNotificationManager.getActiveNotification() && initialSettings.petVisible) {
    bubbleManager.show(petWin.getBounds());
  }

  await activityService.start();
  reviewSchedulerService.start();

  // Defense-in-depth powerMonitor wiring alongside Windows sidecar events
  // so sleep/wake and screen-lock transitions never leak inactive spans into sessions.
  const emitOsPowerEvent = (
    type: 'system_suspended' | 'system_resumed' | 'workstation_locked' | 'workstation_unlocked'
  ) => {
    if (isQuitting) return;
    const nowIso = new Date().toISOString();
    activityService?.ingestEvent({
      protocol_version: 1,
      event_id: `pm-${type}-${Date.now()}`,
      type,
      timestamp: nowIso,
      payload: {},
    });
  };
  powerMonitor.on('suspend', () => emitOsPowerEvent('system_suspended'));
  powerMonitor.on('resume', () => emitOsPowerEvent('system_resumed'));
  powerMonitor.on('lock-screen', () => emitOsPowerEvent('workstation_locked'));
  powerMonitor.on('unlock-screen', () => emitOsPowerEvent('workstation_unlocked'));

  // Open Dashboard immediately on first run (for onboarding) or if startup greeting is suppressed;
  // during routine startup greeting, the floating Cat greets calmly without opening Dashboard or stealing focus.
  const needsOnboarding = !initialSettings.onboardingCompleted;
  const canGreetNow = catNotificationManager.shouldTriggerStartupGreeting(initialSettings);
  if (needsOnboarding || !canGreetNow) {
    dashboardManager.openOrFocus('overview');
  }

  if (updateService.getStatus().isConfigured) {
    updateCheckTimer = setTimeout(() => {
      void updateService?.checkForUpdates();
    }, 15_000);
    updateCheckTimer.unref?.();
  }

  broadcastAppState();
}

async function evaluateAndRunStartupGreeting(): Promise<void> {
  if (dialogueManager.hasHandledStartup() || isQuitting || !db) {
    return;
  }

  const currentSettings = db.getUserSettings();
  const checkEarly = dialogueManager.evaluateStartupGreeting({
    settings: currentSettings,
    isFirstLaunch: launchContext.isFirstLaunch,
    prevAppLaunchAt: launchContext.prevAppLaunchAt,
  });
  if (!checkEarly.eligible || !checkEarly.notificationInput) {
    return;
  }

  await Promise.all([sapiVoice.warmUp(), kokoroVoiceEngine.warmUp()]);
  if (isQuitting) {
    return;
  }

  const externalFs = await sapiVoice.isExternalForegroundFullscreen();
  if (externalFs || dashboardManager?.getWindow()?.isFullScreen()) {
    return;
  }

  const nowIso = new Date().toISOString();
  db.updateUserSettings({ lastGreetingAt: nowIso });
  petStateManager.setTransientReaction('happy', null, 4500);
  presentCatNotification(checkEarly.notificationInput, {
    category: checkEarly.category ?? 'startup',
    triggerReason: 'genuine_application_launch',
  });
}

function performGracefulShutdown(): void {
  if (isQuitting && dialogueManager.getLifecycleState() === 'stopped') {
    return;
  }
  isQuitting = true;
  dialogueManager.beginShutdown();
  pendingAudioCommands.length = 0;

  const petWin = petManager?.getWindow();
  if (petWin && !petWin.isDestroyed()) {
    try {
      petWin.webContents.send(IPC_CHANNELS.CAT_AUDIO_COMMAND, {
        command: 'stop',
        lifecycleGenerationId: dialogueManager.getLifecycleGenerationId(),
      });
    } catch {
      // Ignore if webContents already torn down during quit
    }
  }

  if (updateCheckTimer) {
    clearTimeout(updateCheckTimer);
    updateCheckTimer = null;
  }
  if (bubbleExpiryTimer) {
    clearTimeout(bubbleExpiryTimer);
    bubbleExpiryTimer = null;
  }
  if (transientReactionTimer) {
    clearTimeout(transientReactionTimer);
    transientReactionTimer = null;
  }
  sapiVoice.dispose();
  reviewSchedulerService?.stop();
  void browserPipeServer?.stop();
  activityService?.shutdown();
  trayManager?.destroy();
  bubbleManager?.destroy();
  petManager?.destroy();
  dialogueManager.setRegisteredListenerCount(0);
  dialogueManager.markStopped();
}

if (gotSingleInstanceLock) {
  app.on('second-instance', () => {
    controller.openDashboard();
  });

  app.whenReady().then(() => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.companion.desktop');
    }
    void initializeCompanionApp();
  });
}

app.on('before-quit', () => {
  performGracefulShutdown();
});

app.on('window-all-closed', () => {
  if (isQuitting || !trayManager) {
    app.quit();
  }
});

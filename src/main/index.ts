import { Notification, app, Menu, session } from 'electron';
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
  CompanionAppStateSnapshot,
  DailyReport,
  InsightsTrendFilter,
  NavSection,
  PetMood,
} from '@shared/types';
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
import { registerIpcHandlers, type CompanionIpcController } from './ipc';
import {
  ActivityMonitorService,
  resolveDefaultSidecarPath,
} from './monitoring/activity-monitor-service';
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
let isCatTalking = false;
let speechPulse = 0;
let petRendererReady = false;
const pendingAudioCommands: CatAudioCommand[] = [];
let startupGreetingEvaluated = false;
let launchContext: { isFirstLaunch: boolean; prevAppLaunchAt: string | null } = {
  isFirstLaunch: false,
  prevAppLaunchAt: null,
};
let lastClickSpeechAtMs = 0;
let lastReturnNoticeAtMs = 0;
let bubbleExpiryTimer: NodeJS.Timeout | null = null;
let transientReactionTimer: NodeJS.Timeout | null = null;

function isAudioSuppressed(soundSettings: CatSoundSettings): boolean {
  if (soundSettings.muteAll) return true;
  if (isWithinQuietHours(soundSettings, new Date())) return true;
  if (dashboardManager?.getWindow()?.isFullScreen()) return true;
  if (sapiVoice.getLastKnownFullscreen()) return true;
  return false;
}

function sendCatAudioCommand(cmd: CatAudioCommand): void {
  const petWin = petManager?.getWindow();
  if (
    !petRendererReady ||
    !petWin ||
    petWin.isDestroyed() ||
    petWin.webContents.isLoading()
  ) {
    if (cmd.command === 'stop') {
      pendingAudioCommands.length = 0;
    }
    pendingAudioCommands.push(cmd);
    return;
  }
  petWin.webContents.send(IPC_CHANNELS.CAT_AUDIO_COMMAND, cmd);
}

function flushPendingCatAudioCommands(): void {
  const petWin = petManager?.getWindow();
  if (!petRendererReady || !petWin || petWin.isDestroyed()) {
    return;
  }
  while (pendingAudioCommands.length > 0) {
    const nextCmd = pendingAudioCommands.shift();
    if (nextCmd) {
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

function presentCatNotification(input: CreateCatNotificationInput): CatNotification | null {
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
    sendCatAudioCommand({
      command: 'play_notification',
      notificationId: notification.id,
      soundEffect: notification.soundEffect,
      voiceText: notification.voiceText ?? undefined,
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
      presentCatNotification({
        dedupeKey: `goal_completed:${milestoneKey}`,
        type: 'goal_completed',
        title: 'Goal Completed!',
        message: `Nice work! You reached your daily target for "${goal.title}".`,
        priority: 'normal',
        durationSeconds: soundSettings.notificationDurationSeconds,
        soundEffect: 'celebration',
        voiceText: `Yay! You reached your daily goal for ${goal.title}!`,
        actions: [
          {
            id: 'view_goals',
            label: 'View Goals',
            kind: 'primary',
            targetSection: 'goals',
          },
          { id: 'later', label: 'Dismiss', kind: 'dismiss' },
        ],
      });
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
      presentCatNotification({
        ...catNotificationManager.buildDailyReviewNotification(
          todayKey,
          soundSettings.notificationDurationSeconds
        ),
        dedupeKey: `daily_review_preview:${Date.now()}`,
      });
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
    sendCatAudioCommand({ command: 'stop' });
    sapiVoice.stop();
    return broadcastAppState();
  },
  triggerCatNotification: (type: CatNotificationType, reportDate?: string) => {
    const settings = db?.getUserSettings();
    const soundSettings = normalizeCatSoundSettings(settings);
    const durationSeconds = soundSettings.notificationDurationSeconds;
    const todayKey = reportDate ?? formatLocalDateKey();

    if (type === 'daily_review' && catNotificationManager) {
      const base = catNotificationManager.buildDailyReviewNotification(
        todayKey,
        durationSeconds
      );
      return presentCatNotification({
        ...base,
        dedupeKey: `manual:${type}:${Date.now()}`,
      });
    }
    if (type === 'goal_completed') {
      return presentCatNotification({
        dedupeKey: `manual:goal:${Date.now()}`,
        type: 'goal_completed',
        title: 'Goal Completed!',
        message: 'Awesome focus! One of your daily goals reached 100%.',
        priority: 'normal',
        durationSeconds,
        soundEffect: 'celebration',
        voiceText: 'Awesome focus! One of your daily goals is complete!',
        actions: [
          { id: 'view_goals', label: 'View Goals', kind: 'primary', targetSection: 'goals' },
          { id: 'later', label: 'Later', kind: 'dismiss' },
        ],
      });
    }
    if (type === 'weekly_review') {
      return presentCatNotification({
        dedupeKey: `manual:weekly:${Date.now()}`,
        type: 'weekly_review',
        title: 'Weekly Summary Ready',
        message: 'Your weekly activity trends are ready to inspect.',
        priority: 'normal',
        durationSeconds,
        soundEffect: 'notification_chime',
        voiceText: 'Your weekly summary is ready whenever you want a look.',
        actions: [
          { id: 'view_insights', label: 'Open Insights', kind: 'primary', targetSection: 'insights' },
          { id: 'later', label: 'Later', kind: 'dismiss' },
        ],
      });
    }
    return presentCatNotification({
      dedupeKey: `manual:${type}:${Date.now()}`,
      type,
      title:
        type === 'tracking_paused'
          ? 'Tracking Paused'
          : type === 'milestone'
            ? 'Milestone Reached'
            : 'Activity Insight',
      message:
        type === 'tracking_paused'
          ? 'Activity monitoring is paused until you resume.'
          : 'Milo has a quick progress update for your session.',
      priority: 'normal',
      durationSeconds,
      soundEffect: type === 'milestone' ? 'celebration' : 'soft_idle',
      voiceText: null,
      actions: [{ id: 'later', label: 'Okay', kind: 'dismiss' }],
    });
  },
  updateCatSoundSettings: (updates: CatSoundSettingsUpdate) => {
    if (!db || !activityService) {
      throw new Error('Database is not initialized');
    }
    db.updateUserSettings(updates);
    if (updates.muteAll) {
      sendCatAudioCommand({ command: 'stop' });
      sapiVoice.stop();
    }
    const data = activityService.getDashboardData();
    broadcastActivityData(data);
    return data;
  },
  testCatVoice: (text?: string) => {
    petManager?.show();
    sendCatAudioCommand({
      command: 'speak_text',
      voiceText:
        text?.trim() ||
        "Hey! I'm Milo, your desktop companion. Here's how my voice sounds!",
    });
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
    broadcastAppState();
  },
  speakOfflineFallback: (text: string, volume: number) => {
    const soundSettings = normalizeCatSoundSettings(db?.getUserSettings());
    if (!soundSettings.catVoiceEnabled || isAudioSuppressed(soundSettings)) {
      return Promise.resolve(false);
    }
    return sapiVoice.speak(text, volume);
  },
  stopOfflineSpeech: () => {
    sapiVoice.stop();
    isCatTalking = false;
    broadcastAppState();
  },
  notifyPetReady: () => {
    petRendererReady = true;
    flushPendingCatAudioCommands();
    void evaluateAndRunStartupGreeting();
  },
  catInteracted: () => {
    if (transientReactionTimer) {
      clearTimeout(transientReactionTimer);
      transientReactionTimer = null;
    }
    petStateManager.setTransientReaction('curious', 'Hey! Need something?', 550);
    broadcastAppState();

    transientReactionTimer = setTimeout(() => {
      petStateManager.setTransientReaction('happy', null, 2000);
      broadcastAppState();
      transientReactionTimer = setTimeout(() => {
        if (activityService && petStateManager.getMood() !== 'celebrating') {
          petStateManager.setTransientReaction('resting', null, 50);
          broadcastAppState();
        }
      }, 2050);
      transientReactionTimer.unref?.();
    }, 360);
    transientReactionTimer.unref?.();

    const nowMs = Date.now();
    const soundSettings = normalizeCatSoundSettings(db?.getUserSettings());
    if (!isAudioSuppressed(soundSettings)) {
      sendCatAudioCommand({ command: 'play_sfx', soundEffect: 'soft_idle' });
      if (soundSettings.catVoiceEnabled && nowMs - lastClickSpeechAtMs >= 5000) {
        lastClickSpeechAtMs = nowMs;
        sendCatAudioCommand({
          command: 'speak_text',
          voiceText: 'Hey! Need something?',
        });
      }
    }

    dashboardManager?.openOrFocus();
    return broadcastAppState();
  },
  previewStartupGreeting: () => {
    if (!catNotificationManager) {
      return null;
    }
    const settings = db?.getUserSettings();
    const soundSettings = normalizeCatSoundSettings(settings);
    const built = catNotificationManager.buildStartupGreetingNotification({
      isFirstLaunch: false,
      lastAppLaunchAt: launchContext.prevAppLaunchAt,
      durationSeconds: soundSettings.notificationDurationSeconds,
      dedupeKey: `startup_greeting_preview:${Date.now()}`,
    });
    petStateManager.setTransientReaction('happy', null, 4000);
    return presentCatNotification(built.input);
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
  void sapiVoice.warmUp();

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
        const soundSettings = normalizeCatSoundSettings(db?.getUserSettings());
        const dailyNotif = catNotificationManager.buildDailyReviewNotification(
          report.reportDate,
          soundSettings.notificationDurationSeconds
        );
        // Show floating Cat + attached speech bubble cleanly WITHOUT opening/focusing Dashboard.
        presentCatNotification(dailyNotif);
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
    sidecarBinaryPath: resolveDefaultSidecarPath(appRootDir),
    isBrowserPipeConnected: () => browserPipeServer?.hasAuthenticatedClient() ?? false,
    isNativeHostManifestPresent: () => isNativeHostManifestPresent(nativeManifestPath),
    onDataUpdated: (data) => {
      broadcastActivityData(data);
    },
    onCompanionEvent: (evt) => {
      const soundSettings = normalizeCatSoundSettings(db?.getUserSettings());
      if (evt === 'tracking_paused') {
        petStateManager.setTransientReaction(
          'concerned',
          'Just letting you know, activity tracking is currently paused.',
          2600
        );
        broadcastAppState();
        presentCatNotification({
          dedupeKey: `tracking_paused:${Date.now()}`,
          type: 'tracking_paused',
          title: 'Tracking Paused',
          message: 'Just letting you know, activity tracking is currently paused.',
          priority: 'normal',
          durationSeconds: Math.min(8, soundSettings.notificationDurationSeconds || 8),
          soundEffect: 'soft_idle',
          voiceText: 'Just letting you know, activity tracking is currently paused.',
          actions: [{ id: 'later', label: 'Okay', kind: 'dismiss' }],
        });
      } else if (evt === 'user_returned') {
        const nowMs = Date.now();
        if (nowMs - lastReturnNoticeAtMs < 10 * 60_000) {
          return;
        }
        lastReturnNoticeAtMs = nowMs;
        presentCatNotification({
          dedupeKey: `user_returned:${nowMs}`,
          type: 'activity_insight',
          title: 'Welcome Back!',
          message: 'Welcome back! Ready to continue?',
          priority: 'low',
          durationSeconds: Math.min(8, soundSettings.notificationDurationSeconds || 8),
          soundEffect: 'soft_idle',
          voiceText: 'Welcome back! Ready to continue?',
          actions: [{ id: 'later', label: 'Thanks!', kind: 'dismiss' }],
        });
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
  });
  petWin.on('closed', () => {
    petRendererReady = false;
  });
  bubbleManager.create(petWin.getBounds());
  if (catNotificationManager.getActiveNotification() && initialSettings.petVisible) {
    bubbleManager.show(petWin.getBounds());
  }

  await activityService.start();
  reviewSchedulerService.start();

  // Only auto-open Dashboard if startup greeting is disabled or suppressed by cooldown;
  // during startup greeting, the floating Cat greets calmly without opening Dashboard or stealing focus.
  const canGreetNow = catNotificationManager.shouldTriggerStartupGreeting(initialSettings);
  if (!canGreetNow) {
    dashboardManager.openOrFocus('overview');
  }

  broadcastAppState();
}

async function evaluateAndRunStartupGreeting(): Promise<void> {
  if (startupGreetingEvaluated || isQuitting || !db || !catNotificationManager) {
    return;
  }
  startupGreetingEvaluated = true;

  const currentSettings = db.getUserSettings();
  if (!catNotificationManager.shouldTriggerStartupGreeting(currentSettings)) {
    return;
  }

  await sapiVoice.warmUp();
  if (isQuitting) {
    return;
  }

  const externalFs = await sapiVoice.isExternalForegroundFullscreen();
  if (externalFs || dashboardManager?.getWindow()?.isFullScreen()) {
    return;
  }

  const nowDate = new Date();
  const soundSettings = normalizeCatSoundSettings(currentSettings);
  const built = catNotificationManager.buildStartupGreetingNotification({
    isFirstLaunch: launchContext.isFirstLaunch,
    lastAppLaunchAt: launchContext.prevAppLaunchAt,
    durationSeconds: soundSettings.notificationDurationSeconds,
    now: nowDate,
    dedupeKey: `startup_greeting:${nowDate.toISOString()}`,
  });

  db.updateUserSettings({ lastGreetingAt: nowDate.toISOString() });
  petStateManager.setTransientReaction('happy', null, 4500);
  presentCatNotification(built.input);
}

function performGracefulShutdown(): void {
  isQuitting = true;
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

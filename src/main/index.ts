import { Notification, app, Menu, session } from 'electron';
import { join, resolve } from 'node:path';
import {
  IPC_CHANNELS,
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
  CompanionAppStateSnapshot,
  DailyReport,
  InsightsTrendFilter,
  NavSection,
  PetMood,
} from '@shared/types';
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
import { DashboardWindowManager } from './windows/dashboard-window';
import { PetWindowManager } from './windows/pet-window';
import { buildContentSecurityPolicy, isAllowedNavigationUrl } from './windows/security';

const devServerUrl = process.env.VITE_DEV_SERVER_URL;
const preloadPath = resolve(__dirname, '../preload/index.js');
const rendererIndexPath = resolve(__dirname, '../renderer/index.html');
const rendererPetPath = resolve(__dirname, '../renderer/pet.html');
const appRootDir = resolve(__dirname, '../..');

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let isQuitting = false;
const coordinator = new NotificationCoordinator();
const petStateManager = new PetStateManager();

let db: CompanionSqliteDatabase | null = null;
let reportsRepo: ReportsRepository | null = null;
let dailyAggregationService: DailyAggregationService | null = null;
let insightGeneratorService: InsightGeneratorService | null = null;
let reviewSchedulerService: DailyReviewSchedulerService | null = null;
const credentialStore = new SecureCredentialStore();
const celebratedGoalKeys = new Set<string>();
let activityService: ActivityMonitorService | null = null;
let browserPipeServer: BrowserPipeServer | null = null;
let trayManager: TrayManager | null = null;
let petManager: PetWindowManager | null = null;
let dashboardManager: DashboardWindowManager | null = null;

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

function broadcastAppState(): CompanionAppStateSnapshot {
  const settings = db?.getUserSettings();
  const petMood = petStateManager.getMood();
  coordinator.setPetMood(petMood);
  coordinator.setPetMessage(petStateManager.getMessage());

  const snapshot = coordinator.toSnapshot(
    petManager?.isVisible() ?? false,
    activityService?.getMonitoringStatus() ?? 'starting',
    settings?.trackingEnabled ?? true,
    activityService?.getMonitoringError() ?? null,
    settings?.browserTrackingEnabled ?? true,
    activityService?.getBrowserConnectionStatus() ?? 'disconnected'
  );
  trayManager?.refresh(snapshot.petVisible, isTrackingActive());

  for (const win of [dashboardManager?.getWindow(), petManager?.getWindow()]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.APP_STATE_CHANGED, snapshot);
    }
  }
  return snapshot;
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
  getAppState: () => {
    const settings = db?.getUserSettings();
    return coordinator.toSnapshot(
      petManager?.isVisible() ?? false,
      activityService?.getMonitoringStatus() ?? 'starting',
      settings?.trackingEnabled ?? true,
      activityService?.getMonitoringError() ?? null,
      settings?.browserTrackingEnabled ?? true,
      activityService?.getBrowserConnectionStatus() ?? 'disconnected'
    );
  },
  dismissInvitation: () => {
    coordinator.dismissInvitationForSession();
    const pendingDate =
      coordinator.getPendingReviewDate() ?? formatLocalDateKey();
    db?.updateUserSettings({ lastDismissedReviewDate: pendingDate });
    return broadcastAppState();
  },
  acceptInvitation: () => {
    coordinator.acceptInvitation();
    petStateManager.triggerWakeUpReaction();
    dashboardManager?.openOrFocus('review');
    return broadcastAppState();
  },
  triggerDemoInvitation: () => {
    coordinator.triggerDemoInvitation();
    petStateManager.setManualMood('curious');
    const dashboard = dashboardManager?.openOrFocus('overview');
    if (dashboard && !dashboard.isDestroyed()) {
      dashboard.webContents.send(IPC_CHANNELS.INVITATION_TRIGGERED_EVENT);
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
  reportsRepo = new ReportsRepository(db);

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
      if (notifyUser) {
        const dash = dashboardManager?.getWindow();
        if (dash && !dash.isDestroyed()) {
          dash.webContents.send(IPC_CHANNELS.INVITATION_TRIGGERED_EVENT);
        }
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
    onVisibilityChanged: () => {
      broadcastAppState();
    },
    onPositionChanged: (pos) => {
      db?.updateUserSettings({ petX: pos.x, petY: pos.y });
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
  petManager.create();
  dashboardManager.openOrFocus('overview');

  await activityService.start();
  reviewSchedulerService.start();
  broadcastAppState();
}

function performGracefulShutdown(): void {
  isQuitting = true;
  reviewSchedulerService?.stop();
  void browserPipeServer?.stop();
  activityService?.shutdown();
  trayManager?.destroy();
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

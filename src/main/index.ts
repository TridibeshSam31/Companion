import { app, Menu, session } from 'electron';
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
import { CompanionSqliteDatabase } from './database/sqlite-database';
import { registerIpcHandlers, type CompanionIpcController } from './ipc';
import {
  ActivityMonitorService,
  resolveDefaultSidecarPath,
} from './monitoring/activity-monitor-service';
import { NotificationCoordinator } from './notifications/notification-manager';
import { PetStateManager } from './pet/pet-state-manager';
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

function broadcastActivityData(data: ActivityDashboardData): void {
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
    return broadcastAppState();
  },
  acceptInvitation: () => {
    coordinator.acceptInvitation();
    petStateManager.triggerWakeUpReaction();
    dashboardManager?.openOrFocus('overview');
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
  broadcastAppState();
}

function performGracefulShutdown(): void {
  isQuitting = true;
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

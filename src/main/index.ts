import { app, Menu, session } from 'electron';
import { join, resolve } from 'node:path';
import { IPC_CHANNELS, type MonitorSettingsUpdate } from '@shared/ipc';
import type {
  ActivityDashboardData,
  CompanionAppStateSnapshot,
  NavSection,
  PetMood,
} from '@shared/types';
import { CompanionSqliteDatabase } from './database/sqlite-database';
import { registerIpcHandlers, type CompanionIpcController } from './ipc';
import { ActivityMonitorService, resolveDefaultSidecarPath } from './monitoring/activity-monitor-service';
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

// Ensure single instance on Windows so launching again focuses the existing dashboard.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let isQuitting = false;
const coordinator = new NotificationCoordinator();
const petStateManager = new PetStateManager();

let db: CompanionSqliteDatabase | null = null;
let activityService: ActivityMonitorService | null = null;
let trayManager: TrayManager | null = null;
let petManager: PetWindowManager | null = null;
let dashboardManager: DashboardWindowManager | null = null;

function isTrackingActive(): boolean {
  return activityService?.getMonitoringStatus() === 'active';
}

function broadcastAppState(): CompanionAppStateSnapshot {
  const settings = db?.getUserSettings();
  const petMood = petStateManager.getMood();
  coordinator.setPetMood(petMood);

  const snapshot = coordinator.toSnapshot(
    petManager?.isVisible() ?? false,
    activityService?.getMonitoringStatus() ?? 'starting',
    settings?.trackingEnabled ?? true,
    activityService?.getMonitoringError() ?? null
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
      activityService?.getMonitoringError() ?? null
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
  getActivityData: () => {
    if (!activityService) {
      throw new Error('ActivityMonitorService is not initialized');
    }
    return activityService.getDashboardData();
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

  // 1 & 2. Initialize SQLite and run migrations.
  const dbPath = join(app.getPath('userData'), 'companion.db');
  db = new CompanionSqliteDatabase(dbPath);
  await db.initialize();
  const initialSettings = db.getUserSettings();

  // 3. Create monitoring service (recovers unfinished sessions and checks tracking preference).
  activityService = new ActivityMonitorService({
    db,
    petStateManager,
    sidecarBinaryPath: resolveDefaultSidecarPath(appRootDir),
    onDataUpdated: (data) => {
      broadcastActivityData(data);
    },
  });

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

  // 4, 5 & 6. Recover unfinished sessions, start monitoring if enabled, and publish status.
  await activityService.start();
  broadcastAppState();
}

function performGracefulShutdown(): void {
  isQuitting = true;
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

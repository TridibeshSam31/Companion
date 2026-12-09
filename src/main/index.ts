import { app, session } from 'electron';
import { resolve } from 'node:path';
import { IPC_CHANNELS } from '@shared/ipc';
import type { CompanionAppStateSnapshot, NavSection, PetMood } from '@shared/types';
import { registerIpcHandlers, type CompanionIpcController } from './ipc';
import { NotificationCoordinator } from './notifications/notification-manager';
import { TrayManager } from './tray/tray-manager';
import { DashboardWindowManager } from './windows/dashboard-window';
import { PetWindowManager } from './windows/pet-window';
import { buildContentSecurityPolicy, isAllowedNavigationUrl } from './windows/security';

const devServerUrl = process.env.VITE_DEV_SERVER_URL;
const preloadPath = resolve(__dirname, '../preload/index.js');
const rendererIndexPath = resolve(__dirname, '../renderer/index.html');
const rendererPetPath = resolve(__dirname, '../renderer/pet.html');

// Ensure single instance on Windows so launching again focuses the existing dashboard.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let isQuitting = false;
const coordinator = new NotificationCoordinator();

let trayManager: TrayManager | null = null;
let petManager: PetWindowManager | null = null;
let dashboardManager: DashboardWindowManager | null = null;

function broadcastAppState(): CompanionAppStateSnapshot {
  const snapshot = coordinator.toSnapshot(petManager?.isVisible() ?? false);
  trayManager?.refresh(snapshot.petVisible);

  for (const win of [dashboardManager?.getWindow(), petManager?.getWindow()]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.APP_STATE_CHANGED, snapshot);
    }
  }
  return snapshot;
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
    return broadcastAppState();
  },
  hidePet: () => {
    petManager?.hide();
    return broadcastAppState();
  },
  setPetVisible: (visible: boolean) => {
    petManager?.setVisible(visible);
    return broadcastAppState();
  },
  setPetMood: (mood: PetMood) => {
    coordinator.setPetMood(mood);
    return broadcastAppState();
  },
  movePetBy: (deltaX: number, deltaY: number) => {
    return petManager?.moveBy(deltaX, deltaY) ?? null;
  },
  getAppState: () => {
    return coordinator.toSnapshot(petManager?.isVisible() ?? false);
  },
  dismissInvitation: () => {
    coordinator.dismissInvitationForSession();
    return broadcastAppState();
  },
  acceptInvitation: () => {
    coordinator.acceptInvitation();
    dashboardManager?.openOrFocus('overview');
    return broadcastAppState();
  },
  triggerDemoInvitation: () => {
    coordinator.triggerDemoInvitation();
    const dashboard = dashboardManager?.openOrFocus('overview');
    if (dashboard && !dashboard.isDestroyed()) {
      dashboard.webContents.send(IPC_CHANNELS.INVITATION_TRIGGERED_EVENT);
    }
    return broadcastAppState();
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

function initializeCompanionApp(): void {
  installSecurityHeaders();

  petManager = new PetWindowManager({
    preloadPath,
    petHtmlPath: rendererPetPath,
    devServerUrl,
    onVisibilityChanged: () => {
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
    openSettings: () => controller.navigateDashboard('settings'),
    quit: () => {
      isQuitting = true;
      app.quit();
    },
  });

  registerIpcHandlers(controller, {
    isAllowedSender: (senderUrl) => isAllowedNavigationUrl(senderUrl, devServerUrl),
  });

  trayManager.init(true);
  petManager.create();
  dashboardManager.openOrFocus('overview');
  broadcastAppState();
}

if (gotSingleInstanceLock) {
  app.on('second-instance', () => {
    controller.openDashboard();
  });

  app.whenReady().then(() => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.companion.desktop');
    }
    initializeCompanionApp();
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  trayManager?.destroy();
  petManager?.destroy();
});

app.on('window-all-closed', () => {
  // Keep COMPANION alive in the Windows tray while the user closes only the dashboard;
  // exit cleanly once Quit is requested or no tray exists.
  if (isQuitting || !trayManager) {
    app.quit();
  }
});

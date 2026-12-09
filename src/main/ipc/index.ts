import {
  ipcMain as electronIpcMain,
  type IpcMain,
  type IpcMainInvokeEvent,
} from 'electron';
import {
  IPC_CHANNELS,
  isValidBoolean,
  isValidMonitorSettingsUpdate,
  isValidNavSection,
  isValidPetMood,
  isValidPetMoveDelta,
  type MonitorSettingsUpdate,
} from '@shared/ipc';
import type {
  ActivityDashboardData,
  CompanionAppStateSnapshot,
  NavSection,
  PetMood,
} from '@shared/types';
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
  getActivityData?: () => ActivityDashboardData;
  pauseTracking?: () => ActivityDashboardData;
  resumeTracking?: () => ActivityDashboardData;
  setTrackingEnabled?: (enabled: boolean) => ActivityDashboardData;
  updateMonitorSettings?: (update: MonitorSettingsUpdate) => ActivityDashboardData;
  openPetContextMenu?: () => void;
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

  ipcMainApi.handle(IPC_CHANNELS.GET_ACTIVITY_DATA, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.getActivityData) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.getActivityData();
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
}

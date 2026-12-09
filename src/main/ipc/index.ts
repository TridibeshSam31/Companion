import {
  ipcMain as electronIpcMain,
  type IpcMain,
  type IpcMainInvokeEvent,
} from 'electron';
import {
  IPC_CHANNELS,
  isValidBoolean,
  isValidNavSection,
  isValidPetMood,
  isValidPetMoveDelta,
} from '@shared/ipc';
import type { CompanionAppStateSnapshot, NavSection, PetMood } from '@shared/types';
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
}

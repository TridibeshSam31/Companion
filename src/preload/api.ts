import { ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  IPC_CHANNELS,
  isValidBoolean,
  isValidNavSection,
  isValidPetMood,
  isValidPetMoveDelta,
  type CompanionBridgeApi,
  type PetMoveDelta,
} from '@shared/ipc';
import type { CompanionAppStateSnapshot, NavSection, PetMood } from '@shared/types';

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
  };
}

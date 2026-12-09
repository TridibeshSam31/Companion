import {
  ipcMain as electronIpcMain,
  type IpcMain,
  type IpcMainInvokeEvent,
} from 'electron';
import {
  IPC_CHANNELS,
  isValidActivityFilters,
  isValidBoolean,
  isValidClassificationUpdate,
  isValidDomainRuleInput,
  isValidGoalCreateInput,
  isValidGoalMappingsUpdate,
  isValidGoalUpdateInput,
  isValidMonitorSettingsUpdate,
  isValidNavSection,
  isValidPetMood,
  isValidPetMoveDelta,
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
import { isValidChromeExtensionId } from '../browser/native-host-registration';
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
  getActivityData?: (filters?: ActivityFilterOptions) => ActivityDashboardData;
  pauseTracking?: () => ActivityDashboardData;
  resumeTracking?: () => ActivityDashboardData;
  setTrackingEnabled?: (enabled: boolean) => ActivityDashboardData;
  updateMonitorSettings?: (update: MonitorSettingsUpdate) => ActivityDashboardData;
  openPetContextMenu?: () => void;
  // Phase 2
  setBrowserTrackingEnabled?: (enabled: boolean) => ActivityDashboardData;
  clearBrowserHistory?: () => ActivityDashboardData;
  setClassification?: (input: ClassificationUpdateInput) => ActivityDashboardData;
  resetClassification?: (
    targetType: 'domain' | 'application',
    targetIdentifier: string
  ) => ActivityDashboardData;
  upsertDomainRule?: (rule: DomainRuleInput) => ActivityDashboardData;
  deleteDomainRule?: (domainPattern: string) => ActivityDashboardData;
  createGoal?: (input: GoalCreateInput) => ActivityDashboardData;
  updateGoal?: (input: GoalUpdateInput) => ActivityDashboardData;
  deleteGoal?: (goalId: string) => ActivityDashboardData;
  setGoalMappings?: (input: GoalMappingsUpdateInput) => ActivityDashboardData;
  registerNativeHost?: (extensionId: string) => {
    ok: boolean;
    manifestPath: string;
    message: string;
  };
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
    IPC_CHANNELS.SET_BROWSER_TRACKING_ENABLED,
    IPC_CHANNELS.CLEAR_BROWSER_HISTORY,
    IPC_CHANNELS.SET_CLASSIFICATION,
    IPC_CHANNELS.RESET_CLASSIFICATION,
    IPC_CHANNELS.UPSERT_DOMAIN_RULE,
    IPC_CHANNELS.DELETE_DOMAIN_RULE,
    IPC_CHANNELS.CREATE_GOAL,
    IPC_CHANNELS.UPDATE_GOAL,
    IPC_CHANNELS.DELETE_GOAL,
    IPC_CHANNELS.SET_GOAL_MAPPINGS,
    IPC_CHANNELS.REGISTER_NATIVE_HOST,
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

  ipcMainApi.handle(IPC_CHANNELS.GET_ACTIVITY_DATA, (event, filters?: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (filters !== undefined && !isValidActivityFilters(filters)) {
      throw new TypeError('Invalid activity filter options');
    }
    if (!controller.getActivityData) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.getActivityData(filters);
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

  ipcMainApi.handle(
    IPC_CHANNELS.SET_BROWSER_TRACKING_ENABLED,
    (event, enabled: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (!isValidBoolean(enabled)) {
        throw new TypeError('Invalid boolean argument for setBrowserTrackingEnabled');
      }
      if (!controller.setBrowserTrackingEnabled) {
        throw new Error('Activity monitor service unavailable');
      }
      return controller.setBrowserTrackingEnabled(enabled);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.CLEAR_BROWSER_HISTORY, (event) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!controller.clearBrowserHistory) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.clearBrowserHistory();
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_CLASSIFICATION, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidClassificationUpdate(input)) {
      throw new TypeError('Invalid classification update payload');
    }
    if (!controller.setClassification) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.setClassification(input);
  });

  ipcMainApi.handle(
    IPC_CHANNELS.RESET_CLASSIFICATION,
    (event, targetType: unknown, targetIdentifier: unknown) => {
      assertAuthorizedSender(event, isAllowedSender);
      if (
        (targetType !== 'domain' && targetType !== 'application') ||
        typeof targetIdentifier !== 'string' ||
        !targetIdentifier.trim()
      ) {
        throw new TypeError('Invalid resetClassification arguments');
      }
      if (!controller.resetClassification) {
        throw new Error('Activity monitor service unavailable');
      }
      return controller.resetClassification(targetType, targetIdentifier);
    }
  );

  ipcMainApi.handle(IPC_CHANNELS.UPSERT_DOMAIN_RULE, (event, rule: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidDomainRuleInput(rule)) {
      throw new TypeError('Invalid domain rule payload');
    }
    if (!controller.upsertDomainRule) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.upsertDomainRule(rule);
  });

  ipcMainApi.handle(IPC_CHANNELS.DELETE_DOMAIN_RULE, (event, pattern: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (typeof pattern !== 'string' || !pattern.trim()) {
      throw new TypeError('Invalid domain pattern');
    }
    if (!controller.deleteDomainRule) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.deleteDomainRule(pattern);
  });

  ipcMainApi.handle(IPC_CHANNELS.CREATE_GOAL, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidGoalCreateInput(input)) {
      throw new TypeError('Invalid createGoal payload');
    }
    if (!controller.createGoal) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.createGoal(input);
  });

  ipcMainApi.handle(IPC_CHANNELS.UPDATE_GOAL, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidGoalUpdateInput(input)) {
      throw new TypeError('Invalid updateGoal payload');
    }
    if (!controller.updateGoal) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.updateGoal(input);
  });

  ipcMainApi.handle(IPC_CHANNELS.DELETE_GOAL, (event, goalId: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (typeof goalId !== 'string' || !goalId.trim()) {
      throw new TypeError('Invalid goalId');
    }
    if (!controller.deleteGoal) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.deleteGoal(goalId);
  });

  ipcMainApi.handle(IPC_CHANNELS.SET_GOAL_MAPPINGS, (event, input: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (!isValidGoalMappingsUpdate(input)) {
      throw new TypeError('Invalid setGoalMappings payload');
    }
    if (!controller.setGoalMappings) {
      throw new Error('Activity monitor service unavailable');
    }
    return controller.setGoalMappings(input);
  });

  ipcMainApi.handle(IPC_CHANNELS.REGISTER_NATIVE_HOST, (event, extensionId: unknown) => {
    assertAuthorizedSender(event, isAllowedSender);
    if (typeof extensionId !== 'string' || !isValidChromeExtensionId(extensionId)) {
      throw new TypeError('Invalid Chrome Extension ID');
    }
    if (!controller.registerNativeHost) {
      throw new Error('Native host registration unavailable');
    }
    return controller.registerNativeHost(extensionId);
  });
}

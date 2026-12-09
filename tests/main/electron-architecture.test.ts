import { describe, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '@shared/ipc';
import {
  attachWindowSecurityGuards,
  buildContentSecurityPolicy,
  getSecureWebPreferences,
  isAllowedNavigationUrl,
} from '../../src/main/windows/security';
import { DashboardWindowManager } from '../../src/main/windows/dashboard-window';
import {
  PetWindowManager,
  clampPetPosition,
  getDefaultPetPosition,
} from '../../src/main/windows/pet-window';
import {
  TrayManager,
  buildTrayMenuTemplate,
  createCompanionTrayIcon,
} from '../../src/main/tray/tray-manager';
import { NotificationCoordinator } from '../../src/main/notifications/notification-manager';
import {
  registerIpcHandlers,
  type CompanionIpcController,
} from '../../src/main/ipc';
import { createCompanionBridgeApi } from '../../src/preload/api';

function createMockBrowserWindow(initialBounds = { x: 100, y: 100, width: 176, height: 196 }) {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const webContentsListeners = new Map<string, Array<(...args: unknown[]) => void>>();
  let windowOpenHandler: ((details: { url: string }) => { action: string }) | null = null;
  let bounds = { ...initialBounds };
  let minimized = false;
  let visible = false;
  let destroyed = false;

  const win = {
    options: undefined as unknown,
    loadURL: vi.fn().mockResolvedValue(undefined),
    loadFile: vi.fn().mockResolvedValue(undefined),
    show: vi.fn(() => {
      visible = true;
    }),
    showInactive: vi.fn(() => {
      visible = true;
    }),
    hide: vi.fn(() => {
      visible = false;
    }),
    focus: vi.fn(),
    restore: vi.fn(() => {
      minimized = false;
    }),
    close: vi.fn(() => {
      destroyed = true;
      for (const cb of listeners.get('closed') ?? []) {
        cb();
      }
    }),
    destroy: vi.fn(() => {
      destroyed = true;
    }),
    isMinimized: vi.fn(() => minimized),
    isVisible: vi.fn(() => visible),
    isDestroyed: vi.fn(() => destroyed),
    setAlwaysOnTop: vi.fn(),
    getBounds: vi.fn(() => ({ ...bounds })),
    setPosition: vi.fn((x: number, y: number) => {
      bounds = { ...bounds, x, y };
    }),
    on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(cb);
      listeners.set(event, list);
    }),
    once: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(cb);
      listeners.set(event, list);
    }),
    emitEvent: (event: string, ...args: unknown[]) => {
      for (const cb of listeners.get(event) ?? []) {
        cb(...args);
      }
    },
    setMinimizedState: (value: boolean) => {
      minimized = value;
    },
    webContents: {
      send: vi.fn(),
      setWindowOpenHandler: vi.fn(
        (handler: (details: { url: string }) => { action: string }) => {
          windowOpenHandler = handler;
        }
      ),
      getWindowOpenHandler: () => windowOpenHandler,
      on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
        const list = webContentsListeners.get(event) ?? [];
        list.push(cb);
        webContentsListeners.set(event, list);
      }),
      once: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
        const list = webContentsListeners.get(event) ?? [];
        list.push(cb);
        webContentsListeners.set(event, list);
      }),
      emitWebEvent: (event: string, ...args: unknown[]) => {
        for (const cb of webContentsListeners.get(event) ?? []) {
          cb(...args);
        }
      },
    },
  };

  return win;
}

describe('Electron Security & Window Architecture', () => {
  it('enforces hardened webPreferences and production CSP', () => {
    const prefs = getSecureWebPreferences('/dist/preload/index.js');
    expect(prefs.contextIsolation).toBe(true);
    expect(prefs.nodeIntegration).toBe(false);
    expect(prefs.sandbox).toBe(true);
    expect(prefs.webSecurity).toBe(true);
    expect(prefs.allowRunningInsecureContent).toBe(false);

    const prodCsp = buildContentSecurityPolicy();
    expect(prodCsp).toContain("script-src 'self'");
    expect(prodCsp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(prodCsp).toContain("object-src 'none'");

    expect(isAllowedNavigationUrl('file:///C:/app/index.html')).toBe(true);
    expect(isAllowedNavigationUrl('https://example.com')).toBe(false);
    expect(
      isAllowedNavigationUrl('http://localhost:5173/index.html', 'http://localhost:5173')
    ).toBe(true);
    expect(
      isAllowedNavigationUrl('https://evil.example', 'http://localhost:5173')
    ).toBe(false);
  });

  it('denies popups and external navigations via security guards', () => {
    const mockWin = createMockBrowserWindow();
    attachWindowSecurityGuards(
      mockWin as unknown as BrowserWindow,
      'http://localhost:5173'
    );

    const openHandler = mockWin.webContents.getWindowOpenHandler();
    expect(openHandler?.({ url: 'https://external.example' })).toEqual({
      action: 'deny',
    });

    const preventDefault = vi.fn();
    mockWin.webContents.emitWebEvent(
      'will-navigate',
      { preventDefault },
      'https://external.example'
    );
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('enforces dashboard singleton behavior across repeated clicks', () => {
    const createdWindows: ReturnType<typeof createMockBrowserWindow>[] = [];
    const MockBrowserWindowCtor = vi.fn((opts: unknown) => {
      const win = createMockBrowserWindow();
      win.options = opts;
      createdWindows.push(win);
      return win;
    });

    const manager = new DashboardWindowManager({
      preloadPath: '/preload/index.js',
      rendererHtmlPath: '/renderer/index.html',
      BrowserWindowCtor: MockBrowserWindowCtor as unknown as typeof BrowserWindow,
    });

    const first = manager.openOrFocus();
    expect(createdWindows).toHaveLength(1);
    expect(createdWindows[0]!.loadFile).toHaveBeenCalledWith('/renderer/index.html');

    createdWindows[0]!.setMinimizedState(true);
    const second = manager.openOrFocus('settings');

    expect(second).toBe(first);
    expect(createdWindows).toHaveLength(1);
    expect(createdWindows[0]!.restore).toHaveBeenCalledTimes(1);
    expect(createdWindows[0]!.focus).toHaveBeenCalledTimes(1);
    expect(createdWindows[0]!.webContents.send).toHaveBeenCalledWith(
      IPC_CHANNELS.DASHBOARD_NAVIGATE_EVENT,
      'settings'
    );
  });

  it('creates floating pet window with transparent frameless non-focusable options and clamps bounds', () => {
    const createdOpts: Array<Record<string, unknown>> = [];
    const createdWins: ReturnType<typeof createMockBrowserWindow>[] = [];
    const MockBrowserWindowCtor = vi.fn((opts: Record<string, unknown>) => {
      createdOpts.push(opts);
      const win = createMockBrowserWindow({
        x: Number(opts.x ?? 0),
        y: Number(opts.y ?? 0),
        width: Number(opts.width ?? 176),
        height: Number(opts.height ?? 196),
      });
      createdWins.push(win);
      return win;
    });

    const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
    const screenApi = {
      getPrimaryDisplay: () => ({ workArea }),
      getDisplayMatching: () => ({ workArea }),
    } as unknown as ConstructorParameters<typeof PetWindowManager>[0]['screenApi'];

    const petManager = new PetWindowManager({
      preloadPath: '/preload/index.js',
      petHtmlPath: '/renderer/pet.html',
      BrowserWindowCtor: MockBrowserWindowCtor as unknown as typeof BrowserWindow,
      screenApi,
    });

    petManager.create();
    expect(createdOpts[0]).toMatchObject({
      transparent: true,
      frame: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
    });

    const defaultPos = getDefaultPetPosition(workArea);
    expect(defaultPos).toEqual({
      x: 1920 - 176 - 24,
      y: 1040 - 196 - 24,
    });

    expect(clampPetPosition(-50, 5000, 176, 196, workArea)).toEqual({
      x: 0,
      y: 1040 - 196,
    });

    const moved = petManager.moveBy(1000, 1000);
    expect(moved).toEqual({ x: 1920 - 176, y: 1040 - 196 });

    petManager.hide();
    expect(petManager.isVisible()).toBe(false);
    expect(createdWins[0]!.hide).toHaveBeenCalledTimes(1);

    petManager.show();
    expect(petManager.isVisible()).toBe(true);
    expect(createdWins[0]!.showInactive).toHaveBeenCalledTimes(1);
  });
});

describe('Tray Manager & Actions', () => {
  it('builds tray menu items with accurate visibility states and triggers actions', () => {
    const actions = {
      openDashboard: vi.fn(),
      showPet: vi.fn(),
      hidePet: vi.fn(),
      openSettings: vi.fn(),
      quit: vi.fn(),
    };

    const templateVisible = buildTrayMenuTemplate(actions, true);
    const labels = templateVisible
      .filter((item) => item.label)
      .map((item) => item.label);
    expect(labels).toEqual([
      'Open Dashboard',
      'Show Pet',
      'Hide Pet',
      'Settings',
      'Quit',
    ]);

    const showItem = templateVisible.find((i) => i.label === 'Show Pet');
    const hideItem = templateVisible.find((i) => i.label === 'Hide Pet');
    expect(showItem?.enabled).toBe(false);
    expect(hideItem?.enabled).toBe(true);

    templateVisible.find((i) => i.label === 'Open Dashboard')?.click?.({} as never, undefined, {} as never);
    templateVisible.find((i) => i.label === 'Hide Pet')?.click?.({} as never, undefined, {} as never);
    templateVisible.find((i) => i.label === 'Settings')?.click?.({} as never, undefined, {} as never);
    templateVisible.find((i) => i.label === 'Quit')?.click?.({} as never, undefined, {} as never);

    expect(actions.openDashboard).toHaveBeenCalledTimes(1);
    expect(actions.hidePet).toHaveBeenCalledTimes(1);
    expect(actions.openSettings).toHaveBeenCalledTimes(1);
    expect(actions.quit).toHaveBeenCalledTimes(1);

    const createFromBuffer = vi.fn(() => ({ isMockIcon: true }));
    createCompanionTrayIcon({ createFromBuffer } as never);
    const pngArg = (createFromBuffer.mock.calls[0] as unknown[] | undefined)?.[0];
    expect(Buffer.isBuffer(pngArg)).toBe(true);
    // PNG magic bytes: 89 50 4E 47
    expect((pngArg as Buffer).subarray(0, 4)).toEqual(Buffer.from([137, 80, 78, 71]));

    const trayInstance = {
      setToolTip: vi.fn(),
      setContextMenu: vi.fn(),
      on: vi.fn(),
      destroy: vi.fn(),
      isDestroyed: vi.fn(() => false),
    };
    const trayManager = new TrayManager(actions, {
      TrayCtor: vi.fn(() => trayInstance) as never,
      MenuApi: { buildFromTemplate: vi.fn((t) => t as never) },
      nativeImageApi: { createFromBuffer } as never,
    });

    trayManager.init(false);
    expect(trayInstance.setToolTip).toHaveBeenCalled();
    expect(trayInstance.setContextMenu).toHaveBeenCalled();
    trayManager.destroy();
    expect(trayInstance.destroy).toHaveBeenCalledTimes(1);
  });
});

describe('IPC Validation, Preload Bridge, & Notification Coordinator', () => {
  it('validates IPC payloads and rejects malformed arguments', async () => {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    const mockIpcMain = {
      removeHandler: vi.fn(),
      handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
        handlers.set(channel, handler);
      }),
    };

    const snapshot = {
      petVisible: true,
      petMood: 'resting' as const,
      invitationDismissed: false,
      activeSection: 'overview' as const,
      monitoringStatus: 'active' as const,
      trackingEnabled: true,
      browserTrackingEnabled: true,
      browserConnectionStatus: 'connected' as const,
      monitoringError: null,
    };

    const controller: CompanionIpcController = {
      openDashboard: vi.fn(() => snapshot),
      navigateDashboard: vi.fn(() => snapshot),
      showPet: vi.fn(() => snapshot),
      hidePet: vi.fn(() => snapshot),
      setPetVisible: vi.fn(() => snapshot),
      setPetMood: vi.fn(() => snapshot),
      movePetBy: vi.fn(() => ({ x: 10, y: 20 })),
      getAppState: vi.fn(() => snapshot),
      dismissInvitation: vi.fn(() => snapshot),
      acceptInvitation: vi.fn(() => snapshot),
      triggerDemoInvitation: vi.fn(() => snapshot),
    };

    registerIpcHandlers(controller, {
      ipcMainApi: mockIpcMain,
      isAllowedSender: (url) => isAllowedNavigationUrl(url),
    });

    const validEvent = { senderFrame: { url: 'file:///C:/app/index.html' } };
    const evilEvent = { senderFrame: { url: 'https://evil.example/payload.html' } };

    expect(() =>
      handlers.get(IPC_CHANNELS.OPEN_DASHBOARD)?.(evilEvent, 'overview')
    ).toThrow('Unauthorized IPC sender frame');

    expect(() =>
      handlers.get(IPC_CHANNELS.NAVIGATE_DASHBOARD)?.(validEvent, 'invalid-section')
    ).toThrow(TypeError);
    expect(() =>
      handlers.get(IPC_CHANNELS.SET_PET_VISIBLE)?.(validEvent, 'yes')
    ).toThrow(TypeError);
    expect(() =>
      handlers.get(IPC_CHANNELS.SET_PET_MOOD)?.(validEvent, 'angry')
    ).toThrow(TypeError);
    expect(() =>
      handlers.get(IPC_CHANNELS.MOVE_PET_BY)?.(validEvent, { deltaX: Number.NaN, deltaY: 5 })
    ).toThrow(TypeError);

    handlers.get(IPC_CHANNELS.NAVIGATE_DASHBOARD)?.(validEvent, 'goals');
    expect(controller.navigateDashboard).toHaveBeenCalledWith('goals');

    handlers.get(IPC_CHANNELS.MOVE_PET_BY)?.(validEvent, { deltaX: 12, deltaY: -8 });
    expect(controller.movePetBy).toHaveBeenCalledWith(12, -8);
  });

  it('preload bridge strips raw Electron event and validates client inputs', async () => {
    const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
    const mockIpcRenderer = {
      invoke: vi.fn().mockResolvedValue({}),
      on: vi.fn((channel: string, fn: (...args: unknown[]) => void) => {
        const list = listeners.get(channel) ?? [];
        list.push(fn);
        listeners.set(channel, list);
        return mockIpcRenderer;
      }),
      removeListener: vi.fn(() => mockIpcRenderer),
    };

    const api = createCompanionBridgeApi(
      mockIpcRenderer as unknown as Parameters<typeof createCompanionBridgeApi>[0]
    );
    await api.openDashboard('insights');
    expect(mockIpcRenderer.invoke).toHaveBeenCalledWith(
      IPC_CHANNELS.OPEN_DASHBOARD,
      'insights'
    );

    await expect(api.navigateDashboard('bad' as never)).rejects.toThrow(TypeError);

    const onNav = vi.fn();
    const unsubscribe = api.onDashboardNavigate(onNav);
    for (const fn of listeners.get(IPC_CHANNELS.DASHBOARD_NAVIGATE_EVENT) ?? []) {
      fn({ sender: 'secret' }, 'goals');
    }
    expect(onNav).toHaveBeenCalledWith('goals');
    unsubscribe();
    expect(mockIpcRenderer.removeListener).toHaveBeenCalled();
  });

  it('tracks session notification invitation state cleanly', () => {
    const coordinator = new NotificationCoordinator();
    expect(coordinator.isInvitationDismissed()).toBe(false);

    coordinator.dismissInvitationForSession();
    expect(coordinator.isInvitationDismissed()).toBe(true);

    coordinator.triggerDemoInvitation();
    expect(coordinator.isInvitationDismissed()).toBe(false);
    expect(coordinator.getPetMood()).toBe('curious');

    coordinator.acceptInvitation();
    expect(coordinator.isInvitationDismissed()).toBe(true);
    expect(coordinator.getPetMood()).toBe('happy');
    expect(coordinator.getActiveSection()).toBe('overview');
  });
});

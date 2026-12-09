import {
  BrowserWindow as ElectronBrowserWindow,
  screen as electronScreen,
  type Rectangle,
} from 'electron';
import { attachWindowSecurityGuards, getSecureWebPreferences } from './security';

export const PET_WINDOW_WIDTH = 176;
export const PET_WINDOW_HEIGHT = 196;
export const PET_DEFAULT_MARGIN = 24;

export interface PetPosition {
  x: number;
  y: number;
}

export function clampPetPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  workArea: Rectangle
): PetPosition {
  const minX = workArea.x;
  const maxX = Math.max(minX, workArea.x + workArea.width - width);
  const minY = workArea.y;
  const maxY = Math.max(minY, workArea.y + workArea.height - height);

  return {
    x: Math.round(Math.min(Math.max(x, minX), maxX)),
    y: Math.round(Math.min(Math.max(y, minY), maxY)),
  };
}

export function getDefaultPetPosition(
  workArea: Rectangle,
  width: number = PET_WINDOW_WIDTH,
  height: number = PET_WINDOW_HEIGHT,
  margin: number = PET_DEFAULT_MARGIN
): PetPosition {
  return clampPetPosition(
    workArea.x + workArea.width - width - margin,
    workArea.y + workArea.height - height - margin,
    width,
    height,
    workArea
  );
}

export interface PetWindowOptions {
  preloadPath: string;
  petHtmlPath: string;
  devServerUrl?: string;
  initialPosition?: { x: number | null; y: number | null };
  initialVisible?: boolean;
  BrowserWindowCtor?: typeof ElectronBrowserWindow;
  screenApi?: Pick<typeof electronScreen, 'getPrimaryDisplay' | 'getDisplayMatching'>;
  onVisibilityChanged?: (visible: boolean) => void;
  onPositionChanged?: (position: PetPosition) => void;
}

export class PetWindowManager {
  private window: ElectronBrowserWindow | null = null;
  private visible: boolean;
  private readonly options: PetWindowOptions;

  constructor(options: PetWindowOptions) {
    this.options = options;
    this.visible = options.initialVisible ?? true;
  }

  public getWindow(): ElectronBrowserWindow | null {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }
    return null;
  }

  public isVisible(): boolean {
    const win = this.getWindow();
    if (!win) {
      return false;
    }
    return this.visible;
  }

  public create(): ElectronBrowserWindow {
    const existing = this.getWindow();
    if (existing) {
      return existing;
    }

    const screenApi = this.options.screenApi ?? electronScreen;
    const primaryWorkArea = screenApi.getPrimaryDisplay().workArea;
    let initialPos = getDefaultPetPosition(primaryWorkArea);

    if (
      typeof this.options.initialPosition?.x === 'number' &&
      typeof this.options.initialPosition?.y === 'number'
    ) {
      const targetRect: Rectangle = {
        x: this.options.initialPosition.x,
        y: this.options.initialPosition.y,
        width: PET_WINDOW_WIDTH,
        height: PET_WINDOW_HEIGHT,
      };
      const display = screenApi.getDisplayMatching(targetRect);
      initialPos = clampPetPosition(
        targetRect.x,
        targetRect.y,
        PET_WINDOW_WIDTH,
        PET_WINDOW_HEIGHT,
        display.workArea
      );
    }

    const WindowCtor = this.options.BrowserWindowCtor ?? ElectronBrowserWindow;
    const win = new WindowCtor({
      width: PET_WINDOW_WIDTH,
      height: PET_WINDOW_HEIGHT,
      x: initialPos.x,
      y: initialPos.y,
      transparent: true,
      frame: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      // Keep focusable:false so clicking or dragging the desktop pet never steals keyboard focus.
      focusable: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: getSecureWebPreferences(this.options.preloadPath),
    });

    this.window = win;
    attachWindowSecurityGuards(win, this.options.devServerUrl);

    // Explicitly reinforce floating level on Windows so pet stays above normal application windows.
    win.setAlwaysOnTop(true, 'floating');

    win.once('ready-to-show', () => {
      if (!win.isDestroyed() && this.visible) {
        win.showInactive();
      }
    });

    win.on('closed', () => {
      if (this.window === win) {
        this.window = null;
      }
    });

    if (this.options.devServerUrl) {
      void win.loadURL(`${this.options.devServerUrl}/pet.html`);
    } else {
      void win.loadFile(this.options.petHtmlPath);
    }

    return win;
  }

  public show(): void {
    const win = this.getWindow() ?? this.create();
    this.visible = true;
    if (typeof win.showInactive === 'function') {
      win.showInactive();
    } else {
      win.show();
    }
    win.setAlwaysOnTop(true, 'floating');
    this.options.onVisibilityChanged?.(true);
  }

  public hide(): void {
    const win = this.getWindow();
    this.visible = false;
    if (win && !win.isDestroyed()) {
      win.hide();
    }
    this.options.onVisibilityChanged?.(false);
  }

  public setVisible(visible: boolean): void {
    if (visible) {
      this.show();
    } else {
      this.hide();
    }
  }

  public moveBy(deltaX: number, deltaY: number): PetPosition | null {
    const win = this.getWindow();
    if (!win || win.isDestroyed()) {
      return null;
    }

    const bounds = win.getBounds();
    const screenApi = this.options.screenApi ?? electronScreen;
    const display = screenApi.getDisplayMatching(bounds);
    const clamped = clampPetPosition(
      bounds.x + deltaX,
      bounds.y + deltaY,
      bounds.width,
      bounds.height,
      display.workArea
    );

    win.setPosition(clamped.x, clamped.y, false);
    this.options.onPositionChanged?.(clamped);
    return clamped;
  }

  public destroy(): void {
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.destroy();
    }
    this.window = null;
  }
}

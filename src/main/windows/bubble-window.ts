import {
  BrowserWindow as ElectronBrowserWindow,
  screen as electronScreen,
  type Rectangle,
} from 'electron';
import type { CatBubbleSide } from '@shared/types';
import { attachWindowSecurityGuards, getSecureWebPreferences } from './security';

export const BUBBLE_WINDOW_WIDTH = 318;
export const BUBBLE_WINDOW_HEIGHT = 178;
export const BUBBLE_GAP_PX = 8;

export interface ComputedBubblePlacement {
  bounds: Rectangle;
  side: CatBubbleSide;
}

/**
 * Computes screen-edge & multi-monitor safe bounds for the Cat's attached speech bubble.
 * Never overlaps the Cat's face and always stays inside the active display's workArea.
 */
export function computeBubbleBounds(
  petBounds: Rectangle,
  workArea: Rectangle,
  bubbleWidth: number = BUBBLE_WINDOW_WIDTH,
  bubbleHeight: number = BUBBLE_WINDOW_HEIGHT,
  gap: number = BUBBLE_GAP_PX
): ComputedBubblePlacement {
  const minX = workArea.x;
  const maxX = Math.max(minX, workArea.x + workArea.width - bubbleWidth);
  const minY = workArea.y;
  const maxY = Math.max(minY, workArea.y + workArea.height - bubbleHeight);

  const leftX = petBounds.x - bubbleWidth - gap;
  const rightX = petBounds.x + petBounds.width + gap;

  let side: CatBubbleSide = 'left';
  let chosenX = leftX;
  let chosenY = petBounds.y + petBounds.height - bubbleHeight - 12;

  if (leftX >= minX) {
    side = 'left';
    chosenX = leftX;
  } else if (rightX + bubbleWidth <= workArea.x + workArea.width) {
    side = 'right';
    chosenX = rightX;
  } else {
    side = 'top';
    chosenX = petBounds.x + Math.round((petBounds.width - bubbleWidth) / 2);
    chosenY = petBounds.y - bubbleHeight - gap;
    if (chosenY < minY) {
      // Fallback below/right clamped if at top corner on very tiny workArea
      chosenY = petBounds.y + petBounds.height + gap;
    }
  }

  return {
    side,
    bounds: {
      x: Math.round(Math.min(Math.max(chosenX, minX), maxX)),
      y: Math.round(Math.min(Math.max(chosenY, minY), maxY)),
      width: bubbleWidth,
      height: bubbleHeight,
    },
  };
}

export interface BubbleWindowOptions {
  preloadPath: string;
  bubbleHtmlPath: string;
  devServerUrl?: string;
  BrowserWindowCtor?: typeof ElectronBrowserWindow;
  screenApi?: Pick<typeof electronScreen, 'getPrimaryDisplay' | 'getDisplayMatching'>;
  onSideChanged?: (side: CatBubbleSide) => void;
}

export class BubbleWindowManager {
  private window: ElectronBrowserWindow | null = null;
  private readonly options: BubbleWindowOptions;
  private lastSide: CatBubbleSide = 'left';
  private visible = false;

  constructor(options: BubbleWindowOptions) {
    this.options = options;
  }

  public getWindow(): ElectronBrowserWindow | null {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }
    return null;
  }

  public isVisible(): boolean {
    const win = this.getWindow();
    return Boolean(win && this.visible);
  }

  public getSide(): CatBubbleSide {
    return this.lastSide;
  }

  public create(initialPetBounds?: Rectangle): ElectronBrowserWindow {
    const existing = this.getWindow();
    if (existing) {
      return existing;
    }

    const screenApi = this.options.screenApi ?? electronScreen;
    const primaryWorkArea = screenApi.getPrimaryDisplay().workArea;
    const fallbackPet: Rectangle = initialPetBounds ?? {
      x: primaryWorkArea.x + primaryWorkArea.width - 200,
      y: primaryWorkArea.y + primaryWorkArea.height - 220,
      width: 176,
      height: 196,
    };
    const display = screenApi.getDisplayMatching(fallbackPet);
    const placement = computeBubbleBounds(fallbackPet, display.workArea);
    this.lastSide = placement.side;

    const WindowCtor = this.options.BrowserWindowCtor ?? ElectronBrowserWindow;
    const win = new WindowCtor({
      width: BUBBLE_WINDOW_WIDTH,
      height: BUBBLE_WINDOW_HEIGHT,
      x: placement.bounds.x,
      y: placement.bounds.y,
      transparent: true,
      frame: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      show: false,
      webPreferences: getSecureWebPreferences(this.options.preloadPath),
    });

    this.window = win;
    attachWindowSecurityGuards(win, this.options.devServerUrl);
    win.setAlwaysOnTop(true, 'floating');

    win.on('closed', () => {
      if (this.window === win) {
        this.window = null;
        this.visible = false;
      }
    });

    if (this.options.devServerUrl) {
      void win.loadURL(`${this.options.devServerUrl}/bubble.html`);
    } else {
      void win.loadFile(this.options.bubbleHtmlPath);
    }

    return win;
  }

  public anchorToPet(petBounds: Rectangle): CatBubbleSide {
    const screenApi = this.options.screenApi ?? electronScreen;
    const display = screenApi.getDisplayMatching(petBounds);
    const placement = computeBubbleBounds(petBounds, display.workArea);
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.setPosition(placement.bounds.x, placement.bounds.y, false);
    }
    if (this.lastSide !== placement.side) {
      this.lastSide = placement.side;
      this.options.onSideChanged?.(placement.side);
    }
    return placement.side;
  }

  public show(petBounds: Rectangle): CatBubbleSide {
    const win = this.getWindow() ?? this.create(petBounds);
    const side = this.anchorToPet(petBounds);
    this.visible = true;
    const reveal = () => {
      if (!win.isDestroyed() && this.visible) {
        if (typeof win.showInactive === 'function') {
          win.showInactive();
        } else {
          win.show();
        }
        win.setAlwaysOnTop(true, 'floating');
      }
    };
    if (win.webContents?.isLoading?.()) {
      win.once('ready-to-show', reveal);
    } else {
      reveal();
    }
    return side;
  }

  public hide(): void {
    this.visible = false;
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.hide();
    }
  }

  public destroy(): void {
    this.visible = false;
    const win = this.getWindow();
    if (win && !win.isDestroyed()) {
      win.destroy();
    }
    this.window = null;
  }
}

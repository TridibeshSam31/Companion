import {
  BrowserWindow as ElectronBrowserWindow,
  type NativeImage,
} from 'electron';
import { IPC_CHANNELS } from '@shared/ipc';
import type { NavSection } from '@shared/types';
import { attachWindowSecurityGuards, getSecureWebPreferences } from './security';

export interface DashboardWindowOptions {
  preloadPath: string;
  rendererHtmlPath: string;
  devServerUrl?: string;
  icon?: NativeImage | string;
  BrowserWindowCtor?: typeof ElectronBrowserWindow;
  onClosed?: () => void;
}

export class DashboardWindowManager {
  private window: ElectronBrowserWindow | null = null;
  private readonly options: DashboardWindowOptions;

  constructor(options: DashboardWindowOptions) {
    this.options = options;
  }

  public getWindow(): ElectronBrowserWindow | null {
    if (this.window && !this.window.isDestroyed()) {
      return this.window;
    }
    return null;
  }

  public openOrFocus(initialSection?: NavSection): ElectronBrowserWindow {
    const existing = this.getWindow();
    if (existing) {
      if (existing.isMinimized()) {
        existing.restore();
      }
      if (!existing.isVisible()) {
        existing.show();
      }
      existing.focus();
      if (initialSection) {
        existing.webContents.send(
          IPC_CHANNELS.DASHBOARD_NAVIGATE_EVENT,
          initialSection
        );
      }
      return existing;
    }

    const WindowCtor = this.options.BrowserWindowCtor ?? ElectronBrowserWindow;
    const win = new WindowCtor({
      width: 1200,
      height: 780,
      minWidth: 920,
      minHeight: 620,
      title: 'COMPANION',
      backgroundColor: '#0b0c10',
      autoHideMenuBar: true,
      icon: this.options.icon,
      show: false,
      webPreferences: getSecureWebPreferences(this.options.preloadPath),
    });

    this.window = win;
    attachWindowSecurityGuards(win, this.options.devServerUrl);

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        win.show();
        win.focus();
      }
    });

    if (initialSection) {
      win.webContents.once('did-finish-load', () => {
        if (!win.isDestroyed()) {
          win.webContents.send(
            IPC_CHANNELS.DASHBOARD_NAVIGATE_EVENT,
            initialSection
          );
        }
      });
    }

    win.on('closed', () => {
      if (this.window === win) {
        this.window = null;
      }
      this.options.onClosed?.();
    });

    if (this.options.devServerUrl) {
      void win.loadURL(`${this.options.devServerUrl}/index.html`);
    } else {
      void win.loadFile(this.options.rendererHtmlPath);
    }

    return win;
  }

  public closeIfOpen(): void {
    const existing = this.getWindow();
    if (existing) {
      existing.close();
    }
  }
}

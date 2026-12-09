import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { join } from 'node:path';
import type { AppUpdateStatus } from '@shared/types';

export interface AutoUpdaterAdapter {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  setFeedURL?: (options: { provider: 'generic'; url: string }) => void;
  checkForUpdates: () => Promise<unknown>;
  downloadUpdate: () => Promise<unknown>;
  quitAndInstall: (isSilent?: boolean, isForceRunAfter?: boolean) => void;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface UpdateServiceOptions {
  currentVersion: string;
  isPackaged: boolean;
  resourcesPath?: string;
  userDataDir: string;
  databasePath: string;
  configuredFeedUrl?: string | null;
  updaterAdapter?: AutoUpdaterAdapter | null;
  prepareForRestart?: () => void;
  onStatusChanged?: (status: AppUpdateStatus) => void;
  onLogError?: (message: string) => void;
  now?: () => Date;
}

const MAX_PRE_UPDATE_BACKUPS = 5;

function sanitizeUpdaterErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const withoutHeaders = raw.split(/\bHeaders:/i)[0] ?? raw;
  const normalized = withoutHeaders.replace(/\s+/g, ' ').trim();
  if (
    /\b404\b/i.test(normalized) ||
    /Cannot find latest\.yml/i.test(normalized)
  ) {
    return 'No published release feed is available at the configured URL yet.';
  }
  return normalized.length > 180
    ? `${normalized.slice(0, 177)}...`
    : normalized || 'Unknown update error';
}

function loadElectronUpdaterAdapter(): AutoUpdaterAdapter | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('electron-updater') as {
      autoUpdater?: AutoUpdaterAdapter;
    };
    return mod?.autoUpdater ?? null;
  } catch {
    return null;
  }
}

/**
 * Safely manages application updates without interrupting active monitoring
 * and backs up the local SQLite database before any update restart.
 */
export class UpdateService {
  private readonly options: UpdateServiceOptions;
  private readonly backupsDir: string;
  private readonly now: () => Date;
  private readonly feedUrl: string | null;
  private readonly hasPackagedFeedFile: boolean;
  private readonly adapter: AutoUpdaterAdapter | null;
  private listenersAttached = false;
  private status: AppUpdateStatus;

  constructor(options: UpdateServiceOptions) {
    this.options = options;
    this.backupsDir = join(options.userDataDir, 'backups');
    this.now = options.now ?? (() => new Date());

    const envUrl =
      options.configuredFeedUrl ?? process.env.COMPANION_UPDATE_URL ?? null;
    this.feedUrl = envUrl && envUrl.trim().startsWith('https://') ? envUrl.trim() : null;
    this.hasPackagedFeedFile = Boolean(
      options.isPackaged &&
        options.resourcesPath &&
        existsSync(join(options.resourcesPath, 'app-update.yml'))
    );

    const isConfigured = Boolean(this.feedUrl || this.hasPackagedFeedFile);
    this.adapter =
      options.updaterAdapter !== undefined
        ? options.updaterAdapter
        : isConfigured
          ? loadElectronUpdaterAdapter()
          : null;

    this.status = {
      status: isConfigured ? 'idle' : 'unconfigured',
      currentVersion: options.currentVersion,
      availableVersion: null,
      releaseDate: null,
      progressPercent: null,
      downloadedVersion: null,
      message: isConfigured
        ? 'Ready to check for updates.'
        : 'Auto-update feed is not configured for this beta build. Configure COMPANION_UPDATE_URL or publish metadata in electron-builder to activate updates.',
      isConfigured,
      feedUrl: this.feedUrl,
      lastCheckedAt: null,
    };

    this.setupAdapter();
  }

  public getStatus(): AppUpdateStatus {
    return { ...this.status };
  }

  public getBackupsDir(): string {
    return this.backupsDir;
  }

  private setStatus(partial: Partial<AppUpdateStatus>): AppUpdateStatus {
    this.status = { ...this.status, ...partial };
    this.options.onStatusChanged?.(this.getStatus());
    return this.getStatus();
  }

  private setupAdapter(): void {
    if (!this.adapter || this.listenersAttached) {
      return;
    }
    this.listenersAttached = true;
    this.adapter.autoDownload = false;
    this.adapter.autoInstallOnAppQuit = false;

    if (this.feedUrl && this.adapter.setFeedURL) {
      this.adapter.setFeedURL({ provider: 'generic', url: this.feedUrl });
    }

    this.adapter.on('checking-for-update', () => {
      this.setStatus({
        status: 'checking',
        message: 'Checking for updates in the background...',
      });
    });

    this.adapter.on('update-available', (info: unknown) => {
      const rec = (info ?? {}) as { version?: string; releaseDate?: string };
      this.setStatus({
        status: 'available',
        availableVersion: rec.version ?? null,
        releaseDate: rec.releaseDate ?? null,
        progressPercent: null,
        message: rec.version
          ? `Version ${rec.version} is available to download.`
          : 'A new update is available.',
        lastCheckedAt: this.now().toISOString(),
      });
    });

    this.adapter.on('update-not-available', () => {
      this.setStatus({
        status: 'not_available',
        availableVersion: null,
        progressPercent: null,
        message: `You are running the latest version (${this.options.currentVersion}).`,
        lastCheckedAt: this.now().toISOString(),
      });
    });

    this.adapter.on('download-progress', (progressObj: unknown) => {
      const rec = (progressObj ?? {}) as { percent?: number };
      const pct =
        typeof rec.percent === 'number' && Number.isFinite(rec.percent)
          ? Math.max(0, Math.min(100, Math.round(rec.percent)))
          : null;
      this.setStatus({
        status: 'downloading',
        progressPercent: pct,
        message:
          pct !== null ? `Downloading update (${pct}%)...` : 'Downloading update...',
      });
    });

    this.adapter.on('update-downloaded', (info: unknown) => {
      const rec = (info ?? {}) as { version?: string };
      this.setStatus({
        status: 'downloaded',
        downloadedVersion: rec.version ?? this.status.availableVersion,
        progressPercent: 100,
        message: 'Update downloaded and verified. Ready to install when convenient.',
      });
    });

    this.adapter.on('error', (err: unknown) => {
      const msg = sanitizeUpdaterErrorMessage(err);
      this.options.onLogError?.(`Update error: ${msg}`);
      this.setStatus({
        status: 'error',
        progressPercent: null,
        message: `Update check or download failed: ${msg}`,
      });
    });
  }

  public async checkForUpdates(): Promise<AppUpdateStatus> {
    if (!this.status.isConfigured || !this.adapter) {
      return this.setStatus({
        status: 'unconfigured',
        message:
          'Auto-update feed is not configured for this beta build. Monitoring continues unaffected.',
        lastCheckedAt: this.now().toISOString(),
      });
    }

    // Single-flight protection against duplicate update checks/downloads
    if (this.status.status === 'checking' || this.status.status === 'downloading') {
      return this.getStatus();
    }

    this.setStatus({
      status: 'checking',
      message: 'Checking for updates...',
      lastCheckedAt: this.now().toISOString(),
    });

    try {
      await this.adapter.checkForUpdates();
    } catch (err) {
      const msg = sanitizeUpdaterErrorMessage(err);
      this.options.onLogError?.(`checkForUpdates failed: ${msg}`);
      this.setStatus({
        status: 'error',
        message: `Unable to check for updates: ${msg}`,
      });
    }
    return this.getStatus();
  }

  public async downloadUpdate(): Promise<AppUpdateStatus> {
    if (!this.status.isConfigured || !this.adapter) {
      return this.getStatus();
    }
    if (this.status.status === 'downloading' || this.status.status === 'downloaded') {
      return this.getStatus();
    }
    if (this.status.status !== 'available') {
      return this.getStatus();
    }

    this.setStatus({
      status: 'downloading',
      progressPercent: 0,
      message: 'Starting update download...',
    });

    try {
      await this.adapter.downloadUpdate();
    } catch (err) {
      const msg = sanitizeUpdaterErrorMessage(err);
      this.options.onLogError?.(`downloadUpdate failed: ${msg}`);
      this.setStatus({
        status: 'error',
        progressPercent: null,
        message: `Download interrupted or failed: ${msg}`,
      });
    }
    return this.getStatus();
  }

  /**
   * Preserves local SQLite data in a versioned backup before shutting down cleanly
   * and handing off to the installer.
   */
  public createPreUpdateBackup(): string | null {
    if (!existsSync(this.options.databasePath)) {
      return null;
    }
    mkdirSync(this.backupsDir, { recursive: true });
    const stamp = this.now().toISOString().replace(/[:.]/g, '-');
    const destPath = join(
      this.backupsDir,
      `companion-pre-update-${this.options.currentVersion}-${stamp}.db`
    );
    copyFileSync(this.options.databasePath, destPath);

    const existing = readdirSync(this.backupsDir)
      .filter((name) => name.startsWith('companion-pre-update-') && name.endsWith('.db'))
      .sort()
      .reverse();
    for (const stale of existing.slice(MAX_PRE_UPDATE_BACKUPS)) {
      rmSync(join(this.backupsDir, stale), { force: true });
    }
    return destPath;
  }

  public installAndRestart(): { ok: boolean; message: string } {
    if (this.status.status !== 'downloaded' || !this.adapter) {
      return {
        ok: false,
        message: 'No downloaded update is ready to install.',
      };
    }

    try {
      this.createPreUpdateBackup();
      this.options.prepareForRestart?.();
      this.adapter.quitAndInstall(false, true);
      return {
        ok: true,
        message: 'Installing update and restarting COMPANION...',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.options.onLogError?.(`installAndRestart failed: ${msg}`);
      return {
        ok: false,
        message: `Failed to launch installer: ${msg}`,
      };
    }
  }
}

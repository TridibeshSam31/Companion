import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { arch, platform, release } from 'node:os';
import { join } from 'node:path';
import type {
  AppUpdateStatus,
  BrowserConnectionStatus,
  DiagnosticErrorEntry,
  MonitoringStatus,
  SanitizedDiagnosticBundle,
} from '@shared/types';

const DEFAULT_MAX_LOG_BYTES = 512 * 1024;
const DEFAULT_MAX_FILES = 5;
const DEFAULT_RETENTION_DAYS = 14;

/**
 * Scrubs API keys, bearer tokens, named pipe secrets, and URL query strings from log lines.
 */
export function sanitizeDiagnosticText(input: string): string {
  return input
    .replace(/\r?\n/g, ' ')
    .replace(/sk-[a-zA-Z0-9_-]{8,}/g, 'sk-[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(auth[_-]?token["'\s:=]+)([a-f0-9]{16,})/gi, '$1[REDACTED]')
    .replace(/(https?:\/\/[^/\s?#]+)(\/[^\s?#]*)(\?[^\s#]*)?/gi, '$1')
    .trim()
    .slice(0, 600);
}

export interface DiagnosticsManagerOptions {
  userDataDir: string;
  appVersion: string;
  isPackaged: boolean;
  maxLogBytes?: number;
  maxFiles?: number;
  retentionDays?: number;
  now?: () => Date;
}

/**
 * Privacy-conscious local diagnostic logger & bundle exporter.
 * Rotates local logs, enforces retention limits, scrubs secrets/URLs,
 * and captures unhandled runtime/update/sidecar errors without collecting PII.
 */
export class DiagnosticsManager {
  private readonly logsDir: string;
  private readonly logFilePath: string;
  private readonly appVersion: string;
  private readonly isPackaged: boolean;
  private readonly maxLogBytes: number;
  private readonly maxFiles: number;
  private readonly retentionDays: number;
  private readonly now: () => Date;
  private readonly recentErrors: DiagnosticErrorEntry[] = [];
  private readonly maxRecentErrors = 40;

  constructor(options: DiagnosticsManagerOptions) {
    this.logsDir = join(options.userDataDir, 'logs');
    this.logFilePath = join(this.logsDir, 'companion.log');
    this.appVersion = options.appVersion;
    this.isPackaged = options.isPackaged;
    this.maxLogBytes = options.maxLogBytes ?? DEFAULT_MAX_LOG_BYTES;
    this.maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
    this.retentionDays = options.retentionDays ?? DEFAULT_RETENTION_DAYS;
    this.now = options.now ?? (() => new Date());

    this.ensureDir();
    this.pruneOldLogs();
  }

  public getLogsDirectory(): string {
    return this.logsDir;
  }

  public getLogFilePath(): string {
    return this.logFilePath;
  }

  public getRecentErrors(): readonly DiagnosticErrorEntry[] {
    return [...this.recentErrors];
  }

  public log(
    level: 'info' | 'warn' | 'error',
    source: string,
    message: string
  ): void {
    const timestamp = this.now().toISOString();
    const cleanSource = sanitizeDiagnosticText(source).slice(0, 64) || 'app';
    const cleanMsg = sanitizeDiagnosticText(message);
    if (!cleanMsg) {
      return;
    }

    if (level === 'error') {
      this.recentErrors.unshift({
        timestamp,
        source: cleanSource,
        message: cleanMsg,
      });
      if (this.recentErrors.length > this.maxRecentErrors) {
        this.recentErrors.length = this.maxRecentErrors;
      }
    }

    const line = `${timestamp} [${level.toUpperCase()}] [${cleanSource}] ${cleanMsg}\n`;
    try {
      this.ensureDir();
      this.rotateIfNeeded();
      appendFileSync(this.logFilePath, line, 'utf8');
    } catch {
      // Never crash application if disk logging is temporarily unavailable
    }
  }

  public recordUnhandledError(source: string, err: unknown): void {
    const msg =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    this.log('error', source, msg);
  }

  public readRecentLogLines(limit = 120): string[] {
    try {
      if (!existsSync(this.logFilePath)) {
        return [];
      }
      const raw = readFileSync(this.logFilePath, 'utf8');
      const lines = raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      return lines.slice(-Math.max(1, limit)).map(sanitizeDiagnosticText);
    } catch {
      return [];
    }
  }

  public buildSanitizedBundle(params: {
    monitoringStatus: MonitoringStatus;
    databaseInitialized: boolean;
    lastPersistAt: string | null;
    lastPersistError: string | null;
    extensionStatus: BrowserConnectionStatus;
    lastHeartbeatAt: string | null;
    updateStatus: AppUpdateStatus;
    crashReportingOptIn: boolean;
  }): SanitizedDiagnosticBundle {
    return {
      exportedAt: this.now().toISOString(),
      appVersion: this.appVersion,
      osPlatform: platform(),
      osRelease: release(),
      osArch: arch(),
      electronVersion: process.versions.electron ?? 'node',
      nodeVersion: process.versions.node,
      isPackaged: this.isPackaged,
      monitoringStatus: params.monitoringStatus,
      databaseStatus: {
        initialized: params.databaseInitialized,
        lastPersistAt: params.lastPersistAt,
        lastPersistError: params.lastPersistError
          ? sanitizeDiagnosticText(params.lastPersistError)
          : null,
      },
      sidecarStatus: params.monitoringStatus,
      extensionStatus: params.extensionStatus,
      lastHeartbeatAt: params.lastHeartbeatAt,
      updateStatus: params.updateStatus,
      crashReportingOptIn: params.crashReportingOptIn,
      recentErrors: [...this.recentErrors],
      recentLogLines: this.readRecentLogLines(120),
    };
  }

  private ensureDir(): void {
    mkdirSync(this.logsDir, { recursive: true });
  }

  private rotateIfNeeded(): void {
    if (!existsSync(this.logFilePath)) {
      return;
    }
    const st = statSync(this.logFilePath);
    if (st.size < this.maxLogBytes) {
      return;
    }

    for (let i = this.maxFiles - 1; i >= 1; i--) {
      const older = join(this.logsDir, `companion.${i}.log`);
      const target = join(this.logsDir, `companion.${i + 1}.log`);
      if (existsSync(older)) {
        if (i + 1 >= this.maxFiles) {
          rmSync(older, { force: true });
        } else {
          renameSync(older, target);
        }
      }
    }
    renameSync(this.logFilePath, join(this.logsDir, 'companion.1.log'));
  }

  public pruneOldLogs(): number {
    let removed = 0;
    const cutoffMs =
      this.now().getTime() - this.retentionDays * 24 * 60 * 60 * 1000;
    try {
      for (const name of readdirSync(this.logsDir)) {
        if (!/^companion\.\d+\.log$/.test(name)) {
          continue;
        }
        const full = join(this.logsDir, name);
        const st = statSync(full);
        if (st.mtimeMs < cutoffMs) {
          rmSync(full, { force: true });
          removed += 1;
        }
      }
    } catch {
      // Ignore cleanup errors on startup
    }
    return removed;
  }
}

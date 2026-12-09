// @vitest-environment node
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IpcMain, IpcMainInvokeEvent } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import {
  DiagnosticsManager,
  sanitizeDiagnosticText,
} from '../../src/main/diagnostics/diagnostics-manager';
import { registerIpcHandlers } from '../../src/main/ipc';
import {
  UpdateService,
  type AutoUpdaterAdapter,
} from '../../src/main/services/update/update-service';
import { isAllowedExternalUrl } from '../../src/main/windows/security';
import { IPC_CHANNELS } from '../../src/shared/ipc';

describe('Phase 4 DiagnosticsManager, UpdateService, Onboarding Persistence & Security', () => {
  it('redacts sensitive secrets/URLs, rotates log files, prunes expired logs, and builds sanitized bundles', () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-diag-'));
    try {
      const now = new Date('2026-12-09T18:00:00.000Z');
      const mgr = new DiagnosticsManager({
        userDataDir: dir,
        appVersion: '0.4.0',
        isPackaged: true,
        maxLogBytes: 180,
        maxFiles: 3,
        retentionDays: 14,
        now: () => now,
      });

      const scrubbed = sanitizeDiagnosticText(
        'Authorization: Bearer abcdef.123456 sk-proj-secretkey999 auth_token=0123456789abcdef0123456789abcdef https://github.com/org/repo?secret=123'
      );
      expect(scrubbed).not.toContain('sk-proj-secretkey999');
      expect(scrubbed).not.toContain('abcdef.123456');
      expect(scrubbed).not.toContain('0123456789abcdef0123456789abcdef');
      expect(scrubbed).not.toContain('?secret=123');
      expect(scrubbed).toContain('https://github.com');

      // Trigger rotation
      for (let i = 0; i < 10; i++) {
        mgr.log('info', 'sidecar', `Diagnostic heartbeat cycle ${i} completed cleanly.`);
      }
      mgr.recordUnhandledError('test', new Error('Simulated crash sk-secret123456789'));

      const files = readdirSync(mgr.getLogsDirectory());
      expect(files).toContain('companion.log');
      expect(files.some((f) => /^companion\.\d+\.log$/.test(f))).toBe(true);

      // Prune stale rotated logs (>14 days old)
      const stalePath = join(mgr.getLogsDirectory(), 'companion.9.log');
      writeFileSync(stalePath, 'old log', 'utf8');
      const staleTime = new Date('2026-11-01T00:00:00.000Z');
      utimesSync(stalePath, staleTime, staleTime);
      expect(mgr.pruneOldLogs()).toBe(1);
      expect(existsSync(stalePath)).toBe(false);

      const bundle = mgr.buildSanitizedBundle({
        monitoringStatus: 'active',
        databaseInitialized: true,
        lastPersistAt: now.toISOString(),
        lastPersistError: null,
        extensionStatus: 'connected',
        lastHeartbeatAt: now.toISOString(),
        updateStatus: {
          status: 'unconfigured',
          currentVersion: '0.4.0',
          availableVersion: null,
          releaseDate: null,
          progressPercent: null,
          downloadedVersion: null,
          message: 'Unconfigured',
          isConfigured: false,
          feedUrl: null,
          lastCheckedAt: null,
        },
        crashReportingOptIn: false,
      });

      expect(bundle.appVersion).toBe('0.4.0');
      expect(bundle.databaseStatus.initialized).toBe(true);
      expect(bundle.extensionStatus).toBe('connected');
      expect(bundle.recentErrors[0]?.message).not.toContain('sk-secret123456789');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('handles unconfigured updates honestly, prevents duplicate checks, backs up SQLite before install, and captures errors', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-update-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db = new CompanionSqliteDatabase(dbPath);
      await db.initialize();
      db.close();

      // 1. Unconfigured updater reports honest unconfigured state without throwing
      const unconfigured = new UpdateService({
        currentVersion: '0.4.0',
        isPackaged: false,
        userDataDir: dir,
        databasePath: dbPath,
      });
      expect(unconfigured.getStatus().status).toBe('unconfigured');
      expect((await unconfigured.checkForUpdates()).status).toBe('unconfigured');

      // 2. Configured updater lifecycle + SQLite backup before quitAndInstall
      const listeners = new Map<string, (...args: unknown[]) => void>();
      let checkCalls = 0;
      let downloadCalls = 0;
      let quitCalled = false;
      let preparedForRestart = false;

      const fakeAdapter: AutoUpdaterAdapter = {
        autoDownload: true,
        autoInstallOnAppQuit: true,
        setFeedURL: vi.fn(),
        on(evt, cb) {
          listeners.set(evt, cb);
        },
        async checkForUpdates() {
          checkCalls += 1;
          listeners.get('checking-for-update')?.();
          listeners.get('update-available')?.({ version: '0.4.1', releaseDate: '2026-12-10' });
        },
        async downloadUpdate() {
          downloadCalls += 1;
          listeners.get('download-progress')?.({ percent: 65 });
          listeners.get('update-downloaded')?.({ version: '0.4.1' });
        },
        quitAndInstall() {
          quitCalled = true;
        },
      };

      const configured = new UpdateService({
        currentVersion: '0.4.0',
        isPackaged: true,
        userDataDir: dir,
        databasePath: dbPath,
        configuredFeedUrl: 'https://updates.example.invalid/companion',
        updaterAdapter: fakeAdapter,
        prepareForRestart: () => {
          preparedForRestart = true;
        },
      });

      const afterCheck = await configured.checkForUpdates();
      expect(checkCalls).toBe(1);
      expect(afterCheck.status).toBe('available');
      expect(afterCheck.availableVersion).toBe('0.4.1');

      const afterDl = await configured.downloadUpdate();
      expect(downloadCalls).toBe(1);
      expect(afterDl.status).toBe('downloaded');
      expect(afterDl.downloadedVersion).toBe('0.4.1');

      // Duplicate download call does nothing once already downloaded
      await configured.downloadUpdate();
      expect(downloadCalls).toBe(1);

      const installRes = configured.installAndRestart();
      expect(installRes.ok).toBe(true);
      expect(preparedForRestart).toBe(true);
      expect(quitCalled).toBe(true);

      const backups = readdirSync(configured.getBackupsDir());
      expect(backups.some((f) => f.startsWith('companion-pre-update-0.4.0-'))).toBe(true);

      // 3. Sanitize noisy 404 / HTTP header error strings (strips set-cookie etc.)
      const failingAdapter: AutoUpdaterAdapter = {
        autoDownload: false,
        autoInstallOnAppQuit: false,
        on: () => {},
        async checkForUpdates() {
          throw new Error(
            '404 "method: GET url: https://github.com/example/releases.atom" Headers: { "set-cookie": ["_gh_sess=secret"] }'
          );
        },
        async downloadUpdate() {},
        quitAndInstall() {},
      };
      const failingUpdater = new UpdateService({
        currentVersion: '0.4.0',
        isPackaged: true,
        userDataDir: dir,
        databasePath: dbPath,
        configuredFeedUrl: 'https://updates.example.invalid/companion',
        updaterAdapter: failingAdapter,
      });
      const failedStatus = await failingUpdater.checkForUpdates();
      expect(failedStatus.status).toBe('error');
      expect(failedStatus.message).not.toContain('set-cookie');
      expect(failedStatus.message).toContain('No published release feed');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('persists onboardingCompleted & crashReportingOptIn and enforces Phase 4 IPC validation and external URL safety', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-onboard-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db1 = new CompanionSqliteDatabase(dbPath);
      await db1.initialize();
      expect(db1.getUserSettings().onboardingCompleted).toBe(false);
      expect(db1.getUserSettings().crashReportingOptIn).toBe(false);

      db1.updateUserSettings({ onboardingCompleted: true, crashReportingOptIn: true });
      db1.close();

      const db2 = new CompanionSqliteDatabase(dbPath);
      await db2.initialize();
      expect(db2.getUserSettings().onboardingCompleted).toBe(true);
      expect(db2.getUserSettings().crashReportingOptIn).toBe(true);
      db2.close();

      // External URL validation allows HTTPS only
      expect(isAllowedExternalUrl('https://github.com/example')).toBe(true);
      expect(isAllowedExternalUrl('http://insecure.example.com')).toBe(false);
      expect(isAllowedExternalUrl('file:///C:/Windows/System32/cmd.exe')).toBe(false);
      expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);

      // Phase 4 IPC validation
      const handlers = new Map<
        string,
        (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
      >();
      const fakeIpc: Pick<IpcMain, 'handle' | 'removeHandler'> = {
        removeHandler(channel: string) {
          handlers.delete(channel);
        },
        handle(channel, listener) {
          handlers.set(channel, listener);
        },
      };

      const dummySnap = {
        petVisible: true,
        petMood: 'resting' as const,
        invitationDismissed: false,
        activeSection: 'overview' as const,
        monitoringStatus: 'active' as const,
        trackingEnabled: true,
        browserTrackingEnabled: false,
        browserConnectionStatus: 'disconnected' as const,
        monitoringError: null,
      };

      const completeOnboarding = vi.fn(() => ({} as never));
      registerIpcHandlers(
        {
          openDashboard: () => dummySnap,
          navigateDashboard: () => dummySnap,
          showPet: () => dummySnap,
          hidePet: () => dummySnap,
          setPetVisible: () => dummySnap,
          setPetMood: () => dummySnap,
          movePetBy: () => null,
          getAppState: () => dummySnap,
          dismissInvitation: () => dummySnap,
          acceptInvitation: () => dummySnap,
          triggerDemoInvitation: () => dummySnap,
          completeOnboarding,
        },
        { ipcMainApi: fakeIpc }
      );

      const handler = handlers.get(IPC_CHANNELS.COMPLETE_ONBOARDING);
      expect(handler).toBeDefined();
      expect(() => handler!({} as IpcMainInvokeEvent, { trackingEnabled: 'yes' })).toThrow(
        TypeError
      );
      handler!({} as IpcMainInvokeEvent, {
        trackingEnabled: true,
        browserTrackingEnabled: false,
        crashReportingOptIn: false,
      });
      expect(completeOnboarding).toHaveBeenCalledTimes(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BrowserEvent } from '@shared/browser-protocol';
import type {
  ActivityCategory,
  ActivityDashboardData,
  ActivityFilterOptions,
  BrowserConnectionStatus,
  MonitoringStatus,
  PetMood,
  TrackingDiagnosticsSnapshot,
} from '@shared/types';
import type {
  ClassificationUpdateInput,
  DomainRuleInput,
  GoalCreateInput,
  GoalMappingsUpdateInput,
  GoalUpdateInput,
  MonitorSettingsUpdate,
} from '@shared/ipc';
import {
  CompanionSqliteDatabase,
  resolveDateFilterRange,
} from '../database/sqlite-database';
import { PetStateManager } from '../pet/pet-state-manager';
import { BrowserSessionEngine } from './browser-session-engine';
import {
  parseSidecarEventLine,
  serializeControlCommand,
  type SidecarEvent,
} from './protocol';
import { SessionEngine } from './session-engine';
import { TrackingDiagnosticsRecorder } from './tracking-diagnostics';

export type SidecarSpawner = (
  binaryPath: string,
  args: string[]
) => ChildProcessWithoutNullStreams;

export interface ActivityMonitorServiceOptions {
  db: CompanionSqliteDatabase;
  petStateManager: PetStateManager;
  isDev?: boolean;
  sidecarBinaryPath?: string;
  spawnSidecar?: SidecarSpawner;
  onDataUpdated?: (data: ActivityDashboardData) => void;
  onCompanionEvent?: (event: 'user_returned' | 'tracking_paused') => void;
  isBrowserPipeConnected?: () => boolean;
  isNativeHostManifestPresent?: () => boolean;
  now?: () => Date;
}

export function resolveDefaultSidecarPath(appRootDir: string): string {
  const packagedPath =
    typeof process.resourcesPath === 'string'
      ? resolve(process.resourcesPath, 'bin/companion-activity-monitor.exe')
      : '';
  const candidates = [
    packagedPath,
    resolve(appRootDir, 'dist/native/companion-activity-monitor.exe'),
    resolve(
      appRootDir,
      'native/activity-monitor/target/x86_64-pc-windows-gnu/release/companion-activity-monitor.exe'
    ),
    resolve(
      appRootDir,
      'native/activity-monitor/target/release/companion-activity-monitor.exe'
    ),
    resolve(
      appRootDir,
      'native/activity-monitor/target/x86_64-pc-windows-gnu/debug/companion-activity-monitor.exe'
    ),
    resolve(
      appRootDir,
      'native/activity-monitor/target/debug/companion-activity-monitor.exe'
    ),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[1] ?? resolve(appRootDir, 'dist/native/companion-activity-monitor.exe');
}

export function getLocalDayStartIso(date: Date = new Date()): string {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  return start.toISOString();
}

export class ActivityMonitorService {
  private readonly db: CompanionSqliteDatabase;
  private readonly sessionEngine: SessionEngine;
  private readonly browserSessionEngine: BrowserSessionEngine;
  private readonly petStateManager: PetStateManager;
  private readonly sidecarBinaryPath: string;
  private readonly spawnSidecar: SidecarSpawner;
  private readonly onDataUpdated?: (data: ActivityDashboardData) => void;
  private readonly onCompanionEvent?: (
    event: 'user_returned' | 'tracking_paused'
  ) => void;
  private readonly isBrowserPipeConnected: () => boolean;
  private readonly isNativeHostManifestPresent: () => boolean;
  private readonly now: () => Date;

  private child: ChildProcessWithoutNullStreams | null = null;
  private stdoutBuffer = '';
  private monitoringStatus: MonitoringStatus = 'starting';
  private monitoringError: string | null = null;
  private databaseError: string | null = null;
  private isShuttingDown = false;
  private shutdownCompleted = false;
  private restartAttempts = 0;
  private restartTimer: NodeJS.Timeout | null = null;
  private isIdle = false;
  private idleStartedAtMs: number | null = null;
  private inactiveSinceAtMs: number | null = null;
  private isLocked = false;
  private browserConnected = false;
  private readonly diagnostics: TrackingDiagnosticsRecorder;

  constructor(options: ActivityMonitorServiceOptions) {
    this.db = options.db;
    this.petStateManager = options.petStateManager;
    this.diagnostics = new TrackingDiagnosticsRecorder(
      options.isDev ?? process.env.NODE_ENV !== 'production'
    );
    this.sessionEngine = new SessionEngine(
      this.db,
      undefined,
      (endedAtIso, endReason) => {
        this.browserSessionEngine.closeActiveDomainForParentEvent(
          endedAtIso,
          endReason
        );
      }
    );
    this.browserSessionEngine = new BrowserSessionEngine(
      this.db,
      this.sessionEngine
    );
    this.sidecarBinaryPath =
      options.sidecarBinaryPath ?? resolveDefaultSidecarPath(process.cwd());
    this.spawnSidecar =
      options.spawnSidecar ??
      ((binaryPath, args) =>
        spawn(binaryPath, args, {
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        }));
    this.onDataUpdated = options.onDataUpdated;
    this.onCompanionEvent = options.onCompanionEvent;
    this.isBrowserPipeConnected = options.isBrowserPipeConnected ?? (() => false);
    this.isNativeHostManifestPresent =
      options.isNativeHostManifestPresent ?? (() => false);
    this.now = options.now ?? (() => new Date());
  }

  public getMonitoringStatus(): MonitoringStatus {
    return this.monitoringStatus;
  }

  public getTrackingDiagnostics(): TrackingDiagnosticsSnapshot {
    const open = this.sessionEngine.getOpenInterval();
    const persist = this.db.getPersistenceStatus();
    return this.diagnostics.getSnapshot({
      monitoringStatus: this.monitoringStatus,
      activeSessionId: open?.sessionId ?? null,
      activeApplicationId: open?.applicationId ?? null,
      activeApplicationName: open?.applicationName ?? null,
      currentSessionSeconds: this.sessionEngine.getCurrentElapsedSeconds(),
      lastPersistAt: persist.lastPersistAt,
      lastPersistError: persist.lastPersistError,
    });
  }

  public getMonitoringError(): string | null {
    return this.monitoringError;
  }

  public getBrowserConnectionStatus(): BrowserConnectionStatus {
    const settings = this.db.getUserSettings();
    if (!settings.browserTrackingEnabled || !settings.trackingEnabled) {
      return 'paused';
    }
    if (this.monitoringStatus === 'paused') {
      return 'paused';
    }
    if (this.browserConnected || this.isBrowserPipeConnected()) {
      return 'connected';
    }
    return this.isNativeHostManifestPresent() ? 'disconnected' : 'unavailable';
  }

  public async start(): Promise<ActivityDashboardData> {
    try {
      const recoveredCount = this.db.recoverUnfinishedSessions(
        this.now().toISOString()
      );
      if (recoveredCount > 0) {
        this.monitoringStatus = 'recovering';
      }

      const settings = this.db.getUserSettings();
      if (!settings.trackingEnabled) {
        this.monitoringStatus = 'paused';
        this.monitoringError = null;
        this.syncPetState();
        const data = this.getDashboardData();
        this.emitUpdate(data);
        return data;
      }

      this.startSidecarProcess();
      const data = this.getDashboardData();
      this.emitUpdate(data);
      return data;
    } catch (error) {
      this.databaseError = error instanceof Error ? error.message : String(error);
      this.monitoringStatus = 'error';
      this.monitoringError = this.databaseError;
      this.syncPetState();
      const data = this.getDashboardData();
      this.emitUpdate(data);
      return data;
    }
  }

  private startSidecarProcess(): void {
    if (this.child || this.isShuttingDown) {
      return;
    }

    if (!existsSync(this.sidecarBinaryPath)) {
      this.monitoringStatus = 'unavailable';
      this.monitoringError = `Activity monitor sidecar binary not found at ${this.sidecarBinaryPath}. Build it with "npm run build:rust".`;
      this.syncPetState();
      return;
    }

    const settings = this.db.getUserSettings();
    this.monitoringStatus = 'starting';
    this.monitoringError = null;
    this.stdoutBuffer = '';

    const args = [
      '--polling-ms',
      String(settings.pollingIntervalMs),
      '--idle-seconds',
      String(settings.idleThresholdSeconds),
      '--heartbeat-ms',
      '15000',
    ];

    try {
      const proc = this.spawnSidecar(this.sidecarBinaryPath, args);
      this.child = proc;

      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', (chunk: string) => {
        this.handleStdoutChunk(chunk);
      });

      proc.stderr.setEncoding('utf8');
      proc.stderr.on('data', (chunk: string) => {
        const trimmed = chunk.trim();
        if (trimmed) {
          console.warn(`[activity-monitor stderr] ${trimmed}`);
        }
      });

      proc.on('error', (err) => {
        this.child = null;
        this.monitoringStatus = 'error';
        this.monitoringError = `Failed to start activity monitor: ${err.message}`;
        this.syncPetState();
        this.emitUpdate(this.getDashboardData());
      });

      proc.on('exit', (code, signal) => {
        const exitedChild = this.child === proc;
        if (exitedChild) {
          this.child = null;
        }
        if (this.isShuttingDown) {
          return;
        }
        const settingsNow = this.db.getUserSettings();
        if (!settingsNow.trackingEnabled || this.monitoringStatus === 'paused') {
          return;
        }

        this.db.recoverUnfinishedSessions(this.now().toISOString());
        this.monitoringStatus = 'error';
        this.monitoringError = `Activity monitor exited unexpectedly (code=${String(code)}, signal=${String(signal)}).`;
        this.syncPetState();
        this.emitUpdate(this.getDashboardData());

        if (this.restartAttempts < 3) {
          this.restartAttempts += 1;
          this.restartTimer = setTimeout(() => {
            this.restartTimer = null;
            if (!this.isShuttingDown && this.db.getUserSettings().trackingEnabled) {
              this.monitoringStatus = 'recovering';
              this.startSidecarProcess();
              this.emitUpdate(this.getDashboardData());
            }
          }, 1500 * this.restartAttempts);
        }
      });
    } catch (error) {
      this.child = null;
      this.monitoringStatus = 'error';
      this.monitoringError =
        error instanceof Error ? error.message : String(error);
      this.syncPetState();
    }
  }

  public handleStdoutChunk(chunk: string): void {
    this.stdoutBuffer += chunk;
    const lines = this.stdoutBuffer.split(/\r?\n/);
    this.stdoutBuffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.trim()) {
        continue;
      }
      const parsed = parseSidecarEventLine(line);
      if (!parsed.ok) {
        console.warn(`[ActivityMonitorService] Ignored invalid sidecar line: ${parsed.error}`);
        continue;
      }
      this.ingestEvent(parsed.event);
    }
  }

  public ingestEvent(event: SidecarEvent): void {
    const changed = this.sessionEngine.processEvent(event);

    switch (event.type) {
      case 'monitor_started':
        this.monitoringStatus = this.sessionEngine.isPaused() ? 'paused' : 'active';
        this.monitoringError = null;
        this.restartAttempts = 0;
        this.diagnostics.record('monitor_lifecycle', 'Activity monitor started', undefined, event.timestamp);
        break;
      case 'foreground_changed':
        this.isIdle = false;
        this.isLocked = false;
        if (!this.sessionEngine.isPaused()) {
          this.monitoringStatus = 'active';
        }
        this.diagnostics.record(
          changed ? 'foreground_transition' : 'process_identity',
          `${event.payload.executable} (${event.payload.application_id})`,
          `pid=${event.payload.process_id} sessionSplit=${changed}`,
          event.timestamp
        );
        break;
      case 'idle_started':
        if (!this.isIdle) {
          this.idleStartedAtMs = Date.now();
          this.inactiveSinceAtMs ??= Date.now();
        }
        this.isIdle = true;
        this.diagnostics.record('state_transition', 'Entered idle state', undefined, event.timestamp);
        break;
      case 'idle_ended': {
        const refMs = this.inactiveSinceAtMs ?? this.idleStartedAtMs;
        const elapsedIdleMs = refMs !== null ? Date.now() - refMs : 0;
        this.idleStartedAtMs = null;
        this.inactiveSinceAtMs = null;
        this.isIdle = false;
        const returnSetting = this.db.getUserSettings();
        const returnMin = returnSetting.inactivityReturnMinutes ?? 15;
        this.diagnostics.record(
          'state_transition',
          'Exited idle state',
          `idleSeconds=${Math.round(elapsedIdleMs / 1000)}`,
          event.timestamp
        );
        if (elapsedIdleMs >= returnMin * 60_000) {
          this.petStateManager.triggerWakeUpReaction();
          if (returnSetting.returnGreetingEnabled) {
            this.onCompanionEvent?.('user_returned');
          }
        }
        break;
      }
      case 'workstation_locked':
        this.isLocked = true;
        this.inactiveSinceAtMs ??= Date.now();
        this.diagnostics.record('state_transition', 'Workstation locked', undefined, event.timestamp);
        break;
      case 'workstation_unlocked': {
        const lockElapsedMs =
          this.inactiveSinceAtMs !== null ? Date.now() - this.inactiveSinceAtMs : 0;
        this.isLocked = false;
        this.inactiveSinceAtMs = null;
        const returnSetting = this.db.getUserSettings();
        const returnMin = returnSetting.inactivityReturnMinutes ?? 15;
        this.diagnostics.record('state_transition', 'Workstation unlocked', undefined, event.timestamp);
        if (lockElapsedMs >= returnMin * 60_000) {
          this.petStateManager.triggerWakeUpReaction();
          if (returnSetting.returnGreetingEnabled) {
            this.onCompanionEvent?.('user_returned');
          }
        }
        break;
      }
      case 'system_suspended':
        this.isIdle = false;
        this.inactiveSinceAtMs ??= Date.now();
        this.diagnostics.record('state_transition', 'System suspended', undefined, event.timestamp);
        break;
      case 'system_resumed': {
        const suspendElapsedMs =
          this.inactiveSinceAtMs !== null ? Date.now() - this.inactiveSinceAtMs : 0;
        this.isIdle = false;
        this.isLocked = false;
        this.inactiveSinceAtMs = null;
        const returnSetting = this.db.getUserSettings();
        const returnMin = returnSetting.inactivityReturnMinutes ?? 15;
        this.diagnostics.record('state_transition', 'System resumed', undefined, event.timestamp);
        this.petStateManager.triggerWakeUpReaction();
        if (suspendElapsedMs >= returnMin * 60_000 && returnSetting.returnGreetingEnabled) {
          this.onCompanionEvent?.('user_returned');
        }
        break;
      }
      case 'monitor_error':
        if (!event.payload.recoverable) {
          this.monitoringStatus = 'error';
        }
        this.monitoringError = event.payload.message;
        this.diagnostics.record('monitor_lifecycle', 'Monitor error', event.payload.message, event.timestamp);
        break;
      case 'heartbeat':
        if (this.monitoringStatus === 'starting' || this.monitoringStatus === 'recovering') {
          this.monitoringStatus = 'active';
        }
        this.restartAttempts = 0;
        this.diagnostics.record(
          'heartbeat',
          'Monitor heartbeat',
          `openSeconds=${this.sessionEngine.getCurrentElapsedSeconds()}`,
          event.timestamp
        );
        break;
    }

    this.syncPetState();
    if (
      changed ||
      event.type === 'monitor_started' ||
      event.type === 'monitor_error' ||
      event.type === 'heartbeat'
    ) {
      this.emitUpdate(this.getDashboardData());
    }
  }

  public ingestBrowserEvent(event: BrowserEvent): boolean {
    if (event.type === 'browser_connected') {
      this.browserConnected = true;
    } else if (event.type === 'browser_disconnected') {
      this.browserConnected = false;
    } else {
      this.browserConnected = true;
    }

    const changed = this.browserSessionEngine.processEvent(event);
    if (changed) {
      this.emitUpdate(this.getDashboardData());
    }
    return changed;
  }

  private sendCommandToSidecar(cmd: Parameters<typeof serializeControlCommand>[0]): void {
    if (!this.child || this.child.killed || !this.child.stdin.writable) {
      return;
    }
    try {
      this.child.stdin.write(serializeControlCommand(cmd));
    } catch (error) {
      console.warn('[ActivityMonitorService] Failed writing command to sidecar:', error);
    }
  }

  public pause(): ActivityDashboardData {
    const nowIso = this.now().toISOString();
    this.browserSessionEngine.closeActiveDomainForParentEvent(nowIso, 'tracking_paused');
    this.sessionEngine.pause(nowIso);
    this.sendCommandToSidecar({ protocol_version: 1, command: 'pause' });
    this.monitoringStatus = 'paused';
    this.isIdle = false;
    this.syncPetState();
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public resume(): ActivityDashboardData {
    const settings = this.db.getUserSettings();
    if (!settings.trackingEnabled) {
      this.db.updateUserSettings({ trackingEnabled: true });
    }
    this.sessionEngine.resume();
    this.isIdle = false;
    this.isLocked = false;
    if (this.child) {
      this.sendCommandToSidecar({ protocol_version: 1, command: 'resume' });
      this.monitoringStatus = 'active';
    } else {
      this.startSidecarProcess();
    }
    this.petStateManager.triggerWakeUpReaction();
    this.syncPetState();
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public setTrackingEnabled(enabled: boolean): ActivityDashboardData {
    this.db.updateUserSettings({ trackingEnabled: enabled });
    if (enabled) {
      return this.resume();
    }
    return this.pause();
  }

  public setBrowserTrackingEnabled(enabled: boolean): ActivityDashboardData {
    this.db.updateUserSettings({ browserTrackingEnabled: enabled });
    if (!enabled) {
      this.browserSessionEngine.closeActiveDomainForParentEvent(
        this.now().toISOString(),
        'tracking_paused'
      );
    }
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public clearBrowserHistory(): ActivityDashboardData {
    this.browserSessionEngine.closeActiveDomainForParentEvent(
      this.now().toISOString(),
      'tracking_paused'
    );
    this.db.clearBrowserHistory();
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public setClassification(input: ClassificationUpdateInput): ActivityDashboardData {
    this.db.setClassification(
      input.targetType,
      input.targetIdentifier,
      input.category,
      'user_override'
    );
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public resetClassification(
    targetType: 'domain' | 'application',
    targetIdentifier: string
  ): ActivityDashboardData {
    this.db.resetClassification(targetType, targetIdentifier);
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public upsertDomainRule(rule: DomainRuleInput): ActivityDashboardData {
    this.db.upsertDomainRule(rule);
    if (!rule.isEnabled) {
      const activeDomain = this.browserSessionEngine.getOpenDomain()?.domain;
      if (activeDomain && activeDomain === rule.domainPattern.toLowerCase()) {
        this.browserSessionEngine.closeActiveDomainForParentEvent(
          this.now().toISOString(),
          'domain_excluded'
        );
      }
    }
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public deleteDomainRule(domainPattern: string): ActivityDashboardData {
    this.db.deleteDomainRule(domainPattern);
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public createGoal(input: GoalCreateInput): ActivityDashboardData {
    this.db.createGoal(input);
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public updateGoal(input: GoalUpdateInput): ActivityDashboardData {
    this.db.updateGoal(input);
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public deleteGoal(goalId: string): ActivityDashboardData {
    this.db.deleteGoal(goalId);
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public setGoalMappings(input: GoalMappingsUpdateInput): ActivityDashboardData {
    this.db.setGoalMappings(
      input.goalId,
      input.mappedApplications,
      input.mappedDomains
    );
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public updateMonitorSettings(update: MonitorSettingsUpdate): ActivityDashboardData {
    const next = this.db.updateUserSettings({
      idleThresholdSeconds: update.idleThresholdSeconds,
      pollingIntervalMs: update.pollingIntervalMs,
    });
    this.sendCommandToSidecar({
      protocol_version: 1,
      command: 'update_config',
      idle_threshold_seconds: next.idleThresholdSeconds,
      polling_interval_ms: next.pollingIntervalMs,
    });
    const data = this.getDashboardData();
    this.emitUpdate(data);
    return data;
  }

  public getApplicationCategoryForFilter(appId: string): ActivityCategory {
    const match = this.db
      .getApplicationsSummary()
      .find((a) => a.id.toLowerCase() === appId.toLowerCase());
    return match?.category ?? 'unknown';
  }

  private syncPetState(): PetMood {
    const settings = this.db.getUserSettings();
    return this.petStateManager.syncFromMonitoring({
      monitoringStatus: this.monitoringStatus,
      trackingEnabled: settings.trackingEnabled,
      isUserIdle: this.isIdle,
      isWorkstationLocked: this.isLocked,
    });
  }

  public getDashboardData(filters?: ActivityFilterOptions): ActivityDashboardData {
    const nowDate = this.now();
    const nowIso = nowDate.toISOString();
    const range = resolveDateFilterRange(filters, nowDate);
    const effectiveEndIso = filters?.datePreset === 'yesterday' ? range.endIso : nowIso;

    const settings = this.db.getUserSettings();
    const todaySummary = this.db.getTodaySummary(range.startIso, effectiveEndIso);
    const categoryTotalsSeconds = this.db.getCategoryBreakdown(
      range.startIso,
      effectiveEndIso
    );
    const applications = this.db.getApplicationsSummary(range.startIso, effectiveEndIso);
    const websites = this.db.getWebsitesSummary(range.startIso, effectiveEndIso);
    const recentSessions = this.db.getRecentSessions(60, effectiveEndIso, filters);
    const browserSessionsByParent = this.db.getBrowserSessionsByParent(
      recentSessions.map((s) => s.id),
      effectiveEndIso
    );
    const domainRules = this.db.getDomainRules();
    const classifications = this.db.getClassifications();
    const goals = this.db.getGoals(range.startIso, effectiveEndIso);
    const excludedDomains = this.db.getExcludedDomains();

    const currentApplication =
      this.monitoringStatus === 'active'
        ? this.db.getCurrentOpenForeground()
        : null;
    const activeBrowserDomain =
      this.monitoringStatus === 'active' && settings.browserTrackingEnabled
        ? this.db.getActiveBrowserDomain()
        : null;

    return {
      monitoringStatus: this.monitoringStatus,
      monitoringError: this.monitoringError,
      databaseError: this.databaseError,
      browserTrackingEnabled: settings.browserTrackingEnabled,
      browserConnectionStatus: this.getBrowserConnectionStatus(),
      nativeHostManifestRegistered: this.isNativeHostManifestPresent(),
      currentApplication,
      activeBrowserDomain,
      todaySummary,
      categoryTotalsSeconds,
      applications,
      websites,
      recentSessions,
      browserSessionsByParent,
      domainRules,
      classifications,
      goals,
      excludedDomains,
      settings,
      petMood: this.petStateManager.getMood(),
    };
  }

  private emitUpdate(data: ActivityDashboardData): void {
    this.onDataUpdated?.(data);
  }

  public shutdown(): void {
    if (this.shutdownCompleted) {
      return;
    }
    this.shutdownCompleted = true;
    this.isShuttingDown = true;

    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }

    const nowIso = this.now().toISOString();
    try {
      this.browserSessionEngine.shutdown(nowIso);
    } catch (error) {
      console.error('[ActivityMonitorService] Error closing browser sessions on shutdown:', error);
    }

    try {
      this.sessionEngine.shutdown(nowIso);
    } catch (error) {
      console.error('[ActivityMonitorService] Error closing sessions on shutdown:', error);
    }

    if (this.child) {
      const proc = this.child;
      this.sendCommandToSidecar({ protocol_version: 1, command: 'shutdown' });
      this.child = null;
      try {
        proc.stdin.end();
      } catch {
        // Ignore stream close errors on shutdown.
      }
      setTimeout(() => {
        if (!proc.killed) {
          proc.kill();
        }
      }, 400);
    }

    try {
      this.db.close();
    } catch (error) {
      console.error('[ActivityMonitorService] Error closing database on shutdown:', error);
    }
  }
}

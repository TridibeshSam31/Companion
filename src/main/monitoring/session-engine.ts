import type { SessionEndReason, SessionType } from '@shared/types';
import {
  CompanionSqliteDatabase,
  formatAppDisplayName,
} from '../database/sqlite-database';
import type { SidecarEvent } from './protocol';

interface OpenIntervalState {
  sessionId: string;
  sessionType: SessionType;
  applicationId: string;
  applicationName: string;
  processId: number | null;
  startedAtIso: string;
  startedAtUtcMs: number;
  startedAtMonotonicMs: number;
}

export interface SessionEngineClock {
  monotonicMs: () => number;
  nowIso: () => string;
}

const DEFAULT_CLOCK: SessionEngineClock = {
  monotonicMs: () => Number(process.hrtime.bigint() / 1_000_000n),
  nowIso: () => new Date().toISOString(),
};

let sessionSeq = 1;
function nextId(prefix: string): string {
  sessionSeq += 1;
  return `${prefix}-${Date.now()}-${sessionSeq}`;
}

export class SessionEngine {
  private readonly db: CompanionSqliteDatabase;
  private readonly clock: SessionEngineClock;
  private readonly onIntervalClosed?: (
    endedAtIso: string,
    endReason: SessionEndReason
  ) => void;
  private openInterval: OpenIntervalState | null = null;
  private paused = false;
  private locked = false;
  private suspended = false;
  private lastEventTimestampMs = 0;

  constructor(
    db: CompanionSqliteDatabase,
    clock: SessionEngineClock = DEFAULT_CLOCK,
    onIntervalClosed?: (endedAtIso: string, endReason: SessionEndReason) => void
  ) {
    this.db = db;
    this.clock = clock;
    this.onIntervalClosed = onIntervalClosed;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isLocked(): boolean {
    return this.locked;
  }

  public isSuspended(): boolean {
    return this.suspended;
  }

  public getOpenInterval(): Readonly<OpenIntervalState> | null {
    return this.openInterval;
  }

  private computeDurationSeconds(
    interval: OpenIntervalState,
    endUtcIso: string,
    endMonotonicMs: number
  ): number {
    const endUtcMs = Date.parse(endUtcIso);
    const utcElapsed = Number.isFinite(endUtcMs)
      ? Math.max(0, endUtcMs - interval.startedAtUtcMs)
      : 0;
    const monoElapsed = Math.max(0, endMonotonicMs - interval.startedAtMonotonicMs);
    // Use monotonic elapsed duration for active foreground intervals so wall-clock jitter
    // or NTP backward steps cannot distort active usage; keep wall-clock for sleep/lock spans.
    const effectiveMs =
      interval.sessionType === 'active' && monoElapsed > 0
        ? Math.abs(utcElapsed - monoElapsed) > 5_000
          ? monoElapsed
          : Math.max(monoElapsed, utcElapsed)
        : Math.max(0, utcElapsed);
    return Math.max(0, Math.round(effectiveMs / 1000));
  }

  public getCurrentElapsedSeconds(): number {
    if (!this.openInterval) {
      return 0;
    }
    return this.computeDurationSeconds(
      this.openInterval,
      this.clock.nowIso(),
      this.clock.monotonicMs()
    );
  }

  private closeOpenIntervalInternal(
    endedAtIso: string,
    endReason: SessionEndReason,
    monotonicNowMs: number
  ): void {
    if (!this.openInterval) {
      return;
    }
    const interval = this.openInterval;
    const safeEndIso =
      Date.parse(endedAtIso) >= interval.startedAtUtcMs
        ? endedAtIso
        : interval.startedAtIso;
    const durationSeconds = this.computeDurationSeconds(
      interval,
      safeEndIso,
      monotonicNowMs
    );
    this.db.closeSession(
      interval.sessionId,
      safeEndIso,
      durationSeconds,
      endReason,
      safeEndIso
    );
    this.openInterval = null;
    this.onIntervalClosed?.(safeEndIso, endReason);
  }

  private startIntervalInternal(params: {
    sessionType: SessionType;
    applicationId: string;
    applicationName: string;
    processId: number | null;
    startedAtIso: string;
    monotonicNowMs: number;
  }): void {
    const sessionId = nextId('sess');
    const parsedStart = Date.parse(params.startedAtIso);
    const startedAtUtcMs = Number.isFinite(parsedStart) ? parsedStart : Date.now();

    this.db.insertSession({
      id: sessionId,
      applicationId: params.applicationId,
      applicationName: params.applicationName,
      processId: params.processId,
      startedAt: params.startedAtIso,
      endedAt: null,
      durationSeconds: 0,
      sessionType: params.sessionType,
      endReason: null,
      createdAt: params.startedAtIso,
      updatedAt: params.startedAtIso,
    });

    this.openInterval = {
      sessionId,
      sessionType: params.sessionType,
      applicationId: params.applicationId,
      applicationName: params.applicationName,
      processId: params.processId,
      startedAtIso: params.startedAtIso,
      startedAtUtcMs,
      startedAtMonotonicMs: params.monotonicNowMs,
    };
  }

  public processEvent(event: SidecarEvent): boolean {
    const monoNow = this.clock.monotonicMs();
    const eventTimeMs = Date.parse(event.timestamp);

    let result = false;
    this.db.transaction(() => {
      const inserted = this.db.recordEvent(
        nextId('evt'),
        event.event_id,
        event.type,
        event.timestamp,
        JSON.stringify(event.payload)
      );
      if (!inserted) {
        // Duplicate event_id: safely ignore without mutating sessions.
        result = false;
        return;
      }

      // Guard against delayed out-of-order events corrupting session boundaries.
      if (this.lastEventTimestampMs > 0 && eventTimeMs < this.lastEventTimestampMs) {
        result = false;
        return;
      }
      this.lastEventTimestampMs = eventTimeMs;

      switch (event.type) {
        case 'monitor_started': {
          result = true;
          break;
        }

        case 'foreground_changed': {
          if (this.paused || this.locked || this.suspended) {
            result = false;
            return;
          }

          const { executable, application_id, process_id } = event.payload;
          this.db.upsertApplication(application_id, executable, event.timestamp);

          if (
            this.openInterval &&
            this.openInterval.sessionType === 'active' &&
            this.openInterval.applicationId === application_id
          ) {
            // Child process/window PID shifts inside the same app keep the single session continuous
            // and update duration monotonically without fragmenting Recent Activity.
            this.openInterval.processId = process_id;
            const elapsed = this.computeDurationSeconds(
              this.openInterval,
              event.timestamp,
              monoNow
            );
            this.db.touchOpenSession(
              this.openInterval.sessionId,
              elapsed,
              event.timestamp
            );
            result = false;
            return;
          }

          if (this.openInterval) {
            const endReason: SessionEndReason =
              this.openInterval.sessionType === 'idle'
                ? 'idle_threshold'
                : 'application_changed';
            this.closeOpenIntervalInternal(event.timestamp, endReason, monoNow);
          }

          this.startIntervalInternal({
            sessionType: 'active',
            applicationId: application_id,
            applicationName: formatAppDisplayName(executable),
            processId: process_id,
            startedAtIso: event.timestamp,
            monotonicNowMs: monoNow,
          });
          result = true;
          break;
        }

        case 'idle_started': {
          if (this.paused || this.locked || this.suspended) {
            result = false;
            return;
          }
          if (this.openInterval?.sessionType === 'idle') {
            result = false;
            return;
          }
          if (this.openInterval) {
            const reportedIdleMs = Math.max(
              0,
              Math.round(
                event.payload.idle_milliseconds ?? event.payload.idle_seconds * 1000
              )
            );
            const eventUtcMs = Date.parse(event.timestamp);
            const idleStartUtcMs = Number.isFinite(eventUtcMs)
              ? Math.max(this.openInterval.startedAtUtcMs, eventUtcMs - reportedIdleMs)
              : this.openInterval.startedAtUtcMs;
            const idleStartIso = new Date(idleStartUtcMs).toISOString();
            // The sidecar supplies a monotonic idle duration too. Align the local monotonic
            // endpoint with the backdated UTC endpoint; otherwise computeDurationSeconds
            // would select the later poll time and incorrectly credit idle time as active.
            const idleStartMonotonicMs = Math.max(
              this.openInterval.startedAtMonotonicMs,
              monoNow - reportedIdleMs
            );
            this.closeOpenIntervalInternal(
              idleStartIso,
              'idle_threshold',
              idleStartMonotonicMs
            );
          }
          this.startIntervalInternal({
            sessionType: 'idle',
            applicationId: '__idle__',
            applicationName: 'Idle',
            processId: null,
            startedAtIso: event.timestamp,
            monotonicNowMs: monoNow,
          });
          result = true;
          break;
        }

        case 'idle_ended': {
          if (this.openInterval?.sessionType === 'idle') {
            this.closeOpenIntervalInternal(
              event.timestamp,
              'idle_threshold',
              monoNow
            );
          }
          result = true;
          break;
        }

        case 'workstation_locked': {
          this.locked = true;
          if (this.openInterval) {
            this.closeOpenIntervalInternal(
              event.timestamp,
              'workstation_locked',
              monoNow
            );
          }
          this.startIntervalInternal({
            sessionType: 'locked',
            applicationId: '__locked__',
            applicationName: 'Workstation Locked',
            processId: null,
            startedAtIso: event.timestamp,
            monotonicNowMs: monoNow,
          });
          result = true;
          break;
        }

        case 'workstation_unlocked': {
          this.locked = false;
          if (this.openInterval?.sessionType === 'locked') {
            this.closeOpenIntervalInternal(
              event.timestamp,
              'workstation_locked',
              monoNow
            );
          }
          result = true;
          break;
        }

        case 'system_suspended': {
          this.suspended = true;
          if (this.openInterval) {
            this.closeOpenIntervalInternal(
              event.timestamp,
              'system_suspend',
              monoNow
            );
          }
          result = true;
          break;
        }

        case 'system_resumed': {
          this.suspended = false;
          if (this.openInterval) {
            this.closeOpenIntervalInternal(
              event.timestamp,
              'system_suspend',
              monoNow
            );
          }
          result = true;
          break;
        }

        case 'heartbeat': {
          if (this.openInterval) {
            const elapsed = this.computeDurationSeconds(
              this.openInterval,
              event.timestamp,
              monoNow
            );
            this.db.touchOpenSession(
              this.openInterval.sessionId,
              elapsed,
              event.timestamp
            );
          }
          result = true;
          break;
        }

        case 'monitor_error': {
          result = true;
          break;
        }
      }
    });

    return result;
  }

  public pause(atIso: string = this.clock.nowIso()): void {
    this.paused = true;
    const monoNow = this.clock.monotonicMs();
    this.db.transaction(() => {
      this.closeOpenIntervalInternal(atIso, 'tracking_paused', monoNow);
    });
  }

  public resume(): void {
    this.paused = false;
    this.locked = false;
    this.suspended = false;
  }

  public shutdown(atIso: string = this.clock.nowIso()): void {
    const monoNow = this.clock.monotonicMs();
    this.db.transaction(() => {
      this.closeOpenIntervalInternal(atIso, 'application_shutdown', monoNow);
    });
  }
}

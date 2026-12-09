import type {
  MonitoringStatus,
  TrackingDiagnosticEvent,
  TrackingDiagnosticsSnapshot,
} from '@shared/types';

let diagSeq = 1;

export class TrackingDiagnosticsRecorder {
  private readonly isDev: boolean;
  private readonly maxEvents: number;
  private readonly events: TrackingDiagnosticEvent[] = [];
  private lastHeartbeatAt: string | null = null;
  private lastPersistAt: string | null = null;
  private lastPersistError: string | null = null;

  constructor(isDev: boolean = process.env.NODE_ENV !== 'production', maxEvents = 80) {
    this.isDev = isDev;
    this.maxEvents = maxEvents;
  }

  public record(
    kind: TrackingDiagnosticEvent['kind'],
    summary: string,
    detail?: string,
    timestamp: string = new Date().toISOString()
  ): void {
    if (kind === 'heartbeat') {
      this.lastHeartbeatAt = timestamp;
    } else if (kind === 'sqlite_persist') {
      if (detail?.startsWith('error:')) {
        this.lastPersistError = detail;
      } else {
        this.lastPersistAt = timestamp;
        this.lastPersistError = null;
      }
    }

    if (!this.isDev) {
      return;
    }

    diagSeq += 1;
    this.events.unshift({
      id: `diag-${Date.now()}-${diagSeq}`,
      timestamp,
      kind,
      summary,
      detail,
    });
    if (this.events.length > this.maxEvents) {
      this.events.length = this.maxEvents;
    }
  }

  public getSnapshot(params: {
    monitoringStatus: MonitoringStatus;
    activeSessionId: string | null;
    activeApplicationId: string | null;
    activeApplicationName: string | null;
    currentSessionSeconds: number;
    lastPersistAt?: string | null;
    lastPersistError?: string | null;
  }): TrackingDiagnosticsSnapshot {
    return {
      isDev: this.isDev,
      monitoringStatus: params.monitoringStatus,
      activeSessionId: params.activeSessionId,
      activeApplicationId: params.activeApplicationId,
      activeApplicationName: params.activeApplicationName,
      currentSessionSeconds: Math.max(0, Math.round(params.currentSessionSeconds)),
      lastHeartbeatAt: this.lastHeartbeatAt,
      lastPersistAt: params.lastPersistAt ?? this.lastPersistAt,
      lastPersistError: params.lastPersistError ?? this.lastPersistError,
      recentEvents: this.isDev ? [...this.events] : [],
    };
  }
}

export const SIDECAR_PROTOCOL_VERSION = 1 as const;

export const MONITOR_EVENT_TYPES = [
  'monitor_started',
  'foreground_changed',
  'idle_started',
  'idle_ended',
  'workstation_locked',
  'workstation_unlocked',
  'system_suspended',
  'system_resumed',
  'heartbeat',
  'monitor_error',
] as const;

export type MonitorEventType = (typeof MONITOR_EVENT_TYPES)[number];

export const CONTROL_COMMAND_TYPES = [
  'start',
  'pause',
  'resume',
  'shutdown',
  'update_config',
] as const;

export type ControlCommandType = (typeof CONTROL_COMMAND_TYPES)[number];

export interface ForegroundChangedPayload {
  process_id: number;
  executable: string;
  application_id: string;
}

export interface IdleStartedPayload {
  idle_seconds: number;
  threshold_seconds: number;
  /** Precise sidecar measurement. `idle_seconds` is retained for protocol v1 compatibility. */
  idle_milliseconds?: number;
}

export interface IdleEndedPayload {
  idle_duration_seconds: number;
}

export interface HeartbeatPayload {
  monitoring_state: string;
  uptime_ms: number;
}

export interface MonitorErrorPayload {
  code: string;
  message: string;
  recoverable: boolean;
}

export type SidecarEvent =
  | {
      protocol_version: 1;
      event_id: string;
      type: 'monitor_started';
      timestamp: string;
      payload: Record<string, unknown>;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'foreground_changed';
      timestamp: string;
      payload: ForegroundChangedPayload;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'idle_started';
      timestamp: string;
      payload: IdleStartedPayload;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'idle_ended';
      timestamp: string;
      payload: IdleEndedPayload;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'workstation_locked' | 'workstation_unlocked' | 'system_suspended' | 'system_resumed';
      timestamp: string;
      payload: Record<string, unknown>;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'heartbeat';
      timestamp: string;
      payload: HeartbeatPayload;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'monitor_error';
      timestamp: string;
      payload: MonitorErrorPayload;
    };

export type ControlCommand =
  | { protocol_version: 1; command: 'start' | 'pause' | 'resume' | 'shutdown' }
  | {
      protocol_version: 1;
      command: 'update_config';
      polling_interval_ms?: number;
      heartbeat_interval_ms?: number;
      idle_threshold_seconds?: number;
    };

export type ParseSidecarResult =
  | { ok: true; event: SidecarEvent }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 10) {
    return false;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed);
}

export function parseSidecarEventLine(rawLine: string): ParseSidecarResult {
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty protocol line' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      ok: false,
      error: `Malformed JSON line: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Protocol message must be a JSON object' };
  }

  if (parsed.protocol_version !== SIDECAR_PROTOCOL_VERSION) {
    return {
      ok: false,
      error: `Unsupported protocol_version: ${String(parsed.protocol_version)}`,
    };
  }

  if (typeof parsed.event_id !== 'string' || parsed.event_id.trim().length === 0) {
    return { ok: false, error: 'Missing or invalid event_id' };
  }

  if (
    typeof parsed.type !== 'string' ||
    !MONITOR_EVENT_TYPES.includes(parsed.type as MonitorEventType)
  ) {
    return { ok: false, error: `Unsupported event type: ${String(parsed.type)}` };
  }

  if (!isValidIsoTimestamp(parsed.timestamp)) {
    return { ok: false, error: `Invalid ISO-8601 timestamp: ${String(parsed.timestamp)}` };
  }

  if (!isRecord(parsed.payload)) {
    return { ok: false, error: 'Payload must be an object' };
  }

  const eventType = parsed.type as MonitorEventType;
  const payload = parsed.payload;

  if (eventType === 'foreground_changed') {
    if (
      typeof payload.process_id !== 'number' ||
      !Number.isInteger(payload.process_id) ||
      payload.process_id < 0 ||
      typeof payload.executable !== 'string' ||
      payload.executable.trim().length === 0 ||
      typeof payload.application_id !== 'string' ||
      payload.application_id.trim().length === 0
    ) {
      return { ok: false, error: 'Invalid foreground_changed payload' };
    }
  } else if (eventType === 'idle_started') {
    if (
      typeof payload.idle_seconds !== 'number' ||
      !Number.isFinite(payload.idle_seconds) ||
      typeof payload.threshold_seconds !== 'number' ||
      !Number.isFinite(payload.threshold_seconds)
    ) {
      return { ok: false, error: 'Invalid idle_started payload' };
    }
    if (
      payload.idle_milliseconds !== undefined &&
      (typeof payload.idle_milliseconds !== 'number' ||
        !Number.isFinite(payload.idle_milliseconds) ||
        payload.idle_milliseconds < 0)
    ) {
      return { ok: false, error: 'Invalid idle_started idle_milliseconds payload' };
    }
  } else if (eventType === 'idle_ended') {
    if (
      typeof payload.idle_duration_seconds !== 'number' ||
      !Number.isFinite(payload.idle_duration_seconds)
    ) {
      return { ok: false, error: 'Invalid idle_ended payload' };
    }
  } else if (eventType === 'heartbeat') {
    if (
      typeof payload.monitoring_state !== 'string' ||
      typeof payload.uptime_ms !== 'number' ||
      !Number.isFinite(payload.uptime_ms)
    ) {
      return { ok: false, error: 'Invalid heartbeat payload' };
    }
  } else if (eventType === 'monitor_error') {
    if (
      typeof payload.code !== 'string' ||
      typeof payload.message !== 'string' ||
      typeof payload.recoverable !== 'boolean'
    ) {
      return { ok: false, error: 'Invalid monitor_error payload' };
    }
  }

  return {
    ok: true,
    event: parsed as unknown as SidecarEvent,
  };
}

export function serializeControlCommand(command: ControlCommand): string {
  return `${JSON.stringify(command)}\n`;
}

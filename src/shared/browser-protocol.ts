import { isValidNormalizedDomain } from './domain';

export const BROWSER_PROTOCOL_VERSION = 1 as const;
export const MAX_BROWSER_MESSAGE_BYTES = 32_768;

export const BROWSER_EVENT_TYPES = [
  'browser_connected',
  'browser_disconnected',
  'browser_domain_changed',
  'browser_focus_lost',
  'browser_focus_gained',
  'browser_idle_started',
  'browser_idle_ended',
  'browser_tracking_paused',
  'browser_tracking_resumed',
  'browser_error',
] as const;

export type BrowserEventType = (typeof BROWSER_EVENT_TYPES)[number];

export interface BrowserDomainChangedPayload {
  browser: string;
  domain: string;
  window_focused: boolean;
  tab_active: boolean;
}

export interface BrowserConnectedPayload {
  browser: string;
  extension_version?: string;
}

export interface BrowserErrorPayload {
  browser: string;
  code: string;
  message: string;
}

export type BrowserEvent =
  | {
      protocol_version: 1;
      event_id: string;
      type: 'browser_connected';
      timestamp: string;
      payload: BrowserConnectedPayload;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'browser_domain_changed';
      timestamp: string;
      payload: BrowserDomainChangedPayload;
    }
  | {
      protocol_version: 1;
      event_id: string;
      type:
        | 'browser_disconnected'
        | 'browser_focus_lost'
        | 'browser_focus_gained'
        | 'browser_idle_started'
        | 'browser_idle_ended'
        | 'browser_tracking_paused'
        | 'browser_tracking_resumed';
      timestamp: string;
      payload: { browser: string };
    }
  | {
      protocol_version: 1;
      event_id: string;
      type: 'browser_error';
      timestamp: string;
      payload: BrowserErrorPayload;
    };

export type ParseBrowserEventResult =
  | { ok: true; event: BrowserEvent }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 10) {
    return false;
  }
  return Number.isFinite(Date.parse(value));
}

export function parseBrowserEvent(rawInput: unknown): ParseBrowserEventResult {
  let candidate: unknown = rawInput;
  if (typeof rawInput === 'string') {
    if (new TextEncoder().encode(rawInput).byteLength > MAX_BROWSER_MESSAGE_BYTES) {
      return { ok: false, error: 'Browser protocol message exceeds size limit' };
    }
    try {
      candidate = JSON.parse(rawInput);
    } catch (err) {
      return {
        ok: false,
        error: `Malformed JSON: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (!isRecord(candidate)) {
    return { ok: false, error: 'Browser event must be a JSON object' };
  }

  if (candidate.protocol_version !== BROWSER_PROTOCOL_VERSION) {
    return {
      ok: false,
      error: `Unsupported protocol_version: ${String(candidate.protocol_version)}`,
    };
  }

  if (typeof candidate.event_id !== 'string' || !candidate.event_id.trim()) {
    return { ok: false, error: 'Missing or invalid event_id' };
  }

  if (
    typeof candidate.type !== 'string' ||
    !BROWSER_EVENT_TYPES.includes(candidate.type as BrowserEventType)
  ) {
    return { ok: false, error: `Unsupported browser event type: ${String(candidate.type)}` };
  }

  if (!isValidIsoTimestamp(candidate.timestamp)) {
    return { ok: false, error: `Invalid ISO timestamp: ${String(candidate.timestamp)}` };
  }

  if (!isRecord(candidate.payload)) {
    return { ok: false, error: 'Payload must be an object' };
  }

  const eventType = candidate.type as BrowserEventType;
  const payload = candidate.payload;

  if (typeof payload.browser !== 'string' || !payload.browser.trim()) {
    return { ok: false, error: 'Payload requires non-empty browser name' };
  }

  if (eventType === 'browser_domain_changed') {
    if (
      typeof payload.domain !== 'string' ||
      (payload.domain !== 'unknown' && !isValidNormalizedDomain(payload.domain)) ||
      typeof payload.window_focused !== 'boolean' ||
      typeof payload.tab_active !== 'boolean'
    ) {
      return {
        ok: false,
        error: 'Invalid browser_domain_changed payload (must contain normalized domain only)',
      };
    }
  } else if (eventType === 'browser_error') {
    if (typeof payload.code !== 'string' || typeof payload.message !== 'string') {
      return { ok: false, error: 'Invalid browser_error payload' };
    }
  }

  return {
    ok: true,
    event: candidate as unknown as BrowserEvent,
  };
}

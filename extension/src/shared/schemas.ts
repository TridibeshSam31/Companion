import { BROWSER_PROTOCOL_VERSION, type BrowserEvent } from '../../../src/shared/browser-protocol';

let extSeq = 1;

export function nextExtensionEventId(): string {
  extSeq += 1;
  return `ext-${Date.now()}-${extSeq}`;
}

export function createBrowserEvent(
  type: BrowserEvent['type'],
  payload: Record<string, unknown>
): BrowserEvent {
  return {
    protocol_version: BROWSER_PROTOCOL_VERSION,
    event_id: nextExtensionEventId(),
    type,
    timestamp: new Date().toISOString(),
    payload: {
      browser: 'chrome',
      ...payload,
    },
  } as BrowserEvent;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

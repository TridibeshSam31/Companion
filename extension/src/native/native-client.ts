import type { BrowserEvent } from '../../../src/shared/browser-protocol';
import type { NativeHostInboundMessage } from '../shared/types';
import { isRecord } from '../shared/schemas';

export const NATIVE_HOST_NAME = 'com.companion.native_host';

export interface NativeClientCallbacks {
  onConnected: () => void;
  onDisconnected: (reason?: string) => void;
  onStatusMessage: (msg: NativeHostInboundMessage) => void;
}

export class NativeMessagingClient {
  private port: chrome.runtime.Port | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private readonly callbacks: NativeClientCallbacks;

  constructor(callbacks: NativeClientCallbacks) {
    this.callbacks = callbacks;
  }

  public isConnected(): boolean {
    return this.port !== null;
  }

  public connect(): void {
    if (this.port) {
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      const port = chrome.runtime.connectNative(NATIVE_HOST_NAME);
      this.port = port;
      this.reconnectAttempt = 0;

      port.onMessage.addListener((message: unknown) => {
        if (!isRecord(message)) {
          return;
        }
        if (message.type === 'host_status' || message.type === 'companion_status') {
          this.callbacks.onStatusMessage(message as unknown as NativeHostInboundMessage);
        }
      });

      port.onDisconnect.addListener(() => {
        const lastErrorMsg = chrome.runtime.lastError?.message;
        this.port = null;
        this.callbacks.onDisconnected(lastErrorMsg ?? 'Native messaging host disconnected');
        this.scheduleReconnect();
      });

      this.callbacks.onConnected();
    } catch (error) {
      this.port = null;
      this.callbacks.onDisconnected(
        error instanceof Error ? error.message : 'host_unavailable'
      );
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      return;
    }
    const delayMs = Math.min(30_000, 2_000 * Math.pow(2, Math.min(4, this.reconnectAttempt)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delayMs);
  }

  public sendEvent(event: BrowserEvent): boolean {
    if (!this.port) {
      return false;
    }
    try {
      this.port.postMessage(event);
      return true;
    } catch {
      this.port = null;
      this.callbacks.onDisconnected('Failed posting event to native host');
      this.scheduleReconnect();
      return false;
    }
  }

  public sendControlAction(action: 'open_dashboard' | 'pause' | 'resume'): boolean {
    if (!this.port) {
      return false;
    }
    try {
      this.port.postMessage({
        protocol_version: 1,
        command: action,
      });
      return true;
    } catch {
      return false;
    }
  }

  public disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.port) {
      try {
        this.port.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      this.port = null;
    }
  }
}

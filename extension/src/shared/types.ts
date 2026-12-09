export type CompanionConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'unavailable';

export interface ExtensionTrackingState {
  companionStatus: CompanionConnectionStatus;
  companionTrackingEnabled: boolean;
  browserTrackingEnabled: boolean;
  pausedByUser: boolean;
  windowFocused: boolean;
  browserIdle: boolean;
  activeTabId: number | null;
  activeWindowId: number | null;
  activeDomain: string | null;
  domainStartedAtMs: number | null;
  todayBrowserSeconds: number;
  todayDateKey: string;
  excludedDomains: string[];
  lastError: string | null;
}

export type PopupToBackgroundMessage =
  | { type: 'get_state' }
  | { type: 'toggle_pause'; paused: boolean }
  | { type: 'open_dashboard' }
  | { type: 'reconnect_native' };

export type NativeHostInboundMessage =
  | {
      type: 'companion_status';
      connected: boolean;
      tracking_enabled: boolean;
      browser_tracking_enabled: boolean;
      paused: boolean;
      today_browser_seconds: number;
      excluded_domains: string[];
    }
  | {
      type: 'host_status';
      connected: boolean;
      reason?: string;
    };

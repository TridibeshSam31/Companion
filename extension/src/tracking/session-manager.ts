import type { BrowserEvent } from '../../../src/shared/browser-protocol';
import { createBrowserEvent } from '../shared/schemas';
import type { ExtensionTrackingState } from '../shared/types';
import { resolveTrackableTabDomain } from './domain-resolver';

function todayKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function createInitialExtensionState(
  now: Date = new Date()
): ExtensionTrackingState {
  return {
    companionStatus: 'disconnected',
    companionTrackingEnabled: true,
    browserTrackingEnabled: true,
    pausedByUser: false,
    windowFocused: true,
    browserIdle: false,
    activeTabId: null,
    activeWindowId: null,
    activeDomain: null,
    domainStartedAtMs: null,
    todayBrowserSeconds: 0,
    todayDateKey: todayKey(now),
    excludedDomains: [],
    lastError: null,
  };
}

export class ExtensionSessionManager {
  private state: ExtensionTrackingState;
  private readonly emit: (event: BrowserEvent) => void;
  private readonly persistState?: (state: ExtensionTrackingState) => void;
  private readonly now: () => number;

  constructor(options: {
    initialState?: ExtensionTrackingState;
    emit: (event: BrowserEvent) => void;
    persistState?: (state: ExtensionTrackingState) => void;
    now?: () => number;
  }) {
    this.state = options.initialState ?? createInitialExtensionState();
    this.emit = options.emit;
    this.persistState = options.persistState;
    this.now = options.now ?? (() => Date.now());
  }

  public getState(): ExtensionTrackingState {
    const key = todayKey(new Date(this.now()));
    if (this.state.todayDateKey !== key) {
      this.state = {
        ...this.state,
        todayDateKey: key,
        todayBrowserSeconds: 0,
      };
    }

    let liveBonus = 0;
    if (this.canTrackActiveDomain() && this.state.activeDomain && this.state.domainStartedAtMs) {
      liveBonus = Math.max(0, Math.round((this.now() - this.state.domainStartedAtMs) / 1000));
    }

    return {
      ...this.state,
      todayBrowserSeconds: this.state.todayBrowserSeconds + liveBonus,
    };
  }

  public canTrackActiveDomain(): boolean {
    return (
      this.state.companionStatus === 'connected' &&
      this.state.companionTrackingEnabled &&
      this.state.browserTrackingEnabled &&
      !this.state.pausedByUser &&
      this.state.windowFocused &&
      !this.state.browserIdle
    );
  }

  private commitCurrentElapsed(): void {
    if (this.state.activeDomain && this.state.domainStartedAtMs !== null) {
      const elapsed = Math.max(
        0,
        Math.round((this.now() - this.state.domainStartedAtMs) / 1000)
      );
      this.state.todayBrowserSeconds += elapsed;
    }
    this.state.activeDomain = null;
    this.state.domainStartedAtMs = null;
  }

  private save(): void {
    this.persistState?.({ ...this.state });
  }

  public setCompanionConnection(
    connected: boolean,
    reason?: string
  ): void {
    const nextStatus = connected
      ? 'connected'
      : reason === 'host_unavailable'
        ? 'unavailable'
        : 'disconnected';

    if (this.state.companionStatus === nextStatus) {
      return;
    }

    if (!connected) {
      this.commitCurrentElapsed();
      this.state.companionStatus = nextStatus;
      this.state.lastError = reason ?? 'COMPANION desktop app is not running';
    } else {
      this.state.companionStatus = 'connected';
      this.state.lastError = null;
      this.emit(createBrowserEvent('browser_connected', { extension_version: '0.2.0' }));
    }
    this.save();
  }

  public applyCompanionStatus(status: {
    trackingEnabled: boolean;
    browserTrackingEnabled: boolean;
    paused: boolean;
    todayBrowserSeconds?: number;
    excludedDomains?: string[];
  }): void {
    const wasTrackable = this.canTrackActiveDomain();
    this.state.companionTrackingEnabled = status.trackingEnabled;
    this.state.browserTrackingEnabled = status.browserTrackingEnabled;
    this.state.pausedByUser = status.paused;
    if (typeof status.todayBrowserSeconds === 'number') {
      this.state.todayBrowserSeconds = Math.max(0, status.todayBrowserSeconds);
    }
    if (Array.isArray(status.excludedDomains)) {
      this.state.excludedDomains = [...status.excludedDomains];
    }

    if (wasTrackable && !this.canTrackActiveDomain()) {
      this.commitCurrentElapsed();
    }
    this.save();
  }

  public handleActiveTab(tab: {
    tabId: number;
    windowId: number;
    url?: string;
    incognito: boolean;
    active: boolean;
  }): void {
    // Never count background tabs or inactive tabs.
    if (!tab.active) {
      return;
    }
    if (
      this.state.activeWindowId !== null &&
      tab.windowId !== this.state.activeWindowId &&
      !this.state.windowFocused
    ) {
      return;
    }

    this.state.activeTabId = tab.tabId;
    this.state.activeWindowId = tab.windowId;

    const resolved = resolveTrackableTabDomain({
      url: tab.url,
      incognito: tab.incognito,
      excludedDomains: this.state.excludedDomains,
    });

    if (!resolved.trackable || !resolved.domain) {
      if (this.state.activeDomain) {
        this.commitCurrentElapsed();
        this.emit(createBrowserEvent('browser_focus_lost', {}));
      }
      this.save();
      return;
    }

    if (!this.canTrackActiveDomain()) {
      this.save();
      return;
    }

    if (this.state.activeDomain === resolved.domain) {
      return;
    }

    this.commitCurrentElapsed();
    this.state.activeDomain = resolved.domain;
    this.state.domainStartedAtMs = this.now();

    this.emit(
      createBrowserEvent('browser_domain_changed', {
        domain: resolved.domain,
        window_focused: true,
        tab_active: true,
      })
    );
    this.save();
  }

  public handleFocusLost(): void {
    if (!this.state.windowFocused) {
      return;
    }
    this.state.windowFocused = false;
    this.commitCurrentElapsed();
    if (this.state.companionStatus === 'connected') {
      this.emit(createBrowserEvent('browser_focus_lost', {}));
    }
    this.save();
  }

  public handleWindowFocused(
    windowId: number,
    isIncognito: boolean,
    activeTab?: { tabId: number; url?: string; incognito: boolean; active: boolean }
  ): void {
    if (isIncognito) {
      this.handleFocusLost();
      return;
    }
    this.state.windowFocused = true;
    this.state.activeWindowId = windowId;
    if (this.state.companionStatus === 'connected') {
      this.emit(createBrowserEvent('browser_focus_gained', {}));
    }
    if (activeTab) {
      this.handleActiveTab({ ...activeTab, windowId });
    } else {
      this.save();
    }
  }

  public handleBrowserIdleChanged(isIdle: boolean, currentActiveTab?: {
    tabId: number;
    windowId: number;
    url?: string;
    incognito: boolean;
    active: boolean;
  }): void {
    if (this.state.browserIdle === isIdle) {
      return;
    }
    this.state.browserIdle = isIdle;

    if (isIdle) {
      this.commitCurrentElapsed();
      if (this.state.companionStatus === 'connected') {
        this.emit(createBrowserEvent('browser_idle_started', {}));
      }
      this.save();
      return;
    }

    if (this.state.companionStatus === 'connected') {
      this.emit(createBrowserEvent('browser_idle_ended', {}));
    }
    if (currentActiveTab) {
      this.handleActiveTab(currentActiveTab);
    } else {
      this.save();
    }
  }

  public setUserPaused(paused: boolean, currentActiveTab?: {
    tabId: number;
    windowId: number;
    url?: string;
    incognito: boolean;
    active: boolean;
  }): void {
    if (this.state.pausedByUser === paused) {
      return;
    }
    this.state.pausedByUser = paused;
    if (paused) {
      this.commitCurrentElapsed();
      if (this.state.companionStatus === 'connected') {
        this.emit(createBrowserEvent('browser_tracking_paused', {}));
      }
      this.save();
      return;
    }

    if (this.state.companionStatus === 'connected') {
      this.emit(createBrowserEvent('browser_tracking_resumed', {}));
    }
    if (currentActiveTab) {
      this.handleActiveTab(currentActiveTab);
    } else {
      this.save();
    }
  }
}

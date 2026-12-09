import { NativeMessagingClient } from '../native/native-client';
import type { ExtensionTrackingState, PopupToBackgroundMessage } from '../shared/types';
import { installWindowFocusTracker } from '../tracking/focus-tracker';
import {
  ExtensionSessionManager,
  createInitialExtensionState,
} from '../tracking/session-manager';
import { installTabTracker } from '../tracking/tab-tracker';

const STORAGE_KEY = 'companion_extension_state_v1';

let sessionManager: ExtensionSessionManager | null = null;
let nativeClient: NativeMessagingClient | null = null;

function persistToLocalStorage(state: ExtensionTrackingState): void {
  try {
    void chrome.storage.local.set({ [STORAGE_KEY]: state });
  } catch {
    // Ignore storage write failures in restricted contexts.
  }
}

function queryCurrentFocusedActiveTab(
  callback: (tab: {
    tabId: number;
    windowId: number;
    url?: string;
    incognito: boolean;
    active: boolean;
  } | null) => void
): void {
  chrome.windows.getLastFocused({ populate: false }, (win) => {
    if (chrome.runtime.lastError || !win || !win.focused || win.incognito || win.id === undefined) {
      callback(null);
      return;
    }
    chrome.tabs.query({ active: true, windowId: win.id }, (tabs) => {
      if (chrome.runtime.lastError || !tabs || tabs.length === 0) {
        callback(null);
        return;
      }
      const tab = tabs[0]!;
      if (tab.id === undefined) {
        callback(null);
        return;
      }
      callback({
        tabId: tab.id,
        windowId: win.id!,
        url: tab.url ?? tab.pendingUrl,
        incognito: Boolean(tab.incognito),
        active: Boolean(tab.active),
      });
    });
  });
}

async function ensureInitialized(): Promise<ExtensionSessionManager> {
  if (sessionManager && nativeClient) {
    return sessionManager;
  }

  let savedState = createInitialExtensionState();
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    if (stored && stored[STORAGE_KEY]) {
      savedState = {
        ...savedState,
        ...(stored[STORAGE_KEY] as Partial<ExtensionTrackingState>),
        // Always reconstruct active domain cleanly after service worker restart.
        activeDomain: null,
        domainStartedAtMs: null,
      };
    }
  } catch {
    // Fallback to initial state.
  }

  nativeClient = new NativeMessagingClient({
    onConnected: () => {
      sessionManager?.setCompanionConnection(true);
      queryCurrentFocusedActiveTab((tab) => {
        if (tab) {
          sessionManager?.handleActiveTab(tab);
        }
      });
    },
    onDisconnected: (reason) => {
      sessionManager?.setCompanionConnection(false, reason);
    },
    onStatusMessage: (msg) => {
      if (msg.type === 'host_status') {
        sessionManager?.setCompanionConnection(msg.connected, msg.reason);
        return;
      }
      if (msg.type === 'companion_status') {
        sessionManager?.setCompanionConnection(msg.connected);
        sessionManager?.applyCompanionStatus({
          trackingEnabled: msg.tracking_enabled,
          browserTrackingEnabled: msg.browser_tracking_enabled,
          paused: msg.paused,
          todayBrowserSeconds: msg.today_browser_seconds,
          excludedDomains: msg.excluded_domains,
        });
        if (sessionManager?.canTrackActiveDomain()) {
          queryCurrentFocusedActiveTab((tab) => {
            if (tab) {
              sessionManager?.handleActiveTab(tab);
            }
          });
        }
      }
    },
  });

  sessionManager = new ExtensionSessionManager({
    initialState: savedState,
    emit: (event) => {
      nativeClient?.sendEvent(event);
    },
    persistState: persistToLocalStorage,
  });

  nativeClient.connect();
  return sessionManager;
}

installTabTracker({
  onActiveTabObserved: (tab) => {
    void ensureInitialized().then((mgr) => {
      mgr.handleActiveTab(tab);
    });
  },
});

installWindowFocusTracker({
  onWindowFocused: (windowId, isIncognito) => {
    void ensureInitialized().then((mgr) => {
      if (isIncognito) {
        mgr.handleFocusLost();
        return;
      }
      chrome.tabs.query({ active: true, windowId }, (tabs) => {
        const t = tabs?.[0];
        mgr.handleWindowFocused(
          windowId,
          isIncognito,
          t && t.id !== undefined
            ? {
                tabId: t.id,
                url: t.url ?? t.pendingUrl,
                incognito: Boolean(t.incognito),
                active: Boolean(t.active),
              }
            : undefined
        );
      });
    });
  },
  onFocusLost: () => {
    void ensureInitialized().then((mgr) => {
      mgr.handleFocusLost();
    });
  },
});

chrome.idle.setDetectionInterval(60);
chrome.idle.onStateChanged.addListener((newState) => {
  void ensureInitialized().then((mgr) => {
    const isIdle = newState === 'idle' || newState === 'locked';
    if (isIdle) {
      mgr.handleBrowserIdleChanged(true);
    } else {
      queryCurrentFocusedActiveTab((tab) => {
        mgr.handleBrowserIdleChanged(false, tab ?? undefined);
      });
    }
  });
});

chrome.runtime.onInstalled.addListener(() => {
  void ensureInitialized();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureInitialized();
});

chrome.runtime.onMessage.addListener(
  (message: PopupToBackgroundMessage, _sender, sendResponse) => {
    void ensureInitialized().then((mgr) => {
      if (!message || typeof message !== 'object') {
        sendResponse({ ok: false });
        return;
      }
      switch (message.type) {
        case 'get_state':
          sendResponse({ ok: true, state: mgr.getState() });
          break;
        case 'toggle_pause':
          if (message.paused) {
            mgr.setUserPaused(true);
            nativeClient?.sendControlAction('pause');
            sendResponse({ ok: true, state: mgr.getState() });
          } else {
            nativeClient?.sendControlAction('resume');
            queryCurrentFocusedActiveTab((tab) => {
              mgr.setUserPaused(false, tab ?? undefined);
              sendResponse({ ok: true, state: mgr.getState() });
            });
          }
          break;
        case 'open_dashboard':
          nativeClient?.sendControlAction('open_dashboard');
          sendResponse({ ok: true });
          break;
        case 'reconnect_native':
          nativeClient?.connect();
          sendResponse({ ok: true, state: mgr.getState() });
          break;
      }
    });
    return true;
  }
);

void ensureInitialized();

export interface ActiveTabInfo {
  tabId: number;
  windowId: number;
  url?: string;
  incognito: boolean;
  active: boolean;
}

export interface TabTrackerCallbacks {
  onActiveTabObserved: (tab: ActiveTabInfo) => void;
}

export function installTabTracker(callbacks: TabTrackerCallbacks): void {
  chrome.tabs.onActivated.addListener((activeInfo) => {
    chrome.tabs.get(activeInfo.tabId, (tab) => {
      if (chrome.runtime.lastError || !tab) {
        return;
      }
      callbacks.onActiveTabObserved({
        tabId: activeInfo.tabId,
        windowId: activeInfo.windowId,
        url: tab.url ?? tab.pendingUrl,
        incognito: Boolean(tab.incognito),
        active: Boolean(tab.active),
      });
    });
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // Strictly ignore background tab URL updates; only act when active tab URL changes.
    if (!tab.active) {
      return;
    }
    if (!changeInfo.url && changeInfo.status !== 'complete') {
      return;
    }
    callbacks.onActiveTabObserved({
      tabId,
      windowId: tab.windowId,
      url: changeInfo.url ?? tab.url,
      incognito: Boolean(tab.incognito),
      active: Boolean(tab.active),
    });
  });
}

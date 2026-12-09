export interface FocusTrackerCallbacks {
  onWindowFocused: (windowId: number, isIncognito: boolean) => void;
  onFocusLost: () => void;
}

export function isWindowNoneId(windowId: number): boolean {
  // chrome.windows.WINDOW_ID_NONE is -1
  return windowId === -1;
}

export function installWindowFocusTracker(callbacks: FocusTrackerCallbacks): void {
  chrome.windows.onFocusChanged.addListener((windowId) => {
    if (isWindowNoneId(windowId)) {
      callbacks.onFocusLost();
      return;
    }

    chrome.windows.get(windowId, { populate: false }, (win) => {
      if (chrome.runtime.lastError || !win) {
        callbacks.onFocusLost();
        return;
      }
      callbacks.onWindowFocused(windowId, Boolean(win.incognito));
    });
  });
}

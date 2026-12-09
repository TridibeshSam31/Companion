// src/shared/domain.ts
var RESTRICTED_PROTOCOLS = /* @__PURE__ */ new Set([
  "chrome:",
  "chrome-extension:",
  "edge:",
  "about:",
  "file:",
  "view-source:",
  "devtools:",
  "javascript:",
  "data:",
  "blob:",
  "moz-extension:"
]);
function normalizeDomainHostname(hostname) {
  let clean = hostname.trim().toLowerCase();
  if (clean.endsWith(".")) {
    clean = clean.slice(0, -1);
  }
  if (clean.startsWith("www.") && clean.length > 4) {
    clean = clean.slice(4);
  }
  return clean;
}
function isValidNormalizedDomain(domain) {
  if (!domain || domain.length > 253) {
    return false;
  }
  if (domain.includes("/") || domain.includes("?") || domain.includes("#") || domain.includes(":") || domain.includes(" ")) {
    return false;
  }
  if (domain === "localhost") {
    return true;
  }
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
    domain
  );
}
function extractDomainFromUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return { valid: false, domain: null, reason: "invalid" };
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, domain: null, reason: "invalid" };
  }
  if (RESTRICTED_PROTOCOLS.has(parsed.protocol)) {
    return { valid: false, domain: null, reason: "restricted" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { valid: false, domain: null, reason: "restricted" };
  }
  const normalized = normalizeDomainHostname(parsed.hostname);
  if (!isValidNormalizedDomain(normalized)) {
    return { valid: false, domain: null, reason: "invalid" };
  }
  return { valid: true, domain: normalized };
}
function matchesDomainPattern(domain, pattern) {
  const cleanDomain = normalizeDomainHostname(domain);
  const cleanPattern = normalizeDomainHostname(pattern);
  if (!cleanDomain || !cleanPattern) {
    return false;
  }
  if (cleanPattern.startsWith("*.")) {
    const suffix = cleanPattern.slice(2);
    return cleanDomain === suffix || cleanDomain.endsWith(`.${suffix}`);
  }
  return cleanDomain === cleanPattern;
}

// src/shared/browser-protocol.ts
var BROWSER_PROTOCOL_VERSION = 1;

// extension/src/shared/schemas.ts
var extSeq = 1;
function nextExtensionEventId() {
  extSeq += 1;
  return `ext-${Date.now()}-${extSeq}`;
}
function createBrowserEvent(type, payload) {
  return {
    protocol_version: BROWSER_PROTOCOL_VERSION,
    event_id: nextExtensionEventId(),
    type,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    payload: {
      browser: "chrome",
      ...payload
    }
  };
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// extension/src/native/native-client.ts
var NATIVE_HOST_NAME = "com.companion.native_host";
var NativeMessagingClient = class {
  port = null;
  reconnectTimer = null;
  reconnectAttempt = 0;
  callbacks;
  constructor(callbacks) {
    this.callbacks = callbacks;
  }
  isConnected() {
    return this.port !== null;
  }
  connect() {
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
      port.onMessage.addListener((message) => {
        if (!isRecord(message)) {
          return;
        }
        if (message.type === "host_status" || message.type === "companion_status") {
          this.callbacks.onStatusMessage(message);
        }
      });
      port.onDisconnect.addListener(() => {
        const lastErrorMsg = chrome.runtime.lastError?.message;
        this.port = null;
        this.callbacks.onDisconnected(lastErrorMsg ?? "Native messaging host disconnected");
        this.scheduleReconnect();
      });
      this.callbacks.onConnected();
    } catch (error) {
      this.port = null;
      this.callbacks.onDisconnected(
        error instanceof Error ? error.message : "host_unavailable"
      );
      this.scheduleReconnect();
    }
  }
  scheduleReconnect() {
    if (this.reconnectTimer) {
      return;
    }
    const delayMs = Math.min(3e4, 2e3 * Math.pow(2, Math.min(4, this.reconnectAttempt)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delayMs);
  }
  sendEvent(event) {
    if (!this.port) {
      return false;
    }
    try {
      this.port.postMessage(event);
      return true;
    } catch {
      this.port = null;
      this.callbacks.onDisconnected("Failed posting event to native host");
      this.scheduleReconnect();
      return false;
    }
  }
  sendControlAction(action) {
    if (!this.port) {
      return false;
    }
    try {
      this.port.postMessage({
        protocol_version: 1,
        command: action
      });
      return true;
    } catch {
      return false;
    }
  }
  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.port) {
      try {
        this.port.disconnect();
      } catch {
      }
      this.port = null;
    }
  }
};

// extension/src/tracking/focus-tracker.ts
function isWindowNoneId(windowId) {
  return windowId === -1;
}
function installWindowFocusTracker(callbacks) {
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

// extension/src/tracking/domain-resolver.ts
function resolveTrackableTabDomain(params) {
  if (params.incognito) {
    return { trackable: false, domain: null, skipReason: "incognito" };
  }
  if (!params.url) {
    return { trackable: false, domain: null, skipReason: "invalid" };
  }
  const extracted = extractDomainFromUrl(params.url);
  if (!extracted.valid || !extracted.domain) {
    return {
      trackable: false,
      domain: null,
      skipReason: extracted.reason ?? "invalid"
    };
  }
  const excluded = params.excludedDomains ?? [];
  for (const pattern of excluded) {
    if (matchesDomainPattern(extracted.domain, pattern)) {
      return { trackable: false, domain: null, skipReason: "excluded" };
    }
  }
  return { trackable: true, domain: extracted.domain };
}

// extension/src/tracking/session-manager.ts
function todayKey(now = /* @__PURE__ */ new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}
function createInitialExtensionState(now = /* @__PURE__ */ new Date()) {
  return {
    companionStatus: "disconnected",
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
    lastError: null
  };
}
var ExtensionSessionManager = class {
  state;
  emit;
  persistState;
  now;
  constructor(options) {
    this.state = options.initialState ?? createInitialExtensionState();
    this.emit = options.emit;
    this.persistState = options.persistState;
    this.now = options.now ?? (() => Date.now());
  }
  getState() {
    const key = todayKey(new Date(this.now()));
    if (this.state.todayDateKey !== key) {
      this.state = {
        ...this.state,
        todayDateKey: key,
        todayBrowserSeconds: 0
      };
    }
    let liveBonus = 0;
    if (this.canTrackActiveDomain() && this.state.activeDomain && this.state.domainStartedAtMs) {
      liveBonus = Math.max(0, Math.round((this.now() - this.state.domainStartedAtMs) / 1e3));
    }
    return {
      ...this.state,
      todayBrowserSeconds: this.state.todayBrowserSeconds + liveBonus
    };
  }
  canTrackActiveDomain() {
    return this.state.companionStatus === "connected" && this.state.companionTrackingEnabled && this.state.browserTrackingEnabled && !this.state.pausedByUser && this.state.windowFocused && !this.state.browserIdle;
  }
  commitCurrentElapsed() {
    if (this.state.activeDomain && this.state.domainStartedAtMs !== null) {
      const elapsed = Math.max(
        0,
        Math.round((this.now() - this.state.domainStartedAtMs) / 1e3)
      );
      this.state.todayBrowserSeconds += elapsed;
    }
    this.state.activeDomain = null;
    this.state.domainStartedAtMs = null;
  }
  save() {
    this.persistState?.({ ...this.state });
  }
  setCompanionConnection(connected, reason) {
    const nextStatus = connected ? "connected" : reason === "host_unavailable" ? "unavailable" : "disconnected";
    if (this.state.companionStatus === nextStatus) {
      return;
    }
    if (!connected) {
      this.commitCurrentElapsed();
      this.state.companionStatus = nextStatus;
      this.state.lastError = reason ?? "COMPANION desktop app is not running";
    } else {
      this.state.companionStatus = "connected";
      this.state.lastError = null;
      this.emit(createBrowserEvent("browser_connected", { extension_version: "0.2.0" }));
    }
    this.save();
  }
  applyCompanionStatus(status) {
    const wasTrackable = this.canTrackActiveDomain();
    this.state.companionTrackingEnabled = status.trackingEnabled;
    this.state.browserTrackingEnabled = status.browserTrackingEnabled;
    this.state.pausedByUser = status.paused;
    if (typeof status.todayBrowserSeconds === "number") {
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
  handleActiveTab(tab) {
    if (!tab.active) {
      return;
    }
    if (this.state.activeWindowId !== null && tab.windowId !== this.state.activeWindowId && !this.state.windowFocused) {
      return;
    }
    this.state.activeTabId = tab.tabId;
    this.state.activeWindowId = tab.windowId;
    const resolved = resolveTrackableTabDomain({
      url: tab.url,
      incognito: tab.incognito,
      excludedDomains: this.state.excludedDomains
    });
    if (!resolved.trackable || !resolved.domain) {
      if (this.state.activeDomain) {
        this.commitCurrentElapsed();
        this.emit(createBrowserEvent("browser_focus_lost", {}));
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
      createBrowserEvent("browser_domain_changed", {
        domain: resolved.domain,
        window_focused: true,
        tab_active: true
      })
    );
    this.save();
  }
  handleFocusLost() {
    if (!this.state.windowFocused) {
      return;
    }
    this.state.windowFocused = false;
    this.commitCurrentElapsed();
    if (this.state.companionStatus === "connected") {
      this.emit(createBrowserEvent("browser_focus_lost", {}));
    }
    this.save();
  }
  handleWindowFocused(windowId, isIncognito, activeTab) {
    if (isIncognito) {
      this.handleFocusLost();
      return;
    }
    this.state.windowFocused = true;
    this.state.activeWindowId = windowId;
    if (this.state.companionStatus === "connected") {
      this.emit(createBrowserEvent("browser_focus_gained", {}));
    }
    if (activeTab) {
      this.handleActiveTab({ ...activeTab, windowId });
    } else {
      this.save();
    }
  }
  handleBrowserIdleChanged(isIdle, currentActiveTab) {
    if (this.state.browserIdle === isIdle) {
      return;
    }
    this.state.browserIdle = isIdle;
    if (isIdle) {
      this.commitCurrentElapsed();
      if (this.state.companionStatus === "connected") {
        this.emit(createBrowserEvent("browser_idle_started", {}));
      }
      this.save();
      return;
    }
    if (this.state.companionStatus === "connected") {
      this.emit(createBrowserEvent("browser_idle_ended", {}));
    }
    if (currentActiveTab) {
      this.handleActiveTab(currentActiveTab);
    } else {
      this.save();
    }
  }
  setUserPaused(paused, currentActiveTab) {
    if (this.state.pausedByUser === paused) {
      return;
    }
    this.state.pausedByUser = paused;
    if (paused) {
      this.commitCurrentElapsed();
      if (this.state.companionStatus === "connected") {
        this.emit(createBrowserEvent("browser_tracking_paused", {}));
      }
      this.save();
      return;
    }
    if (this.state.companionStatus === "connected") {
      this.emit(createBrowserEvent("browser_tracking_resumed", {}));
    }
    if (currentActiveTab) {
      this.handleActiveTab(currentActiveTab);
    } else {
      this.save();
    }
  }
};

// extension/src/tracking/tab-tracker.ts
function installTabTracker(callbacks) {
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
        active: Boolean(tab.active)
      });
    });
  });
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (!tab.active) {
      return;
    }
    if (!changeInfo.url && changeInfo.status !== "complete") {
      return;
    }
    callbacks.onActiveTabObserved({
      tabId,
      windowId: tab.windowId,
      url: changeInfo.url ?? tab.url,
      incognito: Boolean(tab.incognito),
      active: Boolean(tab.active)
    });
  });
}

// extension/src/background/service-worker.ts
var STORAGE_KEY = "companion_extension_state_v1";
var sessionManager = null;
var nativeClient = null;
function persistToLocalStorage(state) {
  try {
    void chrome.storage.local.set({ [STORAGE_KEY]: state });
  } catch {
  }
}
function queryCurrentFocusedActiveTab(callback) {
  chrome.windows.getLastFocused({ populate: false }, (win) => {
    if (chrome.runtime.lastError || !win || !win.focused || win.incognito || win.id === void 0) {
      callback(null);
      return;
    }
    chrome.tabs.query({ active: true, windowId: win.id }, (tabs) => {
      if (chrome.runtime.lastError || !tabs || tabs.length === 0) {
        callback(null);
        return;
      }
      const tab = tabs[0];
      if (tab.id === void 0) {
        callback(null);
        return;
      }
      callback({
        tabId: tab.id,
        windowId: win.id,
        url: tab.url ?? tab.pendingUrl,
        incognito: Boolean(tab.incognito),
        active: Boolean(tab.active)
      });
    });
  });
}
async function ensureInitialized() {
  if (sessionManager && nativeClient) {
    return sessionManager;
  }
  let savedState = createInitialExtensionState();
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    if (stored && stored[STORAGE_KEY]) {
      savedState = {
        ...savedState,
        ...stored[STORAGE_KEY],
        // Always reconstruct active domain cleanly after service worker restart.
        activeDomain: null,
        domainStartedAtMs: null
      };
    }
  } catch {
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
      if (msg.type === "host_status") {
        sessionManager?.setCompanionConnection(msg.connected, msg.reason);
        return;
      }
      if (msg.type === "companion_status") {
        sessionManager?.setCompanionConnection(msg.connected);
        sessionManager?.applyCompanionStatus({
          trackingEnabled: msg.tracking_enabled,
          browserTrackingEnabled: msg.browser_tracking_enabled,
          paused: msg.paused,
          todayBrowserSeconds: msg.today_browser_seconds,
          excludedDomains: msg.excluded_domains
        });
        if (sessionManager?.canTrackActiveDomain()) {
          queryCurrentFocusedActiveTab((tab) => {
            if (tab) {
              sessionManager?.handleActiveTab(tab);
            }
          });
        }
      }
    }
  });
  sessionManager = new ExtensionSessionManager({
    initialState: savedState,
    emit: (event) => {
      nativeClient?.sendEvent(event);
    },
    persistState: persistToLocalStorage
  });
  nativeClient.connect();
  return sessionManager;
}
installTabTracker({
  onActiveTabObserved: (tab) => {
    void ensureInitialized().then((mgr) => {
      mgr.handleActiveTab(tab);
    });
  }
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
          t && t.id !== void 0 ? {
            tabId: t.id,
            url: t.url ?? t.pendingUrl,
            incognito: Boolean(t.incognito),
            active: Boolean(t.active)
          } : void 0
        );
      });
    });
  },
  onFocusLost: () => {
    void ensureInitialized().then((mgr) => {
      mgr.handleFocusLost();
    });
  }
});
chrome.idle.setDetectionInterval(60);
chrome.idle.onStateChanged.addListener((newState) => {
  void ensureInitialized().then((mgr) => {
    const isIdle = newState === "idle" || newState === "locked";
    if (isIdle) {
      mgr.handleBrowserIdleChanged(true);
    } else {
      queryCurrentFocusedActiveTab((tab) => {
        mgr.handleBrowserIdleChanged(false, tab ?? void 0);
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
  (message, _sender, sendResponse) => {
    void ensureInitialized().then((mgr) => {
      if (!message || typeof message !== "object") {
        sendResponse({ ok: false });
        return;
      }
      switch (message.type) {
        case "get_state":
          sendResponse({ ok: true, state: mgr.getState() });
          break;
        case "toggle_pause":
          if (message.paused) {
            mgr.setUserPaused(true);
            nativeClient?.sendControlAction("pause");
            sendResponse({ ok: true, state: mgr.getState() });
          } else {
            nativeClient?.sendControlAction("resume");
            queryCurrentFocusedActiveTab((tab) => {
              mgr.setUserPaused(false, tab ?? void 0);
              sendResponse({ ok: true, state: mgr.getState() });
            });
          }
          break;
        case "open_dashboard":
          nativeClient?.sendControlAction("open_dashboard");
          sendResponse({ ok: true });
          break;
        case "reconnect_native":
          nativeClient?.connect();
          sendResponse({ ok: true, state: mgr.getState() });
          break;
      }
    });
    return true;
  }
);
void ensureInitialized();
//# sourceMappingURL=background.js.map

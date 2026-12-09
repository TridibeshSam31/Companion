import React, { useEffect, useState } from 'react';
import type { ExtensionTrackingState, PopupToBackgroundMessage } from '../shared/types';
import { StatusPill } from './components/StatusPill';

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hours === 0) return `${mins}m`;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

function sendPopupMessage<T = unknown>(msg: PopupToBackgroundMessage): Promise<T> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve({} as T);
      return;
    }
    chrome.runtime.sendMessage(msg, (response: T) => {
      resolve(response);
    });
  });
}

export interface PopupAppProps {
  initialState?: ExtensionTrackingState;
}

export const App: React.FC<PopupAppProps> = ({ initialState }) => {
  const [state, setState] = useState<ExtensionTrackingState | null>(
    initialState ?? null
  );

  useEffect(() => {
    if (initialState) {
      return;
    }
    let active = true;
    const load = async () => {
      const res = await sendPopupMessage<{ ok?: boolean; state?: ExtensionTrackingState }>({
        type: 'get_state',
      });
      if (active && res?.state) {
        setState(res.state);
      }
    };
    void load();
    const timer = setInterval(() => {
      void load();
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [initialState]);

  const isConnected = state?.companionStatus === 'connected';
  const isTrackingActive =
    isConnected &&
    state?.companionTrackingEnabled &&
    state?.browserTrackingEnabled &&
    !state?.pausedByUser &&
    !state?.browserIdle &&
    state?.windowFocused;

  const trackingLabel = !isConnected
    ? 'Unavailable'
    : !state?.browserTrackingEnabled || !state?.companionTrackingEnabled
      ? 'Disabled'
      : state?.pausedByUser
        ? 'Paused'
        : state?.browserIdle
          ? 'Idle'
          : isTrackingActive
            ? 'Active'
            : 'Unfocused';

  const pillTone: 'connected' | 'paused' | 'disconnected' = !isConnected
    ? 'disconnected'
    : state?.pausedByUser || !state?.browserTrackingEnabled || !state?.companionTrackingEnabled
      ? 'paused'
      : 'connected';

  const handleTogglePause = async () => {
    if (!state) return;
    const nextPaused = !state.pausedByUser;
    const res = await sendPopupMessage<{ state?: ExtensionTrackingState }>({
      type: 'toggle_pause',
      paused: nextPaused,
    });
    if (res?.state) {
      setState(res.state);
    }
  };

  const handleOpenDashboard = () => {
    void sendPopupMessage({ type: 'open_dashboard' });
  };

  const handleReconnect = async () => {
    const res = await sendPopupMessage<{ state?: ExtensionTrackingState }>({
      type: 'reconnect_native',
    });
    if (res?.state) {
      setState(res.state);
    }
  };

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 128 128" fill="none">
              <path d="M36 44L31 20L52 29" fill="#fb923c" />
              <path d="M92 44L97 20L76 29" fill="#fb923c" />
              <rect x="33" y="26" width="62" height="48" rx="22" fill="#fb923c" />
              <circle cx="51" cy="47" r="4.5" fill="#111319" />
              <circle cx="77" cy="47" r="4.5" fill="#111319" />
              <ellipse cx="64" cy="58" rx="12" ry="8" fill="#fff7ed" />
            </svg>
          </div>
          <div>
            <div className="brand-title">COMPANION</div>
            <div className="brand-sub">Browser Domain Tracker</div>
          </div>
        </div>
        <StatusPill
          label={isConnected ? 'Connected' : 'Disconnected'}
          tone={pillTone}
        />
      </header>

      {!isConnected && (
        <div className="notice" role="status">
          Browser tracking is unavailable because the COMPANION desktop app or Native
          Messaging host is not connected. No background data is queued.
        </div>
      )}

      {isConnected && state?.pausedByUser && (
        <div className="notice" role="status">
          Tracking is paused. Active tabs are not being recorded.
        </div>
      )}

      <div className="card">
        <div className="metric-label">Current Active Domain</div>
        <div className="metric-value metric-mono">
          {state?.activeDomain ?? 'None (inactive, excluded, or restricted)'}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="metric-label">Browser Tracking</div>
          <div className="metric-value">{trackingLabel}</div>
        </div>
        <div className="card">
          <div className="metric-label">Today in Browser</div>
          <div className="metric-value metric-mono">
            {formatSeconds(state?.todayBrowserSeconds ?? 0)}
          </div>
        </div>
      </div>

      <div className="actions">
        <button
          type="button"
          className="btn"
          disabled={!isConnected}
          onClick={() => void handleTogglePause()}
        >
          {state?.pausedByUser ? 'Resume Browser Tracking' : 'Pause Browser Tracking'}
        </button>

        {!isConnected && (
          <button
            type="button"
            className="btn"
            onClick={() => void handleReconnect()}
          >
            Reconnect to COMPANION
          </button>
        )}

        <button
          type="button"
          className="btn btn-primary"
          disabled={!isConnected}
          onClick={handleOpenDashboard}
        >
          Open COMPANION Dashboard
        </button>
      </div>

      <p className="privacy-foot">
        Normalized domain names only · Incognito &amp; restricted pages ignored · Stored
        locally on your Windows PC
      </p>
    </div>
  );
};

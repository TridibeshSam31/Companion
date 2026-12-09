import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resolveTrackableTabDomain } from '../../extension/src/tracking/domain-resolver';
import {
  createInitialExtensionState,
  ExtensionSessionManager,
} from '../../extension/src/tracking/session-manager';
import { App as PopupApp } from '../../extension/src/popup/App';
import type { BrowserEvent } from '../../src/shared/browser-protocol';

describe('Chrome Extension Tracking, Exclusions & State Reconstruction', () => {
  it('excludes incognito, restricted URLs, invalid URLs, and excluded domains', () => {
    expect(
      resolveTrackableTabDomain({
        url: 'https://github.com/companion',
        incognito: true,
      }),
    ).toEqual({ trackable: false, domain: null, skipReason: 'incognito' });

    expect(
      resolveTrackableTabDomain({
        url: 'chrome://extensions',
        incognito: false,
      }),
    ).toEqual({ trackable: false, domain: null, skipReason: 'restricted' });

    expect(
      resolveTrackableTabDomain({
        url: 'https://mail.google.com/mail/u/0/#inbox',
        incognito: false,
        excludedDomains: ['mail.google.com'],
      }),
    ).toEqual({ trackable: false, domain: null, skipReason: 'excluded' });

    expect(
      resolveTrackableTabDomain({
        url: 'https://www.stackoverflow.com/questions/123',
        incognito: false,
      }),
    ).toEqual({ trackable: true, domain: 'stackoverflow.com' });
  });

  it('tracks active focused tab only and stops on background tabs, blur, idle, and pause', () => {
    let nowMs = 1_000_000;
    const emitted: BrowserEvent[] = [];
    const savedStates: string[] = [];

    const manager = new ExtensionSessionManager({
      initialState: createInitialExtensionState(new Date(nowMs)),
      emit: (evt) => emitted.push(evt),
      persistState: (s) => savedStates.push(s.activeDomain ?? 'none'),
      now: () => nowMs,
    });

    manager.setCompanionConnection(true);
    manager.applyCompanionStatus({
      trackingEnabled: true,
      browserTrackingEnabled: true,
      paused: false,
      todayBrowserSeconds: 0,
      excludedDomains: ['private.example.com'],
    });

    // Background tab update must NEVER start a domain interval
    manager.handleActiveTab({
      tabId: 10,
      windowId: 1,
      url: 'https://youtube.com/watch?v=abc',
      incognito: false,
      active: false,
    });
    expect(manager.getState().activeDomain).toBeNull();

    // Active tab on GitHub
    manager.handleActiveTab({
      tabId: 1,
      windowId: 1,
      url: 'https://github.com/org/repo',
      incognito: false,
      active: true,
    });
    expect(manager.getState().activeDomain).toBe('github.com');

    // Advance 60 seconds
    nowMs += 60_000;
    // Switch to excluded domain -> closes active domain and emits focus_lost
    manager.handleActiveTab({
      tabId: 2,
      windowId: 1,
      url: 'https://private.example.com/account',
      incognito: false,
      active: true,
    });
    expect(manager.getState().activeDomain).toBeNull();
    expect(manager.getState().todayBrowserSeconds).toBe(60);

    // Return to docs.google.com
    manager.handleActiveTab({
      tabId: 3,
      windowId: 1,
      url: 'https://docs.google.com/document/d/abc',
      incognito: false,
      active: true,
    });
    expect(manager.getState().activeDomain).toBe('docs.google.com');

    // Browser loses focus -> stops accounting
    nowMs += 30_000;
    manager.handleFocusLost();
    expect(manager.getState().activeDomain).toBeNull();
    expect(manager.getState().windowFocused).toBe(false);
    expect(manager.getState().todayBrowserSeconds).toBe(90);

    // Idle stops accounting
    manager.handleWindowFocused(1, false, {
      tabId: 3,
      url: 'https://docs.google.com/document/d/abc',
      incognito: false,
      active: true,
    });
    nowMs += 10_000;
    manager.handleBrowserIdleChanged(true);
    expect(manager.getState().browserIdle).toBe(true);
    expect(manager.getState().todayBrowserSeconds).toBe(100);

    // Simulate service worker restart from saved state
    const snapshotBeforeSleep = manager.getState();
    const restored = new ExtensionSessionManager({
      initialState: snapshotBeforeSleep,
      emit: (evt) => emitted.push(evt),
      now: () => nowMs,
    });
    restored.handleBrowserIdleChanged(false, {
      tabId: 3,
      windowId: 1,
      url: 'https://docs.google.com/document/d/abc',
      incognito: false,
      active: true,
    });
    expect(restored.getState().activeDomain).toBe('docs.google.com');

    // User pause stops tracking and emits pause event
    nowMs += 20_000;
    restored.setUserPaused(true);
    expect(restored.getState().pausedByUser).toBe(true);
    expect(restored.getState().activeDomain).toBeNull();
    expect(emitted.some((e) => e.type === 'browser_tracking_paused')).toBe(true);
    expect(savedStates.length).toBeGreaterThan(0);
  });
});

describe('Chrome Extension Popup UI', () => {
  it('renders connection status, active domain, browser total, and pause/dashboard controls', async () => {
    const sendMessageMock = vi.fn((msg, cb) => {
      if (msg.type === 'toggle_pause') {
        cb?.({
          ok: true,
          state: {
            ...createInitialExtensionState(),
            companionStatus: 'connected',
            pausedByUser: true,
          },
        });
      }
    });

    vi.stubGlobal('chrome', {
      runtime: {
        sendMessage: sendMessageMock,
      },
    });

    const initialState = {
      ...createInitialExtensionState(),
      companionStatus: 'connected' as const,
      activeDomain: 'github.com',
      todayBrowserSeconds: 900,
    };

    render(<PopupApp initialState={initialState} />);

    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('github.com')).toBeInTheDocument();
    expect(screen.getByText('15m')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open COMPANION Dashboard/i }));
    expect(sendMessageMock).toHaveBeenCalledWith(
      { type: 'open_dashboard' },
      expect.any(Function),
    );

    fireEvent.click(screen.getByRole('button', { name: /Pause Browser Tracking/i }));
    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledWith(
        { type: 'toggle_pause', paused: true },
        expect.any(Function),
      );
    });

    vi.unstubAllGlobals();
  });
});

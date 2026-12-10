// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DashboardApp } from '@renderer/app/DashboardApp';
import {
  DEFAULT_CAT_SOUND_SETTINGS,
  type ActivityDashboardData,
  type CompanionAppStateSnapshot,
  type PersistedUserSettings,
} from '@shared/types';
import type { CompanionBridgeApi } from '@shared/ipc';

function makePhase4Api(overrides: Partial<CompanionBridgeApi> = {}): CompanionBridgeApi {
  const settings: PersistedUserSettings = {
    id: 1,
    trackingEnabled: true,
    browserTrackingEnabled: false,
    idleThresholdSeconds: 60,
    pollingIntervalMs: 1000,
    petVisible: true,
    petX: 800,
    petY: 500,
    reviewTimeLocal: '22:00',
    lastDismissedReviewDate: null,
    onboardingCompleted: false,
    crashReportingOptIn: false,
    ...DEFAULT_CAT_SOUND_SETTINGS,
    createdAt: '2026-12-09T09:00:00.000Z',
    updatedAt: '2026-12-09T09:00:00.000Z',
  };

  const baseActivity: ActivityDashboardData = {
    monitoringStatus: 'active',
    monitoringError: null,
    databaseError: null,
    petMood: 'resting',
    currentApplication: null,
    activeBrowserDomain: null,
    browserConnectionStatus: 'disconnected',
    browserTrackingEnabled: false,
    nativeHostManifestRegistered: false,
    excludedDomains: [],
    todaySummary: {
      activeSeconds: 0,
      browserActiveSeconds: 0,
      idleSeconds: 0,
      lockedSeconds: 0,
      unknownSeconds: 0,
      sessionsCount: 0,
    },
    categoryTotalsSeconds: {
      productive: 0,
      learning: 0,
      communication: 0,
      entertainment: 0,
      neutral: 0,
      unknown: 0,
    },
    applications: [],
    websites: [],
    domainRules: [],
    classifications: [],
    goals: [],
    recentSessions: [],
    browserSessionsByParent: {},
    settings,
  };
  let currentActivity: ActivityDashboardData = baseActivity;

  const baseSnap: CompanionAppStateSnapshot = {
    petVisible: true,
    petMood: 'resting' as const,
    invitationDismissed: false,
    activeSection: 'overview' as const,
    monitoringStatus: 'active' as const,
    trackingEnabled: true,
    browserTrackingEnabled: false,
    browserConnectionStatus: 'disconnected' as const,
    monitoringError: null,
    soundSettings: DEFAULT_CAT_SOUND_SETTINGS,
  };

  return {
    openDashboard: vi.fn().mockResolvedValue(baseSnap),
    navigateDashboard: vi.fn().mockResolvedValue(baseSnap),
    showPet: vi.fn().mockResolvedValue(baseSnap),
    hidePet: vi.fn().mockResolvedValue(baseSnap),
    setPetVisible: vi.fn().mockResolvedValue(baseSnap),
    setPetMood: vi.fn().mockResolvedValue(baseSnap),
    movePetBy: vi.fn().mockResolvedValue({ x: 800, y: 500 }),
    getAppState: vi.fn().mockResolvedValue(baseSnap),
    dismissInvitation: vi.fn().mockResolvedValue(baseSnap),
    acceptInvitation: vi.fn().mockResolvedValue(baseSnap),
    triggerDemoInvitation: vi.fn().mockResolvedValue(baseSnap),
    getActivityData: vi.fn().mockImplementation(async () => currentActivity),
    pauseTracking: vi.fn().mockResolvedValue(baseActivity),
    resumeTracking: vi.fn().mockResolvedValue(baseActivity),
    setTrackingEnabled: vi.fn().mockResolvedValue(baseActivity),
    updateMonitorSettings: vi.fn().mockResolvedValue(baseActivity),
    openPetContextMenu: vi.fn().mockResolvedValue(undefined),
    setBrowserTrackingEnabled: vi.fn().mockResolvedValue(baseActivity),
    clearBrowserHistory: vi.fn().mockResolvedValue(baseActivity),
    setClassification: vi.fn().mockResolvedValue(baseActivity),
    resetClassification: vi.fn().mockResolvedValue(baseActivity),
    upsertDomainRule: vi.fn().mockResolvedValue(baseActivity),
    deleteDomainRule: vi.fn().mockResolvedValue(baseActivity),
    createGoal: vi.fn().mockResolvedValue(baseActivity),
    updateGoal: vi.fn().mockResolvedValue(baseActivity),
    deleteGoal: vi.fn().mockResolvedValue(baseActivity),
    setGoalMappings: vi.fn().mockResolvedValue(baseActivity),
    registerNativeHost: vi.fn().mockResolvedValue({ ok: true, manifestPath: '', message: '' }),
    generateDailyReport: vi.fn(),
    getDailyReports: vi.fn().mockResolvedValue([]),
    getDailyReport: vi.fn().mockResolvedValue(null),
    generateWeeklyReport: vi.fn(),
    getWeeklyReports: vi.fn().mockResolvedValue([]),
    updateRecommendationStatus: vi.fn(),
    getAiSettings: vi.fn().mockResolvedValue({
      id: 1,
      provider: 'openai',
      model: 'gpt-4o-mini',
      enabled: false,
      consentGiven: false,
      consentUpdatedAt: null,
      hasApiKey: false,
      createdAt: '2026-12-09T09:00:00.000Z',
      updatedAt: '2026-12-09T09:00:00.000Z',
    }),
    updateAiSettings: vi.fn(),
    setAiApiKey: vi.fn(),
    clearAiApiKey: vi.fn(),
    deleteAiReports: vi.fn().mockResolvedValue({ clearedCount: 0 }),
    updateReviewTime: vi.fn().mockResolvedValue(baseActivity),
    actOnNotification: vi.fn().mockResolvedValue(baseSnap),
    dismissCatNotification: vi.fn().mockResolvedValue(baseSnap),
    triggerCatNotification: vi.fn().mockResolvedValue(null),
    updateCatSoundSettings: vi.fn().mockResolvedValue(baseActivity),
    testCatVoice: vi.fn().mockResolvedValue(undefined),
    testNotificationSound: vi.fn().mockResolvedValue(undefined),
    reportCatTalkingState: vi.fn().mockResolvedValue(undefined),
    speakOfflineFallback: vi.fn().mockResolvedValue(false),
    stopOfflineSpeech: vi.fn().mockResolvedValue(undefined),
    completeOnboarding: vi.fn().mockImplementation(async () => {
      currentActivity = {
        ...currentActivity,
        settings: { ...currentActivity.settings, onboardingCompleted: true },
      };
      return currentActivity;
    }),
    setCrashReportingOptIn: vi.fn().mockImplementation(async (optIn: boolean) => {
      currentActivity = {
        ...currentActivity,
        settings: {
          ...currentActivity.settings,
          onboardingCompleted: true,
          crashReportingOptIn: Boolean(optIn),
        },
      };
      return currentActivity;
    }),
    getReleaseMetadata: vi.fn().mockResolvedValue({
      version: '0.4.0',
      isPackaged: true,
      userDataDir: 'C:\\Users\\Test\\AppData\\Roaming\\companion',
      databasePath: 'C:\\Users\\Test\\AppData\\Roaming\\companion\\companion.db',
      extensionResourcePath: 'C:\\Program Files\\COMPANION\\resources\\extension',
      extensionPackagePath:
        'C:\\Program Files\\COMPANION\\resources\\extension-package\\companion-chrome-extension-0.4.0-beta.zip',
      nativeHostBinaryPath:
        'C:\\Program Files\\COMPANION\\resources\\bin\\companion-native-host.exe',
    }),
    openExtensionFolder: vi.fn().mockResolvedValue({ ok: true, path: 'resources/extension' }),
    getUpdateStatus: vi.fn().mockResolvedValue({
      status: 'unconfigured',
      currentVersion: '0.4.0',
      availableVersion: null,
      releaseDate: null,
      progressPercent: null,
      downloadedVersion: null,
      message: 'Auto-update feed is not configured for this beta build.',
      isConfigured: false,
      feedUrl: null,
      lastCheckedAt: null,
    }),
    checkForUpdates: vi.fn().mockResolvedValue({
      status: 'unconfigured',
      currentVersion: '0.4.0',
      availableVersion: null,
      releaseDate: null,
      progressPercent: null,
      downloadedVersion: null,
      message: 'Auto-update feed is not configured for this beta build.',
      isConfigured: false,
      feedUrl: null,
      lastCheckedAt: '2026-12-09T18:00:00.000Z',
    }),
    exportDiagnostics: vi.fn().mockResolvedValue({
      ok: true,
      filePath: 'C:\\Users\\Test\\Documents\\companion-diagnostics-2026-12-09.json',
    }),
    onAppStateChanged: vi.fn(() => () => {}),
    onDashboardNavigate: vi.fn(() => () => {}),
    onInvitationTriggered: vi.fn(() => () => {}),
    onActivityDataUpdated: vi.fn(() => () => {}),
    onDailyReportUpdated: vi.fn(() => () => {}),
    onCatAudioCommand: vi.fn(() => () => {}),
    onUpdateStatusChanged: vi.fn(() => () => {}),
    ...overrides,
  };
}

describe('Phase 4 First-Run Onboarding, Extension Info, Updates & Diagnostics UI', () => {
  it('shows First-Run Onboarding once when onboardingCompleted is false and saves consent preferences', async () => {
    const api = makePhase4Api();
    window.companionApi = api;

    render(<DashboardApp />);

    await waitFor(() => {
      expect(screen.getByText('Welcome to COMPANION Beta')).toBeInTheDocument();
    });

    expect(screen.getByText(/Step 1 of 4/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/How Desktop Activity & Local Storage Work/i)).toBeInTheDocument();
    expect(
      screen.getByText(/AppData\\Roaming\\companion\\companion\.db/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      screen.getByText(/Optional Chrome Domain Tracking \(Separate Extension\)/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/Daily Reviews, Opt-In AI Insights/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Complete Setup' }));
    await waitFor(() => {
      expect(api.completeOnboarding).toHaveBeenCalledWith({
        trackingEnabled: true,
        browserTrackingEnabled: false,
        crashReportingOptIn: false,
      });
    });

    await waitFor(() => {
      expect(screen.queryByText('Welcome to COMPANION Beta')).not.toBeInTheDocument();
    });

    window.companionApi = undefined;
  }, 15000);

  it('supports Chrome extension folder access, update check, crash opt-in, and diagnostics export in Settings', async () => {
    const api = makePhase4Api();
    // Pre-mark onboarding completed so Settings page renders unobstructed
    (api.getActivityData as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...(await api.getActivityData()),
      settings: {
        ...(await api.getActivityData()).settings,
        onboardingCompleted: true,
      },
    });
    window.companionApi = api;

    render(<DashboardApp initialSection="settings" />);

    await waitFor(() => {
      expect(screen.getByText('Updates, Onboarding & Sanitized Diagnostics')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Open Extension Folder/i }));
    await waitFor(() => {
      expect(api.openExtensionFolder).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Check for Updates/i }));
    await waitFor(() => {
      expect(api.checkForUpdates).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByLabelText(/Crash diagnostics preference \(opt-in\)/i));
    await waitFor(() => {
      expect(api.setCrashReportingOptIn).toHaveBeenCalledWith(true);
    });

    fireEvent.click(screen.getByRole('button', { name: /Export Diagnostics/i }));
    await waitFor(() => {
      expect(api.exportDiagnostics).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Exported to C:\\Users\\Test\\Documents/i)).toBeInTheDocument();
    });

    window.companionApi = undefined;
  }, 15000);
});

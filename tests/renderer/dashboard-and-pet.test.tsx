import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DashboardApp } from '@renderer/app/DashboardApp';
import { FloatingPetView } from '@renderer/features/pet/FloatingPetView';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import type { CompanionBridgeApi } from '@shared/ipc';
import type { ActivityDashboardData, PetMood } from '@shared/types';

function createMockActivityData(
  overrides: Partial<ActivityDashboardData> = {}
): ActivityDashboardData {
  const nowIso = '2026-12-09T09:30:00.000Z';
  return {
    monitoringStatus: 'active',
    monitoringError: null,
    databaseError: null,
    browserTrackingEnabled: true,
    browserConnectionStatus: 'connected',
    nativeHostManifestRegistered: true,
    currentApplication: {
      applicationId: 'code',
      displayName: 'Visual Studio Code',
      executableName: 'Code.exe',
      processId: 1234,
      startedAt: '2026-12-09T09:15:00.000Z',
    },
    activeBrowserDomain: {
      browserName: 'chrome',
      domain: 'github.com',
      startedAt: '2026-12-09T09:20:00.000Z',
    },
    todaySummary: {
      activeSeconds: 2700,
      browserActiveSeconds: 900,
      idleSeconds: 180,
      lockedSeconds: 60,
      unknownSeconds: 0,
      sessionsCount: 3,
    },
    categoryTotalsSeconds: {
      productive: 1800,
      learning: 900,
      communication: 0,
      entertainment: 0,
      neutral: 0,
      unknown: 0,
    },
    applications: [
      {
        id: 'code',
        executableName: 'Code.exe',
        displayName: 'Visual Studio Code',
        category: 'productive',
        classificationSource: 'user_override',
        totalActiveSeconds: 1800,
        sessionsCount: 2,
        lastUsedAt: nowIso,
        associatedGoalId: null,
        associatedGoalTitle: null,
      },
      {
        id: 'chrome',
        executableName: 'chrome.exe',
        displayName: 'Google Chrome',
        category: 'unknown',
        classificationSource: 'unknown',
        totalActiveSeconds: 900,
        sessionsCount: 1,
        lastUsedAt: '2026-12-09T09:15:00.000Z',
        associatedGoalId: null,
        associatedGoalTitle: null,
      },
    ],
    websites: [
      {
        domain: 'github.com',
        displayName: 'GitHub',
        category: 'learning',
        classificationSource: 'default_rule',
        isExcluded: false,
        totalSeconds: 900,
        sessionsCount: 1,
        lastVisitedAt: nowIso,
        associatedGoalId: null,
        associatedGoalTitle: null,
      },
    ],
    recentSessions: [
      {
        id: 's1',
        applicationId: 'code',
        applicationName: 'Visual Studio Code',
        processId: 1234,
        startedAt: '2026-12-09T09:15:00.000Z',
        endedAt: null,
        durationSeconds: 900,
        sessionType: 'active',
        endReason: null,
        createdAt: '2026-12-09T09:15:00.000Z',
        updatedAt: nowIso,
      },
      {
        id: 's2',
        applicationId: 'chrome',
        applicationName: 'Google Chrome',
        processId: 5678,
        startedAt: '2026-12-09T09:00:00.000Z',
        endedAt: '2026-12-09T09:15:00.000Z',
        durationSeconds: 900,
        sessionType: 'active',
        endReason: 'application_changed',
        createdAt: '2026-12-09T09:00:00.000Z',
        updatedAt: '2026-12-09T09:15:00.000Z',
      },
    ],
    browserSessionsByParent: {
      s2: [
        {
          id: 'b1',
          browserName: 'chrome',
          domain: 'github.com',
          parentActivitySessionId: 's2',
          startedAt: '2026-12-09T09:00:00.000Z',
          endedAt: '2026-12-09T09:15:00.000Z',
          durationSeconds: 900,
          endReason: 'application_changed',
          createdAt: '2026-12-09T09:00:00.000Z',
        },
      ],
    },
    domainRules: [
      {
        id: 'rule-github',
        domainPattern: 'github.com',
        displayName: 'GitHub',
        category: 'learning',
        isEnabled: true,
        createdAt: '2026-12-09T08:00:00.000Z',
        updatedAt: '2026-12-09T08:00:00.000Z',
      },
    ],
    classifications: [],
    goals: [],
    excludedDomains: [],
    settings: {
      id: 1,
      trackingEnabled: true,
      browserTrackingEnabled: true,
      idleThresholdSeconds: 60,
      pollingIntervalMs: 1000,
      petVisible: true,
      petX: null,
      petY: null,
      reviewTimeLocal: '22:00',
      lastDismissedReviewDate: null,
      createdAt: '2026-12-09T08:00:00.000Z',
      updatedAt: nowIso,
    },
    petMood: 'curious',
    ...overrides,
  };
}

function createMockCompanionApi(
  activityData: ActivityDashboardData = createMockActivityData()
): CompanionBridgeApi {
  const snapshot = {
    petVisible: true,
    petMood: activityData.petMood,
    invitationDismissed: false,
    activeSection: 'overview' as const,
    monitoringStatus: activityData.monitoringStatus,
    trackingEnabled: activityData.settings.trackingEnabled,
    browserTrackingEnabled: activityData.browserTrackingEnabled,
    browserConnectionStatus: activityData.browserConnectionStatus,
    monitoringError: activityData.monitoringError,
  };

  return {
    openDashboard: vi.fn().mockResolvedValue(snapshot),
    navigateDashboard: vi.fn().mockResolvedValue(snapshot),
    showPet: vi.fn().mockResolvedValue(snapshot),
    hidePet: vi.fn().mockResolvedValue({ ...snapshot, petVisible: false }),
    setPetVisible: vi.fn().mockResolvedValue(snapshot),
    setPetMood: vi.fn().mockResolvedValue(snapshot),
    movePetBy: vi.fn().mockResolvedValue({ x: 100, y: 100 }),
    getAppState: vi.fn().mockResolvedValue(snapshot),
    dismissInvitation: vi.fn().mockResolvedValue({
      ...snapshot,
      invitationDismissed: true,
    }),
    acceptInvitation: vi.fn().mockResolvedValue({
      ...snapshot,
      invitationDismissed: true,
      petMood: 'happy',
    }),
    triggerDemoInvitation: vi.fn().mockResolvedValue(snapshot),
    getActivityData: vi.fn().mockResolvedValue(activityData),
    pauseTracking: vi.fn().mockResolvedValue({
      ...activityData,
      monitoringStatus: 'paused',
      petMood: 'resting',
    }),
    resumeTracking: vi.fn().mockResolvedValue({
      ...activityData,
      monitoringStatus: 'active',
      petMood: 'happy',
    }),
    setTrackingEnabled: vi.fn().mockResolvedValue(activityData),
    setBrowserTrackingEnabled: vi.fn().mockResolvedValue(activityData),
    clearBrowserHistory: vi.fn().mockResolvedValue(activityData),
    setClassification: vi.fn().mockResolvedValue(activityData),
    resetClassification: vi.fn().mockResolvedValue(activityData),
    upsertDomainRule: vi.fn().mockResolvedValue(activityData),
    deleteDomainRule: vi.fn().mockResolvedValue(activityData),
    createGoal: vi.fn().mockResolvedValue(activityData),
    updateGoal: vi.fn().mockResolvedValue(activityData),
    deleteGoal: vi.fn().mockResolvedValue(activityData),
    setGoalMappings: vi.fn().mockResolvedValue(activityData),
    registerNativeHost: vi.fn().mockResolvedValue({
      ok: true,
      manifestPath: 'C:\\mock\\com.companion.native_host.json',
      message: 'Registered mock host',
    }),
    generateDailyReport: vi.fn().mockResolvedValue({
      id: 'drep-1',
      reportDate: '2026-12-09',
      timezone: 'Asia/Kolkata',
      generationStatus: 'ai_enriched' as const,
      generatedAt: '2026-12-09T16:30:00.000Z',
      activeMinutes: 45,
      idleMinutes: 3,
      lockedMinutes: 1,
      productiveMinutes: 30,
      learningMinutes: 15,
      entertainmentMinutes: 0,
      communicationMinutes: 0,
      neutralMinutes: 0,
      unknownMinutes: 0,
      goalCompletionSummary: [],
      metrics: {
        reportDate: '2026-12-09',
        timezone: 'Asia/Kolkata',
        trackingCompleteness: 'complete' as const,
        totalTrackedMinutes: 49,
        activeMinutes: 45,
        idleMinutes: 3,
        lockedMinutes: 1,
        browserActiveMinutes: 15,
        categoriesMinutes: {
          productive: 30,
          learning: 15,
          communication: 0,
          entertainment: 0,
          neutral: 0,
          unknown: 0,
        },
        goals: [],
        topApplications: [],
        topBrowsers: [],
        topDomains: [],
        habits: {
          applicationSwitches: 1,
          longestActiveSessionMinutes: 30,
          idlePeriodsCount: 1,
          browserActiveMinutes: 15,
          learningDistributionByBlock: { morning: 15, afternoon: 0, evening: 0, night: 0 },
          entertainmentDistributionByBlock: { morning: 0, afternoon: 0, evening: 0, night: 0 },
        },
        comparisonWithPreviousDay: {
          previousReportDate: null,
          activeMinutesDelta: null,
          learningMinutesDelta: null,
          productiveMinutesDelta: null,
          entertainmentMinutesDelta: null,
          idleMinutesDelta: null,
        },
      },
      aiSummary: 'You spent 30 minutes in VS Code and 15 minutes reading on github.com.',
      aiInsights: {
        summary: 'You spent 30 minutes in VS Code and 15 minutes reading on github.com.',
        highlights: [
          {
            title: 'Focused Coding & Docs',
            description: 'Combined 45 minutes across VS Code and github.com.',
            evidenceMetric: 'active_minutes: 45',
          },
        ],
        improvements: [],
        tomorrowSuggestions: [],
      },
      aiProvider: 'openai',
      aiModel: 'gpt-4o-mini',
      aiError: null,
      isMissedRecovery: false,
      recommendations: [
        {
          id: 'rec-1',
          reportId: 'drep-1',
          title: 'Finish System Design session',
          description: '45 minutes remain toward daily target.',
          action: 'Plan one focused 15-minute session tomorrow morning.',
          status: 'pending' as const,
          createdAt: '2026-12-09T16:30:00.000Z',
          updatedAt: '2026-12-09T16:30:00.000Z',
        },
      ],
      createdAt: '2026-12-09T16:30:00.000Z',
      updatedAt: '2026-12-09T16:30:00.000Z',
    }),
    getDailyReports: vi.fn().mockResolvedValue([
      {
        id: 'drep-1',
        reportDate: '2026-12-09',
        timezone: 'Asia/Kolkata',
        generationStatus: 'ai_enriched' as const,
        generatedAt: '2026-12-09T16:30:00.000Z',
        activeMinutes: 45,
        idleMinutes: 3,
        lockedMinutes: 1,
        productiveMinutes: 30,
        learningMinutes: 15,
        entertainmentMinutes: 0,
        communicationMinutes: 0,
        neutralMinutes: 0,
        unknownMinutes: 0,
        goalCompletionSummary: [],
        metrics: {
          reportDate: '2026-12-09',
          timezone: 'Asia/Kolkata',
          trackingCompleteness: 'complete' as const,
          totalTrackedMinutes: 49,
          activeMinutes: 45,
          idleMinutes: 3,
          lockedMinutes: 1,
          browserActiveMinutes: 15,
          categoriesMinutes: {
            productive: 30,
            learning: 15,
            communication: 0,
            entertainment: 0,
            neutral: 0,
            unknown: 0,
          },
          goals: [],
          topApplications: [],
          topBrowsers: [],
          topDomains: [],
          habits: {
            applicationSwitches: 1,
            longestActiveSessionMinutes: 30,
            idlePeriodsCount: 1,
            browserActiveMinutes: 15,
            learningDistributionByBlock: { morning: 15, afternoon: 0, evening: 0, night: 0 },
            entertainmentDistributionByBlock: { morning: 0, afternoon: 0, evening: 0, night: 0 },
          },
          comparisonWithPreviousDay: {
            previousReportDate: null,
            activeMinutesDelta: null,
            learningMinutesDelta: null,
            productiveMinutesDelta: null,
            entertainmentMinutesDelta: null,
            idleMinutesDelta: null,
          },
        },
        aiSummary: 'You spent 30 minutes in VS Code and 15 minutes reading on github.com.',
        aiInsights: {
          summary: 'You spent 30 minutes in VS Code and 15 minutes reading on github.com.',
          highlights: [
            {
              title: 'Focused Coding & Docs',
              description: 'Combined 45 minutes across VS Code and github.com.',
              evidenceMetric: 'active_minutes: 45',
            },
          ],
          improvements: [],
          tomorrowSuggestions: [],
        },
        aiProvider: 'openai',
        aiModel: 'gpt-4o-mini',
        aiError: null,
        isMissedRecovery: false,
        recommendations: [
          {
            id: 'rec-1',
            reportId: 'drep-1',
            title: 'Finish System Design session',
            description: '45 minutes remain toward daily target.',
            action: 'Plan one focused 15-minute session tomorrow morning.',
            status: 'pending' as const,
            createdAt: '2026-12-09T16:30:00.000Z',
            updatedAt: '2026-12-09T16:30:00.000Z',
          },
        ],
        createdAt: '2026-12-09T16:30:00.000Z',
        updatedAt: '2026-12-09T16:30:00.000Z',
      },
    ]),
    getDailyReport: vi.fn().mockResolvedValue(null),
    generateWeeklyReport: vi.fn().mockResolvedValue({
      id: 'wrep-1',
      weekStartDate: '2026-12-07',
      weekEndDate: '2026-12-13',
      timezone: 'Asia/Kolkata',
      metrics: {
        weekStartDate: '2026-12-07',
        weekEndDate: '2026-12-13',
        timezone: 'Asia/Kolkata',
        daysWithData: 1,
        completeDays: 1,
        partialDays: 0,
        disabledDays: 0,
        missingDays: 6,
        hasSufficientTrendData: false,
        totalActiveMinutes: 45,
        averageDailyActiveMinutes: 45,
        learningMinutes: 15,
        productiveMinutes: 30,
        entertainmentMinutes: 0,
        communicationMinutes: 0,
        neutralMinutes: 0,
        unknownMinutes: 0,
        goalCompletionRatePercent: 25,
        topApplications: [],
        topDomains: [],
        dailyBreakdown: [],
        previousWeekActiveMinutesDelta: null,
        previousWeekLearningMinutesDelta: null,
      },
      aiSummary: null,
      aiInsights: null,
      generatedAt: '2026-12-09T16:30:00.000Z',
    }),
    getWeeklyReports: vi.fn().mockResolvedValue([]),
    updateRecommendationStatus: vi.fn().mockResolvedValue({
      id: 'rec-1',
      reportId: 'drep-1',
      title: 'Finish System Design session',
      description: '45 minutes remain toward daily target.',
      action: 'Plan one focused 15-minute session tomorrow morning.',
      status: 'accepted' as const,
      createdAt: '2026-12-09T16:30:00.000Z',
      updatedAt: '2026-12-09T16:30:00.000Z',
    }),
    getAiSettings: vi.fn().mockResolvedValue({
      id: 1,
      provider: 'none' as const,
      model: 'gpt-4o-mini',
      enabled: false,
      consentGiven: false,
      consentUpdatedAt: null,
      hasApiKey: false,
      createdAt: '2026-12-09T08:00:00.000Z',
      updatedAt: '2026-12-09T08:00:00.000Z',
    }),
    updateAiSettings: vi.fn().mockResolvedValue({
      id: 1,
      provider: 'none' as const,
      model: 'gpt-4o-mini',
      enabled: false,
      consentGiven: true,
      consentUpdatedAt: '2026-12-09T16:30:00.000Z',
      hasApiKey: false,
      createdAt: '2026-12-09T08:00:00.000Z',
      updatedAt: '2026-12-09T16:30:00.000Z',
    }),
    setAiApiKey: vi.fn().mockResolvedValue({
      id: 1,
      provider: 'openai' as const,
      model: 'gpt-4o-mini',
      enabled: true,
      consentGiven: true,
      consentUpdatedAt: '2026-12-09T16:30:00.000Z',
      hasApiKey: true,
      createdAt: '2026-12-09T08:00:00.000Z',
      updatedAt: '2026-12-09T16:30:00.000Z',
    }),
    clearAiApiKey: vi.fn().mockResolvedValue({
      id: 1,
      provider: 'none' as const,
      model: 'gpt-4o-mini',
      enabled: false,
      consentGiven: false,
      consentUpdatedAt: null,
      hasApiKey: false,
      createdAt: '2026-12-09T08:00:00.000Z',
      updatedAt: '2026-12-09T16:30:00.000Z',
    }),
    deleteAiReports: vi.fn().mockResolvedValue({ clearedCount: 1 }),
    updateReviewTime: vi.fn().mockResolvedValue(activityData),
    actOnNotification: vi.fn().mockResolvedValue(snapshot),
    dismissCatNotification: vi.fn().mockResolvedValue(snapshot),
    triggerCatNotification: vi.fn().mockResolvedValue(null),
    updateCatSoundSettings: vi.fn().mockResolvedValue(activityData),
    testCatVoice: vi.fn().mockResolvedValue(undefined),
    testNotificationSound: vi.fn().mockResolvedValue(undefined),
    reportCatTalkingState: vi.fn().mockResolvedValue(undefined),
    speakOfflineFallback: vi.fn().mockResolvedValue(true),
    stopOfflineSpeech: vi.fn().mockResolvedValue(undefined),
    notifyPetReady: vi.fn().mockResolvedValue(undefined),
    catInteracted: vi.fn().mockResolvedValue(snapshot),
    previewStartupGreeting: vi.fn().mockResolvedValue(null),
    auditionCatVoice: vi.fn().mockResolvedValue(undefined),
    getTrackingDiagnostics: vi.fn().mockResolvedValue(null),
    updateMonitorSettings: vi.fn().mockResolvedValue(activityData),
    openPetContextMenu: vi.fn().mockResolvedValue(undefined),
    onAppStateChanged: vi.fn(() => () => {}),
    onDashboardNavigate: vi.fn(() => () => {}),
    onInvitationTriggered: vi.fn(() => () => {}),
    onActivityDataUpdated: vi.fn(() => () => {}),
    onDailyReportUpdated: vi.fn(() => () => {}),
    onCatAudioCommand: vi.fn(() => () => {}),
    onCatSpeechEvent: vi.fn(() => () => {}),
  };
}

describe('COMPANION Phase 1 Dashboard UI & Real Activity Integration', () => {
  it('renders real SQLite activity data across Overview, Activity, Applications, Insights, and Settings with no demo leakage', async () => {
    const mockApi = createMockCompanionApi();
    window.companionApi = mockApi;

    render(<DashboardApp />);
    await waitFor(() => {
      expect(mockApi.getAppState).toHaveBeenCalled();
      expect(mockApi.getActivityData).toHaveBeenCalled();
    });

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getAllByText(/Monitoring: Active/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText('45m').length).toBeGreaterThan(0);
    expect(screen.queryByText(/DEMO DATA/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument();
    expect(screen.getByText('Code.exe · PID 1234 · Started', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Chrome / github.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Websites' }));
    expect(screen.getByRole('heading', { name: 'Websites' })).toBeInTheDocument();
    expect(screen.getAllByText('github.com').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Applications' }));
    expect(screen.getByRole('heading', { name: 'Applications' })).toBeInTheDocument();
    expect(screen.getByText('Visual Studio Code')).toBeInTheDocument();
    expect(screen.getByText('Google Chrome')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Domain Breakdown/i }));
    expect(screen.getByText('github.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Daily Review' }));
    expect(screen.getByRole('heading', { name: 'Daily Review' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Focused Coding & Docs')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Accept/i }));
    expect(mockApi.updateRecommendationStatus).toHaveBeenCalledWith('rec-1', 'accepted');

    fireEvent.click(screen.getByRole('button', { name: 'Insights' }));
    expect(screen.getByRole('heading', { name: 'Insights' })).toBeInTheDocument();
    expect(screen.getByText(/Personal Intelligence & Trends/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(
      screen.getByLabelText('Enable local Windows activity tracking')
    ).toBeChecked();
    expect(
      screen.getByLabelText('Enable Chrome active-tab domain tracking')
    ).toBeChecked();
    expect(
      screen.getByLabelText(/I consent to sharing aggregated summaries/i)
    ).not.toBeChecked();
    fireEvent.click(
      screen.getByLabelText(/I consent to sharing aggregated summaries/i)
    );
    expect(mockApi.updateAiSettings).toHaveBeenCalledWith({ consentGiven: true });

    fireEvent.click(screen.getByLabelText('Enable Chrome active-tab domain tracking'));
    expect(mockApi.setBrowserTrackingEnabled).toHaveBeenCalledWith(false);

    fireEvent.change(screen.getByLabelText('Idle detection threshold'), {
      target: { value: '120' },
    });
    expect(mockApi.updateMonitorSettings).toHaveBeenCalledWith({
      idleThresholdSeconds: 120,
    });

    // Cat & Sounds settings controls
    expect(screen.getByText('Cat & Sounds')).toBeInTheDocument();
    expect(screen.getByLabelText('Enable Cat voice')).toBeChecked();
    expect(screen.getByLabelText('Enable sound effects')).toBeChecked();
    expect(screen.getByLabelText('Startup greeting')).toBeChecked();
    fireEvent.click(screen.getByLabelText('Mute all audio'));
    expect(mockApi.updateCatSoundSettings).toHaveBeenCalledWith({ muteAll: true });
    fireEvent.change(screen.getByLabelText('Greeting cooldown'), {
      target: { value: '60' },
    });
    expect(mockApi.updateCatSoundSettings).toHaveBeenCalledWith({
      greetingCooldownMinutes: 60,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Test voice' }));
    expect(mockApi.testCatVoice).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Audition voice' }));
    expect(mockApi.auditionCatVoice).toHaveBeenCalledWith('af_heart', 1.0);
    fireEvent.change(screen.getByLabelText('Cat voice personality'), {
      target: { value: 'af_bella' },
    });
    expect(mockApi.updateCatSoundSettings).toHaveBeenCalledWith({
      voiceId: 'af_bella',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview Cat greeting' }));
    expect(mockApi.previewStartupGreeting).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Test notification sound' }));
    expect(mockApi.testNotificationSound).toHaveBeenCalledWith('notification_chime');
  }, 30000);

  it('handles loading, empty, paused, unavailable, and database error UX states cleanly', async () => {
    // Unavailable state (no bridge)
    window.companionApi = undefined;
    const { unmount } = render(<DashboardApp />);
    expect(
      screen.getByText(/Native desktop monitor bridge is unavailable/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No application activity recorded yet/i)
    ).toBeInTheDocument();
    unmount();

    // Paused state & resume control
    const pausedData = createMockActivityData({
      monitoringStatus: 'paused',
      petMood: 'resting',
      applications: [],
      recentSessions: [],
    });
    const pausedApi = createMockCompanionApi(pausedData);
    window.companionApi = pausedApi;
    const pausedRender = render(<DashboardApp />);
    await waitFor(() => {
      expect(pausedApi.getAppState).toHaveBeenCalled();
      expect(pausedApi.getActivityData).toHaveBeenCalled();
    });
    expect(screen.getByText(/Tracking is currently/i)).toBeInTheDocument();
    const resumeButtons = screen.getAllByRole('button', {
      name: /Resume Tracking/i,
    });
    fireEvent.click(resumeButtons[0]!);
    expect(pausedApi.resumeTracking).toHaveBeenCalledTimes(1);
    pausedRender.unmount();

    // Database error state
    const dbErrData = createMockActivityData({
      monitoringStatus: 'error',
      databaseError: 'SQLite disk read error',
    });
    const dbErrApi = createMockCompanionApi(dbErrData);
    window.companionApi = dbErrApi;
    render(<DashboardApp />);
    await waitFor(() => {
      expect(dbErrApi.getAppState).toHaveBeenCalled();
      expect(dbErrApi.getActivityData).toHaveBeenCalled();
    });
    expect(screen.getByRole('alert')).toHaveTextContent('SQLite disk read error');
  });

  it('supports in-memory Goal CRUD interactions when bridge is absent', async () => {
    window.companionApi = undefined;
    render(<DashboardApp initialSection="goals" />);

    fireEvent.click(screen.getByRole('button', { name: /New Goal/i }));
    fireEvent.change(screen.getByLabelText(/Goal Title/i), {
      target: { value: 'Practice TypeScript Generics' },
    });
    fireEvent.change(screen.getByLabelText(/Target Minutes/i), {
      target: { value: '90' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Goal' }));

    await waitFor(() => {
      expect(screen.getByText('Practice TypeScript Generics')).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Edit goal Practice TypeScript Generics' })
    );
    const editForm = screen.getByRole('form', {
      name: 'Edit goal Practice TypeScript Generics',
    });
    fireEvent.change(within(editForm).getByLabelText('Title'), {
      target: { value: 'Master TypeScript Generics' },
    });
    fireEvent.click(within(editForm).getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => {
      expect(screen.getByText('Master TypeScript Generics')).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete goal Master TypeScript Generics' })
    );
    await waitFor(() => {
      expect(
        screen.queryByText('Master TypeScript Generics')
      ).not.toBeInTheDocument();
    });
  });

  it('renders all 6 pet states and supports click, drag, and context menu on FloatingPetView', async () => {
    const moods: PetMood[] = [
      'happy',
      'curious',
      'celebrating',
      'sleeping',
      'concerned',
      'resting',
    ];
    for (const mood of moods) {
      const { unmount } = render(<OrangeCatSvg mood={mood} />);
      expect(
        screen.getByRole('img', { name: `Orange companion cat looking ${mood}` })
      ).toBeInTheDocument();
      unmount();
    }

    const mockApi = createMockCompanionApi();
    window.companionApi = mockApi;

    render(<FloatingPetView />);
    await waitFor(() => expect(mockApi.getAppState).toHaveBeenCalledTimes(1));

    const hitbox = screen.getByRole('button', {
      name: /COMPANION desktop pet/i,
    });
    hitbox.setPointerCapture = vi.fn();
    hitbox.hasPointerCapture = vi.fn(() => true);
    hitbox.releasePointerCapture = vi.fn();

    // Click (< 5px movement) opens dashboard
    fireEvent.pointerDown(hitbox, {
      button: 0,
      pointerId: 1,
      screenX: 500,
      screenY: 500,
    });
    fireEvent.pointerUp(hitbox, {
      button: 0,
      pointerId: 1,
      screenX: 501,
      screenY: 501,
    });
    expect(mockApi.catInteracted).toHaveBeenCalledTimes(1);

    // Drag (>= 5px movement) moves window without re-triggering click interaction
    fireEvent.pointerDown(hitbox, {
      button: 0,
      pointerId: 2,
      screenX: 500,
      screenY: 500,
    });
    fireEvent.pointerMove(hitbox, {
      pointerId: 2,
      screenX: 530,
      screenY: 520,
    });
    fireEvent.pointerUp(hitbox, {
      button: 0,
      pointerId: 2,
      screenX: 530,
      screenY: 520,
    });
    expect(mockApi.movePetBy).toHaveBeenCalledWith({ deltaX: 30, deltaY: 20 });
    expect(mockApi.catInteracted).toHaveBeenCalledTimes(1);

    // Right-click opens pet context menu
    fireEvent.contextMenu(hitbox);
    expect(mockApi.openPetContextMenu).toHaveBeenCalledTimes(1);
  });
});

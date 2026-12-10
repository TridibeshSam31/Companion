import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_CAT_SOUND_SETTINGS,
  type ActivityCategory,
  type ActivityDashboardData,
  type ActivityFilterOptions,
  type AiSettings,
  type AiSettingsUpdateInput,
  type AppReleaseMetadata,
  type AppUpdateStatus,
  type CatNotification,
  type CatNotificationType,
  type CatSoundEffect,
  type CatSoundSettings,
  type CatVoiceId,
  type CompanionAppStateSnapshot,
  type DailyReport,
  type DemoSettings,
  type InsightsTrendFilter,
  type NavSection,
  type NotificationInvitationState,
  type OnboardingCompletionInput,
  type PersistedGoalItem,
  type PetMood,
  type RecommendationStatus,
  type SpeechDiagnosticsSnapshot,
  type TrackingDiagnosticsSnapshot,
  type WeeklyReport,
} from '@shared/types';
import type {
  CatSoundSettingsUpdate,
  ClassificationUpdateInput,
  DomainRuleInput,
  GoalCreateInput,
  GoalMappingsUpdateInput,
  GoalUpdateInput,
  MonitorSettingsUpdate,
} from '@shared/ipc';
import {
  INITIAL_DEMO_SETTINGS,
  INITIAL_NOTIFICATION_INVITATION,
} from '@renderer/mock-data/demo-data';

function createEmptyActivityData(
  status: ActivityDashboardData['monitoringStatus'] = 'unavailable'
): ActivityDashboardData {
  const nowIso = new Date().toISOString();
  return {
    monitoringStatus: status,
    monitoringError:
      status === 'unavailable'
        ? 'Native desktop monitor bridge is unavailable outside Electron.'
        : null,
    databaseError: null,
    browserTrackingEnabled: status !== 'unavailable',
    browserConnectionStatus: status === 'unavailable' ? 'unavailable' : 'disconnected',
    nativeHostManifestRegistered: false,
    currentApplication: null,
    activeBrowserDomain: null,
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
    recentSessions: [],
    browserSessionsByParent: {},
    domainRules: [],
    classifications: [],
    goals: [],
    excludedDomains: [],
    settings: {
      id: 1,
      trackingEnabled: status !== 'unavailable',
      browserTrackingEnabled: status !== 'unavailable',
      idleThresholdSeconds: 60,
      pollingIntervalMs: 1000,
      petVisible: true,
      petX: null,
      petY: null,
      reviewTimeLocal: '22:00',
      lastDismissedReviewDate: null,
      ...DEFAULT_CAT_SOUND_SETTINGS,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    petMood: status === 'unavailable' ? 'concerned' : 'resting',
  };
}

export interface CompanionContextValue {
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  goals: PersistedGoalItem[];
  addGoal: (input: GoalCreateInput) => Promise<void>;
  updateGoal: (input: GoalUpdateInput) => Promise<void>;
  deleteGoal: (goalId: string) => Promise<void>;
  toggleGoalCompleted: (goalId: string) => Promise<void>;
  setGoalMappings: (input: GoalMappingsUpdateInput) => Promise<void>;
  settings: DemoSettings;
  updateSettings: (updates: Partial<DemoSettings>) => void;
  setPetVisible: (visible: boolean) => void;
  petMood: PetMood;
  setPetMood: (mood: PetMood) => void;
  invitation: NotificationInvitationState;
  acceptInvitation: () => void;
  dismissInvitation: () => void;
  triggerDemoInvitation: () => void;
  // Phase 1 & 2 real SQLite + monitoring state
  activityData: ActivityDashboardData;
  activityFilters: ActivityFilterOptions;
  setActivityFilters: (filters: ActivityFilterOptions) => void;
  isLoadingActivity: boolean;
  refreshActivityData: () => Promise<void>;
  pauseTracking: () => Promise<void>;
  resumeTracking: () => Promise<void>;
  setTrackingEnabled: (enabled: boolean) => Promise<void>;
  updateMonitorSettings: (update: MonitorSettingsUpdate) => Promise<void>;
  setBrowserTrackingEnabled: (enabled: boolean) => Promise<void>;
  clearBrowserHistory: () => Promise<void>;
  setClassification: (input: ClassificationUpdateInput) => Promise<void>;
  resetClassification: (
    targetType: 'domain' | 'application',
    targetIdentifier: string
  ) => Promise<void>;
  upsertDomainRule: (rule: DomainRuleInput) => Promise<void>;
  deleteDomainRule: (domainPattern: string) => Promise<void>;
  registerNativeHost: (
    extensionId: string
  ) => Promise<{ ok: boolean; manifestPath: string; message: string }>;
  // Phase 3 intelligence & reports
  petMessage: string | null;
  pendingReviewDate: string | null;
  dailyReports: DailyReport[];
  currentDailyReport: DailyReport | null;
  weeklyReports: WeeklyReport[];
  aiSettings: AiSettings | null;
  isGeneratingReport: boolean;
  reportError: string | null;
  generateDailyReport: (
    reportDate?: string,
    options?: { forceRegenerate?: boolean }
  ) => Promise<DailyReport | null>;
  loadDailyReports: (filter?: InsightsTrendFilter) => Promise<void>;
  loadDailyReport: (reportDate: string) => Promise<void>;
  generateWeeklyReport: (weekStartDate?: string) => Promise<WeeklyReport | null>;
  updateRecommendationStatus: (
    recommendationId: string,
    status: RecommendationStatus
  ) => Promise<void>;
  updateAiSettings: (input: AiSettingsUpdateInput) => Promise<void>;
  setAiApiKey: (apiKey: string) => Promise<void>;
  clearAiApiKey: () => Promise<void>;
  deleteAiReports: () => Promise<number>;
  updateReviewTime: (reviewTimeLocal: string) => Promise<void>;
  // Cat notification & sound controls
  catSoundSettings: CatSoundSettings;
  voiceEngineActive: CompanionAppStateSnapshot['voiceEngineActive'];
  activeNotification: CatNotification | null;
  updateCatSoundSettings: (updates: CatSoundSettingsUpdate) => Promise<void>;
  testCatVoice: (text?: string) => Promise<void>;
  auditionCatVoice: (voiceId: CatVoiceId, voiceSpeed?: number) => Promise<void>;
  testNotificationSound: (effect?: CatSoundEffect) => Promise<void>;
  triggerCatNotification: (
    type: CatNotificationType,
    reportDate?: string
  ) => Promise<void>;
  previewStartupGreeting: () => Promise<void>;
  dismissCatNotification: (notificationId: string) => Promise<void>;
  actOnNotification: (notificationId: string, actionId: string) => Promise<void>;
  trackingDiagnostics: TrackingDiagnosticsSnapshot | null;
  refreshTrackingDiagnostics: () => Promise<void>;
  speechDiagnostics: SpeechDiagnosticsSnapshot | null;
  refreshSpeechDiagnostics: () => Promise<void>;
  // Phase 4 onboarding, release metadata, updates & diagnostics
  onboardingOpen: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  completeOnboarding: (input?: OnboardingCompletionInput) => Promise<void>;
  setCrashReportingOptIn: (optIn: boolean) => Promise<void>;
  releaseMetadata: AppReleaseMetadata | null;
  updateStatus: AppUpdateStatus | null;
  openExtensionFolder: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  checkForUpdates: () => Promise<AppUpdateStatus | null>;
  downloadUpdate: () => Promise<AppUpdateStatus | null>;
  installUpdate: () => Promise<{ ok: boolean; message: string }>;
  exportDiagnostics: () => Promise<{
    ok: boolean;
    filePath?: string;
    cancelled?: boolean;
    error?: string;
  }>;
}

const CompanionStateContext = createContext<CompanionContextValue | null>(null);

export interface CompanionStateProviderProps {
  children: React.ReactNode;
  initialSection?: NavSection;
}

export const CompanionStateProvider: React.FC<CompanionStateProviderProps> = ({
  children,
  initialSection = 'overview',
}) => {
  const [activeSection, setActiveSectionState] = useState<NavSection>(initialSection);
  const [settings, setSettings] = useState<DemoSettings>(() => ({
    ...INITIAL_DEMO_SETTINGS,
  }));
  const [petMood, setPetMoodState] = useState<PetMood>('resting');
  const [petMessage, setPetMessage] = useState<string | null>(null);
  const [pendingReviewDate, setPendingReviewDate] = useState<string | null>(null);
  const [activeNotification, setActiveNotification] = useState<CatNotification | null>(null);
  const [snapshotSoundSettings, setSnapshotSoundSettings] =
    useState<CatSoundSettings | null>(null);
  const [voiceEngineActive, setVoiceEngineActive] =
    useState<CompanionAppStateSnapshot['voiceEngineActive']>('warming');
  const [trackingDiagnostics, setTrackingDiagnostics] =
    useState<TrackingDiagnosticsSnapshot | null>(null);
  const [speechDiagnostics, setSpeechDiagnostics] =
    useState<SpeechDiagnosticsSnapshot | null>(null);
  const [onboardingManualOpen, setOnboardingManualOpen] = useState(false);
  const activityMutationEpochRef = useRef(0);
  const [releaseMetadata, setReleaseMetadata] =
    useState<AppReleaseMetadata | null>(null);
  const [updateStatus, setUpdateStatus] = useState<AppUpdateStatus | null>(null);
  const [dailyReports, setDailyReports] = useState<DailyReport[]>([]);
  const [currentDailyReport, setCurrentDailyReport] = useState<DailyReport | null>(null);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([]);
  const [aiSettings, setAiSettings] = useState<AiSettings | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<NotificationInvitationState>(() => ({
    ...INITIAL_NOTIFICATION_INVITATION,
  }));
  const [activityFilters, setActivityFiltersState] = useState<ActivityFilterOptions>({
    datePreset: 'today',
  });

  const [activityData, setActivityData] = useState<ActivityDashboardData>(() =>
    createEmptyActivityData(
      typeof window !== 'undefined' && window.companionApi ? 'starting' : 'unavailable'
    )
  );
  const [isLoadingActivity, setIsLoadingActivity] = useState<boolean>(
    () => Boolean(typeof window !== 'undefined' && window.companionApi)
  );

  const applyElectronSnapshot = useCallback((snapshot: CompanionAppStateSnapshot) => {
    setSettings((prev) => ({
      ...prev,
      petVisible: snapshot.petVisible,
    }));
    setPetMoodState(snapshot.petMood);
    setPetMessage(snapshot.petMessage ?? null);
    setPendingReviewDate(snapshot.pendingReviewDate ?? null);
    setActiveNotification(snapshot.activeNotification ?? null);
    if (snapshot.soundSettings) {
      setSnapshotSoundSettings(snapshot.soundSettings);
    }
    if (snapshot.voiceEngineActive) {
      setVoiceEngineActive(snapshot.voiceEngineActive);
    }
    setInvitation((prev) => ({
      ...prev,
      dismissedForSession: snapshot.invitationDismissed,
      visible: !snapshot.invitationDismissed,
    }));
    setActivityData((prev) => ({
      ...prev,
      monitoringStatus: snapshot.monitoringStatus,
      monitoringError: snapshot.monitoringError,
      browserTrackingEnabled: snapshot.browserTrackingEnabled,
      browserConnectionStatus: snapshot.browserConnectionStatus,
      petMood: snapshot.petMood,
    }));
  }, []);

  const refreshActivityData = useCallback(async () => {
    const api = window.companionApi;
    if (!api) {
      setIsLoadingActivity(false);
      return;
    }
    const reqEpoch = activityMutationEpochRef.current;
    try {
      const data = await api.getActivityData(activityFilters);
      if (reqEpoch !== activityMutationEpochRef.current) {
        return;
      }
      setActivityData(data);
      setPetMoodState(data.petMood);
    } catch (error) {
      setActivityData((prev) => ({
        ...prev,
        monitoringStatus: 'error',
        databaseError:
          error instanceof Error ? error.message : 'Failed to load activity data',
      }));
    } finally {
      setIsLoadingActivity(false);
    }
  }, [activityFilters]);

  useEffect(() => {
    const api = window.companionApi;
    if (!api) {
      setIsLoadingActivity(false);
      return;
    }

    let cancelled = false;
    void api.getAppState().then((snapshot) => {
      if (!cancelled) {
        applyElectronSnapshot(snapshot);
      }
    });

    const initialFetchEpoch = activityMutationEpochRef.current;
    void api
      .getActivityData(activityFilters)
      .then((data) => {
        if (!cancelled && initialFetchEpoch === activityMutationEpochRef.current) {
          setActivityData(data);
          setPetMoodState(data.petMood);
          setIsLoadingActivity(false);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setActivityData((prev) => ({
            ...prev,
            monitoringStatus: 'error',
            databaseError:
              error instanceof Error ? error.message : 'Failed to load SQLite data',
          }));
          setIsLoadingActivity(false);
        }
      });

    const unsubState = api.onAppStateChanged((snapshot) => {
      applyElectronSnapshot(snapshot);
    });

    const unsubNav = api.onDashboardNavigate((section) => {
      setActiveSectionState(section);
    });

    const unsubInvite = api.onInvitationTriggered(() => {
      setInvitation((prev) => ({
        ...prev,
        visible: true,
        dismissedForSession: false,
      }));
    });

    const unsubActivity = api.onActivityDataUpdated((data) => {
      if (activityFilters.datePreset === 'today' && !activityFilters.category && !activityFilters.domain && !activityFilters.applicationId) {
        setActivityData(data);
        setPetMoodState(data.petMood);
        setIsLoadingActivity(false);
      } else {
        void refreshActivityData();
      }
    });

    const unsubReport = api.onDailyReportUpdated?.((report) => {
      setCurrentDailyReport(report);
      setDailyReports((prev) => {
        const filtered = prev.filter((r) => r.reportDate !== report.reportDate);
        return [report, ...filtered].sort((a, b) =>
          b.reportDate.localeCompare(a.reportDate)
        );
      });
    });

    void api.getDailyReports?.(30).then((reports) => {
      if (!cancelled && Array.isArray(reports)) {
        setDailyReports(reports);
        if (reports[0]) {
          setCurrentDailyReport(reports[0]);
        }
      }
    }).catch(() => {});

    void api.getWeeklyReports?.(12).then((weeks) => {
      if (!cancelled && Array.isArray(weeks)) {
        setWeeklyReports(weeks);
      }
    }).catch(() => {});

    void api.getAiSettings?.().then((ai) => {
      if (!cancelled && ai) {
        setAiSettings(ai);
      }
    }).catch(() => {});

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void refreshActivityData();
      }
    }, 5000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshActivityData();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    void api.getTrackingDiagnostics?.().then((diag) => {
      if (!cancelled && diag) {
        setTrackingDiagnostics(diag);
      }
    }).catch(() => {});

    void api.getSpeechDiagnostics?.().then((diag) => {
      if (!cancelled && diag) {
        setSpeechDiagnostics(diag);
      }
    }).catch(() => {});

    void api.getReleaseMetadata?.().then((meta) => {
      if (!cancelled && meta) {
        setReleaseMetadata(meta);
      }
    }).catch(() => {});

    void api.getUpdateStatus?.().then((st) => {
      if (!cancelled && st) {
        setUpdateStatus(st);
      }
    }).catch(() => {});

    const unsubUpdate = api.onUpdateStatusChanged?.((st) => {
      if (!cancelled) {
        setUpdateStatus(st);
      }
    });

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      unsubState();
      unsubNav();
      unsubInvite();
      unsubActivity();
      unsubReport?.();
      unsubUpdate?.();
    };
  }, [activityFilters, applyElectronSnapshot, refreshActivityData]);

  const setActiveSection = useCallback((section: NavSection) => {
    setActiveSectionState(section);
  }, []);

  const setActivityFilters = useCallback((filters: ActivityFilterOptions) => {
    setActivityFiltersState(filters);
  }, []);

  const addGoal = useCallback(async (input: GoalCreateInput) => {
    const trimmedTitle = input.title.trim();
    if (!trimmedTitle) {
      return;
    }
    const api = window.companionApi;
    if (api) {
      const next = await api.createGoal({ ...input, title: trimmedTitle });
      setActivityData(next);
      return;
    }

    const now = new Date().toISOString();
    const localGoal: PersistedGoalItem = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: trimmedTitle,
      targetMinutes: Math.max(5, Math.min(720, Math.round(input.targetMinutes))),
      completed: false,
      category: input.category,
      notes: input.notes?.trim() || undefined,
      mappedApplications: input.mappedApplications ?? [],
      mappedDomains: input.mappedDomains ?? [],
      trackedSecondsToday: 0,
      createdAt: now,
      updatedAt: now,
    };
    setActivityData((prev) => ({
      ...prev,
      goals: [localGoal, ...prev.goals],
    }));
  }, []);

  const updateGoal = useCallback(async (input: GoalUpdateInput) => {
    const api = window.companionApi;
    if (api) {
      const next = await api.updateGoal(input);
      setActivityData(next);
      return;
    }
    setActivityData((prev) => ({
      ...prev,
      goals: prev.goals.map((goal) =>
        goal.id === input.id
          ? {
              ...goal,
              ...input,
              title: input.title !== undefined ? input.title.trim() || goal.title : goal.title,
              updatedAt: new Date().toISOString(),
            }
          : goal
      ),
    }));
  }, []);

  const deleteGoal = useCallback(async (goalId: string) => {
    const api = window.companionApi;
    if (api) {
      const next = await api.deleteGoal(goalId);
      setActivityData(next);
      return;
    }
    setActivityData((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
  }, []);

  const toggleGoalCompleted = useCallback(
    async (goalId: string) => {
      const goal = activityData.goals.find((g) => g.id === goalId);
      if (!goal) {
        return;
      }
      await updateGoal({ id: goalId, completed: !goal.completed });
    },
    [activityData.goals, updateGoal]
  );

  const setGoalMappings = useCallback(async (input: GoalMappingsUpdateInput) => {
    const api = window.companionApi;
    if (api) {
      const next = await api.setGoalMappings(input);
      setActivityData(next);
      return;
    }
    setActivityData((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === input.goalId
          ? {
              ...g,
              mappedApplications: [...input.mappedApplications],
              mappedDomains: [...input.mappedDomains],
            }
          : g
      ),
    }));
  }, []);

  const updateSettings = useCallback((updates: Partial<DemoSettings>) => {
    setSettings((prev) => ({ ...prev, ...updates }));
  }, []);

  const setPetVisible = useCallback((visible: boolean) => {
    setSettings((prev) => ({ ...prev, petVisible: visible }));
    void window.companionApi?.setPetVisible(visible);
  }, []);

  const setPetMood = useCallback((mood: PetMood) => {
    setPetMoodState(mood);
    void window.companionApi?.setPetMood(mood);
  }, []);

  const acceptInvitation = useCallback(() => {
    setActiveSectionState('review');
    setPetMoodState('happy');
    setInvitation((prev) => ({
      ...prev,
      visible: false,
      dismissedForSession: true,
    }));
    void window.companionApi?.acceptInvitation();
  }, []);

  const dismissInvitation = useCallback(() => {
    setInvitation((prev) => ({
      ...prev,
      visible: false,
      dismissedForSession: true,
    }));
    void window.companionApi?.dismissInvitation();
  }, []);

  const triggerDemoInvitation = useCallback(() => {
    setInvitation((prev) => ({
      ...prev,
      visible: true,
      dismissedForSession: false,
    }));
    setPetMoodState('curious');
    void window.companionApi?.triggerDemoInvitation();
  }, []);

  const pauseTracking = useCallback(async () => {
    const api = window.companionApi;
    if (!api) {
      setActivityData((prev) => ({
        ...prev,
        monitoringStatus: 'paused',
        petMood: 'resting',
      }));
      setPetMoodState('resting');
      return;
    }
    const next = await api.pauseTracking();
    setActivityData(next);
    setPetMoodState(next.petMood);
  }, []);

  const resumeTracking = useCallback(async () => {
    const api = window.companionApi;
    if (!api) {
      return;
    }
    const next = await api.resumeTracking();
    setActivityData(next);
    setPetMoodState(next.petMood);
  }, []);

  const setTrackingEnabled = useCallback(async (enabled: boolean) => {
    const api = window.companionApi;
    if (!api) {
      setActivityData((prev) => ({
        ...prev,
        monitoringStatus: enabled ? 'unavailable' : 'paused',
        settings: { ...prev.settings, trackingEnabled: enabled },
      }));
      return;
    }
    const next = await api.setTrackingEnabled(enabled);
    setActivityData(next);
    setPetMoodState(next.petMood);
  }, []);

  const updateMonitorSettings = useCallback(
    async (update: MonitorSettingsUpdate) => {
      const api = window.companionApi;
      if (!api) {
        setActivityData((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            idleThresholdSeconds:
              update.idleThresholdSeconds ?? prev.settings.idleThresholdSeconds,
            pollingIntervalMs:
              update.pollingIntervalMs ?? prev.settings.pollingIntervalMs,
          },
        }));
        return;
      }
      const next = await api.updateMonitorSettings(update);
      setActivityData(next);
    },
    []
  );

  const setBrowserTrackingEnabled = useCallback(async (enabled: boolean) => {
    const api = window.companionApi;
    if (!api) {
      setActivityData((prev) => ({
        ...prev,
        browserTrackingEnabled: enabled,
        settings: { ...prev.settings, browserTrackingEnabled: enabled },
      }));
      return;
    }
    const next = await api.setBrowserTrackingEnabled(enabled);
    setActivityData(next);
  }, []);

  const clearBrowserHistory = useCallback(async () => {
    const api = window.companionApi;
    if (!api) {
      setActivityData((prev) => ({
        ...prev,
        websites: [],
        browserSessionsByParent: {},
        todaySummary: { ...prev.todaySummary, browserActiveSeconds: 0 },
      }));
      return;
    }
    const next = await api.clearBrowserHistory();
    setActivityData(next);
  }, []);

  const setClassification = useCallback(async (input: ClassificationUpdateInput) => {
    const api = window.companionApi;
    if (!api) {
      setActivityData((prev) => ({
        ...prev,
        websites:
          input.targetType === 'domain'
            ? prev.websites.map((w) =>
                w.domain === input.targetIdentifier
                  ? { ...w, category: input.category, classificationSource: 'user_override' }
                  : w
              )
            : prev.websites,
        applications:
          input.targetType === 'application'
            ? prev.applications.map((a) =>
                a.id === input.targetIdentifier
                  ? { ...a, category: input.category, classificationSource: 'user_override' }
                  : a
              )
            : prev.applications,
      }));
      return;
    }
    const next = await api.setClassification(input);
    setActivityData(next);
  }, []);

  const resetClassification = useCallback(
    async (targetType: 'domain' | 'application', targetIdentifier: string) => {
      const api = window.companionApi;
      if (!api) {
        return;
      }
      const next = await api.resetClassification(targetType, targetIdentifier);
      setActivityData(next);
    },
    []
  );

  const upsertDomainRule = useCallback(async (rule: DomainRuleInput) => {
    const api = window.companionApi;
    if (!api) {
      const now = new Date().toISOString();
      setActivityData((prev) => ({
        ...prev,
        domainRules: [
          ...prev.domainRules.filter((r) => r.domainPattern !== rule.domainPattern),
          {
            id: `rule-${Date.now()}`,
            domainPattern: rule.domainPattern,
            displayName: rule.displayName ?? rule.domainPattern,
            category: rule.category,
            isEnabled: rule.isEnabled,
            createdAt: now,
            updatedAt: now,
          },
        ],
      }));
      return;
    }
    const next = await api.upsertDomainRule(rule);
    setActivityData(next);
  }, []);

  const deleteDomainRule = useCallback(async (domainPattern: string) => {
    const api = window.companionApi;
    if (!api) {
      setActivityData((prev) => ({
        ...prev,
        domainRules: prev.domainRules.filter((r) => r.domainPattern !== domainPattern),
      }));
      return;
    }
    const next = await api.deleteDomainRule(domainPattern);
    setActivityData(next);
  }, []);

  const registerNativeHost = useCallback(async (extensionId: string) => {
    const api = window.companionApi;
    if (!api) {
      return {
        ok: false,
        manifestPath: '',
        message: 'Native host registration requires running inside Electron on Windows.',
      };
    }
    return api.registerNativeHost(extensionId);
  }, []);

  const loadDailyReports = useCallback(async (filter?: InsightsTrendFilter) => {
    const api = window.companionApi;
    if (!api?.getDailyReports) return;
    const reports = await api.getDailyReports(60, filter);
    setDailyReports(reports);
  }, []);

  const loadDailyReport = useCallback(async (reportDate: string) => {
    const api = window.companionApi;
    if (!api?.getDailyReport) return;
    const found = await api.getDailyReport(reportDate);
    setCurrentDailyReport(found);
  }, []);

  const generateDailyReport = useCallback(
    async (reportDate?: string, options?: { forceRegenerate?: boolean }) => {
      const api = window.companionApi;
      if (!api?.generateDailyReport) return null;
      setIsGeneratingReport(true);
      setReportError(null);
      try {
        const rep = await api.generateDailyReport(reportDate, options);
        setCurrentDailyReport(rep);
        setDailyReports((prev) => {
          const filtered = prev.filter((r) => r.reportDate !== rep.reportDate);
          return [rep, ...filtered].sort((a, b) =>
            b.reportDate.localeCompare(a.reportDate)
          );
        });
        return rep;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to generate daily report';
        setReportError(msg);
        return null;
      } finally {
        setIsGeneratingReport(false);
      }
    },
    []
  );

  const generateWeeklyReport = useCallback(async (weekStartDate?: string) => {
    const api = window.companionApi;
    if (!api?.generateWeeklyReport) return null;
    setIsGeneratingReport(true);
    setReportError(null);
    try {
      const week = await api.generateWeeklyReport(weekStartDate);
      setWeeklyReports((prev) => {
        const filtered = prev.filter((w) => w.weekStartDate !== week.weekStartDate);
        return [week, ...filtered].sort((a, b) =>
          b.weekStartDate.localeCompare(a.weekStartDate)
        );
      });
      return week;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate weekly report';
      setReportError(msg);
      return null;
    } finally {
      setIsGeneratingReport(false);
    }
  }, []);

  const updateRecommendationStatus = useCallback(
    async (recommendationId: string, status: RecommendationStatus) => {
      const api = window.companionApi;
      if (!api?.updateRecommendationStatus) return;
      const updated = await api.updateRecommendationStatus(recommendationId, status);
      const patchList = (list: DailyReport['recommendations']) =>
        list.map((r) => (r.id === updated.id ? updated : r));
      setCurrentDailyReport((prev) =>
        prev ? { ...prev, recommendations: patchList(prev.recommendations) } : prev
      );
      setDailyReports((prev) =>
        prev.map((rep) => ({
          ...rep,
          recommendations: patchList(rep.recommendations),
        }))
      );
    },
    []
  );

  const updateAiSettings = useCallback(async (input: AiSettingsUpdateInput) => {
    const api = window.companionApi;
    if (!api?.updateAiSettings) return;
    const next = await api.updateAiSettings(input);
    setAiSettings(next);
  }, []);

  const setAiApiKey = useCallback(async (apiKey: string) => {
    const api = window.companionApi;
    if (!api?.setAiApiKey) return;
    const next = await api.setAiApiKey(apiKey);
    setAiSettings(next);
  }, []);

  const clearAiApiKey = useCallback(async () => {
    const api = window.companionApi;
    if (!api?.clearAiApiKey) return;
    const next = await api.clearAiApiKey();
    setAiSettings(next);
  }, []);

  const deleteAiReports = useCallback(async () => {
    const api = window.companionApi;
    if (!api?.deleteAiReports) return 0;
    const res = await api.deleteAiReports();
    const fresh = await api.getDailyReports?.(60);
    if (fresh) {
      setDailyReports(fresh);
      if (currentDailyReport) {
        setCurrentDailyReport(
          fresh.find((r) => r.reportDate === currentDailyReport.reportDate) ?? fresh[0] ?? null
        );
      }
    }
    const freshWeeks = await api.getWeeklyReports?.(12);
    if (freshWeeks) {
      setWeeklyReports(freshWeeks);
    }
    return res.clearedCount;
  }, [currentDailyReport]);

  const updateReviewTime = useCallback(async (reviewTimeLocal: string) => {
    const api = window.companionApi;
    if (!api?.updateReviewTime) return;
    const next = await api.updateReviewTime(reviewTimeLocal);
    setActivityData(next);
  }, []);

  const catSoundSettings = useMemo<CatSoundSettings>(() => {
    const s = activityData.settings;
    return {
      catVoiceEnabled:
        s.catVoiceEnabled ??
        snapshotSoundSettings?.catVoiceEnabled ??
        DEFAULT_CAT_SOUND_SETTINGS.catVoiceEnabled,
      soundEffectsEnabled:
        s.soundEffectsEnabled ??
        snapshotSoundSettings?.soundEffectsEnabled ??
        DEFAULT_CAT_SOUND_SETTINGS.soundEffectsEnabled,
      voiceVolume:
        s.voiceVolume ??
        snapshotSoundSettings?.voiceVolume ??
        DEFAULT_CAT_SOUND_SETTINGS.voiceVolume,
      soundEffectsVolume:
        s.soundEffectsVolume ??
        snapshotSoundSettings?.soundEffectsVolume ??
        DEFAULT_CAT_SOUND_SETTINGS.soundEffectsVolume,
      voiceId:
        s.voiceId ??
        snapshotSoundSettings?.voiceId ??
        DEFAULT_CAT_SOUND_SETTINGS.voiceId,
      voiceSpeed:
        s.voiceSpeed ??
        snapshotSoundSettings?.voiceSpeed ??
        DEFAULT_CAT_SOUND_SETTINGS.voiceSpeed,
      muteAll:
        s.muteAll ??
        snapshotSoundSettings?.muteAll ??
        DEFAULT_CAT_SOUND_SETTINGS.muteAll,
      startupGreetingEnabled:
        s.startupGreetingEnabled ??
        snapshotSoundSettings?.startupGreetingEnabled ??
        DEFAULT_CAT_SOUND_SETTINGS.startupGreetingEnabled,
      returnGreetingEnabled:
        s.returnGreetingEnabled ??
        snapshotSoundSettings?.returnGreetingEnabled ??
        DEFAULT_CAT_SOUND_SETTINGS.returnGreetingEnabled,
      greetingCooldownMinutes:
        s.greetingCooldownMinutes ??
        snapshotSoundSettings?.greetingCooldownMinutes ??
        DEFAULT_CAT_SOUND_SETTINGS.greetingCooldownMinutes,
      responseCooldownSeconds:
        s.responseCooldownSeconds ??
        snapshotSoundSettings?.responseCooldownSeconds ??
        DEFAULT_CAT_SOUND_SETTINGS.responseCooldownSeconds,
      inactivityReturnMinutes:
        s.inactivityReturnMinutes ??
        snapshotSoundSettings?.inactivityReturnMinutes ??
        DEFAULT_CAT_SOUND_SETTINGS.inactivityReturnMinutes,
      notificationDurationSeconds:
        s.notificationDurationSeconds ??
        snapshotSoundSettings?.notificationDurationSeconds ??
        DEFAULT_CAT_SOUND_SETTINGS.notificationDurationSeconds,
      quietHoursEnabled:
        s.quietHoursEnabled ??
        snapshotSoundSettings?.quietHoursEnabled ??
        DEFAULT_CAT_SOUND_SETTINGS.quietHoursEnabled,
      quietHoursStart:
        s.quietHoursStart ??
        snapshotSoundSettings?.quietHoursStart ??
        DEFAULT_CAT_SOUND_SETTINGS.quietHoursStart,
      quietHoursEnd:
        s.quietHoursEnd ??
        snapshotSoundSettings?.quietHoursEnd ??
        DEFAULT_CAT_SOUND_SETTINGS.quietHoursEnd,
    };
  }, [activityData.settings, snapshotSoundSettings]);

  const updateCatSoundSettings = useCallback(
    async (updates: CatSoundSettingsUpdate) => {
      const api = window.companionApi;
      setSnapshotSoundSettings((prev) => ({
        ...(prev ?? DEFAULT_CAT_SOUND_SETTINGS),
        ...updates,
      }));
      setActivityData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...updates,
        },
      }));
      if (!api?.updateCatSoundSettings) return;
      const next = await api.updateCatSoundSettings(updates);
      setActivityData(next);
    },
    []
  );

  const testCatVoice = useCallback(async (text?: string) => {
    await window.companionApi?.testCatVoice?.(text);
  }, []);

  const auditionCatVoice = useCallback(
    async (voiceId: CatVoiceId, voiceSpeed?: number) => {
      await window.companionApi?.auditionCatVoice?.(voiceId, voiceSpeed);
    },
    []
  );

  const refreshTrackingDiagnostics = useCallback(async () => {
    const diag = await window.companionApi?.getTrackingDiagnostics?.();
    if (diag) {
      setTrackingDiagnostics(diag);
    }
  }, []);

  const refreshSpeechDiagnostics = useCallback(async () => {
    const diag = await window.companionApi?.getSpeechDiagnostics?.();
    if (diag) {
      setSpeechDiagnostics(diag);
    }
  }, []);

  const onboardingOpen =
    onboardingManualOpen ||
    (Boolean(typeof window !== 'undefined' && window.companionApi) &&
      !isLoadingActivity &&
      activityData.settings.onboardingCompleted === false);

  const openOnboarding = useCallback(() => {
    setOnboardingManualOpen(true);
  }, []);

  const closeOnboarding = useCallback(() => {
    setOnboardingManualOpen(false);
  }, []);

  const completeOnboarding = useCallback(async (input?: OnboardingCompletionInput) => {
    setOnboardingManualOpen(false);
    activityMutationEpochRef.current += 1;
    const api = window.companionApi;
    if (!api?.completeOnboarding) {
      setActivityData((prev) => ({
        ...prev,
        settings: { ...prev.settings, onboardingCompleted: true },
      }));
      return;
    }
    const next = await api.completeOnboarding(input);
    activityMutationEpochRef.current += 1;
    setActivityData(next);
  }, []);

  const setCrashReportingOptIn = useCallback(async (optIn: boolean) => {
    activityMutationEpochRef.current += 1;
    const api = window.companionApi;
    if (!api?.setCrashReportingOptIn) {
      return;
    }
    const next = await api.setCrashReportingOptIn(optIn);
    activityMutationEpochRef.current += 1;
    setActivityData(next);
  }, []);

  const openExtensionFolder = useCallback(async () => {
    const api = window.companionApi;
    if (!api?.openExtensionFolder) {
      return { ok: false, error: 'Desktop bridge unavailable.' };
    }
    return api.openExtensionFolder();
  }, []);

  const checkForUpdates = useCallback(async () => {
    const st = (await window.companionApi?.checkForUpdates?.()) ?? null;
    if (st) {
      setUpdateStatus(st);
    }
    return st;
  }, []);

  const downloadUpdate = useCallback(async () => {
    const st = (await window.companionApi?.downloadUpdate?.()) ?? null;
    if (st) {
      setUpdateStatus(st);
    }
    return st;
  }, []);

  const installUpdate = useCallback(async () => {
    return (
      (await window.companionApi?.installUpdate?.()) ?? {
        ok: false,
        message: 'Desktop bridge unavailable.',
      }
    );
  }, []);

  const exportDiagnostics = useCallback(async () => {
    const api = window.companionApi;
    if (!api?.exportDiagnostics) {
      return { ok: false, error: 'Desktop bridge unavailable.' };
    }
    return api.exportDiagnostics();
  }, []);

  const testNotificationSound = useCallback(async (effect?: CatSoundEffect) => {
    await window.companionApi?.testNotificationSound?.(effect);
  }, []);

  const triggerCatNotification = useCallback(
    async (type: CatNotificationType, reportDate?: string) => {
      const notif = await window.companionApi?.triggerCatNotification?.(type, reportDate);
      if (notif) {
        setActiveNotification(notif);
      }
    },
    []
  );

  const previewStartupGreeting = useCallback(async () => {
    const notif = await window.companionApi?.previewStartupGreeting?.();
    if (notif) {
      setActiveNotification(notif);
    }
  }, []);

  const dismissCatNotification = useCallback(async (notificationId: string) => {
    setActiveNotification((prev) => (prev?.id === notificationId ? null : prev));
    const snapshot = await window.companionApi?.dismissCatNotification?.(notificationId);
    if (snapshot) {
      applyElectronSnapshot(snapshot);
    }
  }, [applyElectronSnapshot]);

  const actOnNotification = useCallback(
    async (notificationId: string, actionId: string) => {
      setActiveNotification((prev) => (prev?.id === notificationId ? null : prev));
      const snapshot = await window.companionApi?.actOnNotification?.(
        notificationId,
        actionId
      );
      if (snapshot) {
        applyElectronSnapshot(snapshot);
      }
    },
    [applyElectronSnapshot]
  );

  const value = useMemo<CompanionContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      goals: activityData.goals,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalCompleted,
      setGoalMappings,
      settings,
      updateSettings,
      setPetVisible,
      petMood,
      setPetMood,
      invitation,
      acceptInvitation,
      dismissInvitation,
      triggerDemoInvitation,
      activityData,
      activityFilters,
      setActivityFilters,
      isLoadingActivity,
      refreshActivityData,
      pauseTracking,
      resumeTracking,
      setTrackingEnabled,
      updateMonitorSettings,
      setBrowserTrackingEnabled,
      clearBrowserHistory,
      setClassification,
      resetClassification,
      upsertDomainRule,
      deleteDomainRule,
      registerNativeHost,
      petMessage,
      pendingReviewDate,
      dailyReports,
      currentDailyReport,
      weeklyReports,
      aiSettings,
      isGeneratingReport,
      reportError,
      generateDailyReport,
      loadDailyReports,
      loadDailyReport,
      generateWeeklyReport,
      updateRecommendationStatus,
      updateAiSettings,
      setAiApiKey,
      clearAiApiKey,
      deleteAiReports,
      updateReviewTime,
      catSoundSettings,
      voiceEngineActive,
      activeNotification,
      updateCatSoundSettings,
      testCatVoice,
      auditionCatVoice,
      testNotificationSound,
      triggerCatNotification,
      previewStartupGreeting,
      dismissCatNotification,
      actOnNotification,
      trackingDiagnostics,
      refreshTrackingDiagnostics,
      speechDiagnostics,
      refreshSpeechDiagnostics,
      onboardingOpen,
      openOnboarding,
      closeOnboarding,
      completeOnboarding,
      setCrashReportingOptIn,
      releaseMetadata,
      updateStatus,
      openExtensionFolder,
      checkForUpdates,
      downloadUpdate,
      installUpdate,
      exportDiagnostics,
    }),
    [
      activeSection,
      setActiveSection,
      activityData,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalCompleted,
      setGoalMappings,
      settings,
      updateSettings,
      setPetVisible,
      petMood,
      setPetMood,
      invitation,
      acceptInvitation,
      dismissInvitation,
      triggerDemoInvitation,
      activityFilters,
      setActivityFilters,
      isLoadingActivity,
      refreshActivityData,
      pauseTracking,
      resumeTracking,
      setTrackingEnabled,
      updateMonitorSettings,
      setBrowserTrackingEnabled,
      clearBrowserHistory,
      setClassification,
      resetClassification,
      upsertDomainRule,
      deleteDomainRule,
      registerNativeHost,
      petMessage,
      pendingReviewDate,
      dailyReports,
      currentDailyReport,
      weeklyReports,
      aiSettings,
      isGeneratingReport,
      reportError,
      generateDailyReport,
      loadDailyReports,
      loadDailyReport,
      generateWeeklyReport,
      updateRecommendationStatus,
      updateAiSettings,
      setAiApiKey,
      clearAiApiKey,
      deleteAiReports,
      updateReviewTime,
      catSoundSettings,
      voiceEngineActive,
      activeNotification,
      updateCatSoundSettings,
      testCatVoice,
      auditionCatVoice,
      testNotificationSound,
      triggerCatNotification,
      previewStartupGreeting,
      dismissCatNotification,
      actOnNotification,
      trackingDiagnostics,
      refreshTrackingDiagnostics,
      speechDiagnostics,
      refreshSpeechDiagnostics,
      onboardingOpen,
      openOnboarding,
      closeOnboarding,
      completeOnboarding,
      setCrashReportingOptIn,
      releaseMetadata,
      updateStatus,
      openExtensionFolder,
      checkForUpdates,
      downloadUpdate,
      installUpdate,
      exportDiagnostics,
    ]
  );

  return (
    <CompanionStateContext.Provider value={value}>
      {children}
    </CompanionStateContext.Provider>
  );
};

export function useCompanionState(): CompanionContextValue {
  const ctx = useContext(CompanionStateContext);
  if (!ctx) {
    throw new Error('useCompanionState must be used within CompanionStateProvider');
  }
  return ctx;
}

void (null as unknown as ActivityCategory);

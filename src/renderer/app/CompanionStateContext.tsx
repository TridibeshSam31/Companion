import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  ActivityCategory,
  ActivityDashboardData,
  ActivityFilterOptions,
  CompanionAppStateSnapshot,
  DemoSettings,
  NavSection,
  NotificationInvitationState,
  PersistedGoalItem,
  PetMood,
} from '@shared/types';
import type {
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
    try {
      const data = await api.getActivityData(activityFilters);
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

    void api
      .getActivityData(activityFilters)
      .then((data) => {
        if (!cancelled) {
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

    const interval = setInterval(() => {
      void refreshActivityData();
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      unsubState();
      unsubNav();
      unsubInvite();
      unsubActivity();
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
    setActiveSectionState('overview');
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

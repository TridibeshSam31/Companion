import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  ActivityDashboardData,
  ActivityCategory,
  CompanionAppStateSnapshot,
  DemoSettings,
  GoalItem,
  NavSection,
  NotificationInvitationState,
  PetMood,
} from '@shared/types';
import type { MonitorSettingsUpdate } from '@shared/ipc';
import {
  INITIAL_DEMO_GOALS,
  INITIAL_DEMO_SETTINGS,
  INITIAL_NOTIFICATION_INVITATION,
} from '@renderer/mock-data/demo-data';

export interface NewGoalInput {
  title: string;
  targetMinutes: number;
  category: ActivityCategory;
  notes?: string;
}

function createEmptyActivityData(status: ActivityDashboardData['monitoringStatus'] = 'unavailable'): ActivityDashboardData {
  const nowIso = new Date().toISOString();
  return {
    monitoringStatus: status,
    monitoringError:
      status === 'unavailable'
        ? 'Native desktop monitor bridge is unavailable outside Electron.'
        : null,
    databaseError: null,
    currentApplication: null,
    todaySummary: {
      activeSeconds: 0,
      idleSeconds: 0,
      lockedSeconds: 0,
      unknownSeconds: 0,
      sessionsCount: 0,
    },
    applications: [],
    recentSessions: [],
    settings: {
      id: 1,
      trackingEnabled: status !== 'unavailable',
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
  goals: GoalItem[];
  addGoal: (input: NewGoalInput) => void;
  updateGoal: (goalId: string, updates: Partial<Omit<GoalItem, 'id'>>) => void;
  deleteGoal: (goalId: string) => void;
  toggleGoalCompleted: (goalId: string) => void;
  settings: DemoSettings;
  updateSettings: (updates: Partial<DemoSettings>) => void;
  setPetVisible: (visible: boolean) => void;
  petMood: PetMood;
  setPetMood: (mood: PetMood) => void;
  invitation: NotificationInvitationState;
  acceptInvitation: () => void;
  dismissInvitation: () => void;
  triggerDemoInvitation: () => void;
  // Phase 1 real SQLite + Rust monitoring state
  activityData: ActivityDashboardData;
  isLoadingActivity: boolean;
  refreshActivityData: () => Promise<void>;
  pauseTracking: () => Promise<void>;
  resumeTracking: () => Promise<void>;
  setTrackingEnabled: (enabled: boolean) => Promise<void>;
  updateMonitorSettings: (update: MonitorSettingsUpdate) => Promise<void>;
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
  const [goals, setGoals] = useState<GoalItem[]>(() =>
    INITIAL_DEMO_GOALS.map((goal) => ({ ...goal }))
  );
  const [settings, setSettings] = useState<DemoSettings>(() => ({
    ...INITIAL_DEMO_SETTINGS,
  }));
  const [petMood, setPetMoodState] = useState<PetMood>('resting');
  const [invitation, setInvitation] = useState<NotificationInvitationState>(() => ({
    ...INITIAL_NOTIFICATION_INVITATION,
  }));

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
      const data = await api.getActivityData();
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
  }, []);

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
      .getActivityData()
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
      setActivityData(data);
      setPetMoodState(data.petMood);
      setIsLoadingActivity(false);
    });

    // Periodic refresh keeps live elapsed duration of the active interval up to date.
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
  }, [applyElectronSnapshot, refreshActivityData]);

  const setActiveSection = useCallback((section: NavSection) => {
    setActiveSectionState(section);
  }, []);

  const addGoal = useCallback((input: NewGoalInput) => {
    const trimmedTitle = input.title.trim();
    if (!trimmedTitle) {
      return;
    }
    const safeTarget = Math.max(5, Math.min(720, Math.round(input.targetMinutes)));
    const newGoal: GoalItem = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: trimmedTitle,
      targetMinutes: safeTarget,
      completedMinutes: 0,
      completed: false,
      category: input.category,
      notes: input.notes?.trim() || undefined,
    };
    setGoals((prev) => [newGoal, ...prev]);
  }, []);

  const updateGoal = useCallback(
    (goalId: string, updates: Partial<Omit<GoalItem, 'id'>>) => {
      setGoals((prev) =>
        prev.map((goal) => {
          if (goal.id !== goalId) {
            return goal;
          }
          const nextTarget =
            updates.targetMinutes !== undefined
              ? Math.max(5, Math.min(720, Math.round(updates.targetMinutes)))
              : goal.targetMinutes;
          const nextCompletedMinutes =
            updates.completedMinutes !== undefined
              ? Math.max(0, Math.min(720, Math.round(updates.completedMinutes)))
              : goal.completedMinutes;
          return {
            ...goal,
            ...updates,
            title:
              updates.title !== undefined
                ? updates.title.trim() || goal.title
                : goal.title,
            targetMinutes: nextTarget,
            completedMinutes: nextCompletedMinutes,
          };
        })
      );
    },
    []
  );

  const deleteGoal = useCallback((goalId: string) => {
    setGoals((prev) => prev.filter((goal) => goal.id !== goalId));
  }, []);

  const toggleGoalCompleted = useCallback((goalId: string) => {
    setGoals((prev) =>
      prev.map((goal) => {
        if (goal.id !== goalId) {
          return goal;
        }
        const nextCompleted = !goal.completed;
        return {
          ...goal,
          completed: nextCompleted,
          completedMinutes: nextCompleted
            ? Math.max(goal.completedMinutes, goal.targetMinutes)
            : goal.completedMinutes,
        };
      })
    );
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

  const value = useMemo<CompanionContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalCompleted,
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
      isLoadingActivity,
      refreshActivityData,
      pauseTracking,
      resumeTracking,
      setTrackingEnabled,
      updateMonitorSettings,
    }),
    [
      activeSection,
      setActiveSection,
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalCompleted,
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
      isLoadingActivity,
      refreshActivityData,
      pauseTracking,
      resumeTracking,
      setTrackingEnabled,
      updateMonitorSettings,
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

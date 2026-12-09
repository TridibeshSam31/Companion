import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ActivityCategory,
  CompanionAppStateSnapshot,
  DemoSettings,
  GoalItem,
  MockApplication,
  NavSection,
  NotificationInvitationState,
  PetMood,
} from '@shared/types';
import {
  INITIAL_DEMO_APPLICATIONS,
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

export interface CompanionContextValue {
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  goals: GoalItem[];
  addGoal: (input: NewGoalInput) => void;
  updateGoal: (goalId: string, updates: Partial<Omit<GoalItem, 'id'>>) => void;
  deleteGoal: (goalId: string) => void;
  toggleGoalCompleted: (goalId: string) => void;
  applications: MockApplication[];
  updateApplicationCategory: (appId: string, category: ActivityCategory) => void;
  settings: DemoSettings;
  updateSettings: (updates: Partial<DemoSettings>) => void;
  setPetVisible: (visible: boolean) => void;
  petMood: PetMood;
  setPetMood: (mood: PetMood) => void;
  invitation: NotificationInvitationState;
  acceptInvitation: () => void;
  dismissInvitation: () => void;
  triggerDemoInvitation: () => void;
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
  const [applications, setApplications] = useState<MockApplication[]>(() =>
    INITIAL_DEMO_APPLICATIONS.map((app) => ({ ...app }))
  );
  const [settings, setSettings] = useState<DemoSettings>(() => ({
    ...INITIAL_DEMO_SETTINGS,
  }));
  const [petMood, setPetMoodState] = useState<PetMood>('idle');
  const [invitation, setInvitation] = useState<NotificationInvitationState>(() => ({
    ...INITIAL_NOTIFICATION_INVITATION,
  }));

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
  }, []);

  useEffect(() => {
    const api = window.companionApi;
    if (!api) {
      return;
    }

    let cancelled = false;
    void api.getAppState().then((snapshot) => {
      if (!cancelled) {
        applyElectronSnapshot(snapshot);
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

    return () => {
      cancelled = true;
      unsubState();
      unsubNav();
      unsubInvite();
    };
  }, [applyElectronSnapshot]);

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
            title: updates.title !== undefined ? updates.title.trim() || goal.title : goal.title,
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

  const updateApplicationCategory = useCallback(
    (appId: string, category: ActivityCategory) => {
      setApplications((prev) =>
        prev.map((app) => (app.id === appId ? { ...app, category } : app))
      );
    },
    []
  );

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

  const value = useMemo<CompanionContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalCompleted,
      applications,
      updateApplicationCategory,
      settings,
      updateSettings,
      setPetVisible,
      petMood,
      setPetMood,
      invitation,
      acceptInvitation,
      dismissInvitation,
      triggerDemoInvitation,
    }),
    [
      activeSection,
      setActiveSection,
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      toggleGoalCompleted,
      applications,
      updateApplicationCategory,
      settings,
      updateSettings,
      setPetVisible,
      petMood,
      setPetMood,
      invitation,
      acceptInvitation,
      dismissInvitation,
      triggerDemoInvitation,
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

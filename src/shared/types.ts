export type NavSection =
  | 'overview'
  | 'activity'
  | 'goals'
  | 'applications'
  | 'insights'
  | 'settings';

export type ActivityCategory =
  | 'productive'
  | 'learning'
  | 'entertainment'
  | 'communication'
  | 'unknown';

export type PetMood = 'idle' | 'happy' | 'curious' | 'sleeping';

export interface GoalItem {
  id: string;
  title: string;
  targetMinutes: number;
  completedMinutes: number;
  completed: boolean;
  category: ActivityCategory;
  notes?: string;
}

export interface MockApplication {
  id: string;
  name: string;
  executable: string;
  category: ActivityCategory;
  minutesToday: number;
  sessionsCount: number;
  description: string;
  isDemo: true;
}

export interface ActivitySession {
  id: string;
  appId: string;
  appName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  focusNote: string;
  isDemo: true;
}

export interface HourlyActivityPoint {
  hourLabel: string;
  hour24: number;
  productiveMinutes: number;
  learningMinutes: number;
  entertainmentMinutes: number;
  communicationMinutes: number;
  unknownMinutes: number;
  idleMinutes: number;
}

export interface PetObservation {
  id: string;
  mood: PetMood;
  timestamp: string;
  message: string;
  isDemo: true;
}

export interface DailyInsight {
  summary: string;
  positives: string[];
  improvements: string[];
  suggestedActions: string[];
  generatedLabel: string;
  isDemo: true;
}

export interface DemoSettings {
  launchOnStartupDemo: boolean;
  petVisible: boolean;
  petMoodPreference: PetMood | 'auto';
  eveningReminderDemo: boolean;
  reminderTimeLabel: string;
  privacyPauseDemo: boolean;
  privacyIgnorePrivateWindowsDemo: boolean;
  privacyLocalOnlyDemo: boolean;
  compactDensity: boolean;
  accentIntensity: 'warm' | 'soft';
}

export interface NotificationInvitationState {
  visible: boolean;
  dismissedForSession: boolean;
  title: string;
  message: string;
}

export interface CompanionAppStateSnapshot {
  petVisible: boolean;
  petMood: PetMood;
  invitationDismissed: boolean;
  activeSection: NavSection;
}

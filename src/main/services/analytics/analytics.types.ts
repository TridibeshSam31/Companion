import type {
  ActivityCategory,
  ActivityClassification,
  BrowserSessionRecord,
  DomainRule,
  PersistedActivitySession,
  PersistedGoalItem,
} from '@shared/types';

export interface AggregationSessionInput {
  sessions: readonly PersistedActivitySession[];
  browserSessions: readonly BrowserSessionRecord[];
  applicationsMeta: ReadonlyMap<
    string,
    { executableName: string; displayName: string }
  >;
  classifications: readonly ActivityClassification[];
  domainRules: readonly DomainRule[];
}

export interface GoalAggregationInput {
  goals: readonly PersistedGoalItem[];
  dayStartMs: number;
  dayEndMs: number;
  nowMs: number;
  sessions: readonly PersistedActivitySession[];
  browserSessions: readonly BrowserSessionRecord[];
  classifications: readonly ActivityClassification[];
  domainRules: readonly DomainRule[];
}

export interface ClippedBrowserSegment {
  domain: string;
  parentSessionId: string;
  durationSeconds: number;
  startedAtMs: number;
  category: ActivityCategory;
}

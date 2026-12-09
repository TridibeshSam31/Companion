import React from 'react';
import {
  CompanionStateProvider,
  useCompanionState,
} from './CompanionStateContext';
import { DashboardLayout } from '@renderer/layouts/DashboardLayout';
import { OverviewPage } from '@renderer/features/overview/OverviewPage';
import { ActivityPage } from '@renderer/features/activity/ActivityPage';
import { WebsitesPage } from '@renderer/features/websites/WebsitesPage';
import { GoalsPage } from '@renderer/features/goals/GoalsPage';
import { ApplicationsPage } from '@renderer/features/applications/ApplicationsPage';
import { DailyReviewPage } from '@renderer/features/review/DailyReviewPage';
import { InsightsPage } from '@renderer/features/insights/InsightsPage';
import { SettingsPage } from '@renderer/features/settings/SettingsPage';
import { OnboardingModal } from '@renderer/features/onboarding/OnboardingModal';
import type { NavSection } from '@shared/types';

const ActiveDashboardPage: React.FC = () => {
  const { activeSection } = useCompanionState();

  switch (activeSection) {
    case 'overview':
      return <OverviewPage />;
    case 'activity':
      return <ActivityPage />;
    case 'websites':
      return <WebsitesPage />;
    case 'goals':
      return <GoalsPage />;
    case 'applications':
      return <ApplicationsPage />;
    case 'review':
      return <DailyReviewPage />;
    case 'insights':
      return <InsightsPage />;
    case 'settings':
      return <SettingsPage />;
  }
};

const OnboardingOverlay: React.FC = () => {
  const {
    onboardingOpen,
    releaseMetadata,
    activityData,
    completeOnboarding,
  } = useCompanionState();

  return (
    <OnboardingModal
      open={onboardingOpen}
      databasePath={releaseMetadata?.databasePath ?? null}
      initialTrackingEnabled={activityData.settings.trackingEnabled}
      initialBrowserTrackingEnabled={activityData.settings.browserTrackingEnabled}
      initialCrashOptIn={activityData.settings.crashReportingOptIn ?? false}
      onComplete={async (input) => {
        await completeOnboarding(input);
      }}
      onSkip={async () => {
        await completeOnboarding({});
      }}
    />
  );
};

export interface DashboardAppProps {
  initialSection?: NavSection;
}

export const DashboardApp: React.FC<DashboardAppProps> = ({
  initialSection = 'overview',
}) => {
  return (
    <CompanionStateProvider initialSection={initialSection}>
      <DashboardLayout>
        <ActiveDashboardPage />
      </DashboardLayout>
      <OnboardingOverlay />
    </CompanionStateProvider>
  );
};

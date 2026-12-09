import type {
  BrowserConnectionStatus,
  CompanionAppStateSnapshot,
  MonitoringStatus,
  NavSection,
  PetMood,
} from '@shared/types';

export class NotificationCoordinator {
  private invitationDismissed = false;
  private petMood: PetMood = 'resting';
  private petMessage: string | null = null;
  private activeSection: NavSection = 'overview';
  private pendingReviewDate: string | null = null;
  private dailyReviewAvailable = false;

  public isInvitationDismissed(): boolean {
    return this.invitationDismissed;
  }

  public dismissInvitationForSession(): void {
    this.invitationDismissed = true;
  }

  public triggerDemoInvitation(reportDate?: string): void {
    this.invitationDismissed = false;
    this.petMood = 'curious';
    if (reportDate) {
      this.pendingReviewDate = reportDate;
      this.dailyReviewAvailable = true;
    }
  }

  public markDailyReviewAvailable(reportDate: string, showInvitation = true): void {
    this.pendingReviewDate = reportDate;
    this.dailyReviewAvailable = true;
    if (showInvitation) {
      this.invitationDismissed = false;
      this.petMood = 'curious';
    }
  }

  public acceptInvitation(): void {
    this.invitationDismissed = true;
    this.petMood = 'happy';
    this.activeSection = 'review';
  }

  public getPetMood(): PetMood {
    return this.petMood;
  }

  public setPetMood(mood: PetMood): void {
    this.petMood = mood;
  }

  public setPetMessage(message: string | null): void {
    this.petMessage = message;
  }

  public getPendingReviewDate(): string | null {
    return this.pendingReviewDate;
  }

  public getActiveSection(): NavSection {
    return this.activeSection;
  }

  public setActiveSection(section: NavSection): void {
    this.activeSection = section;
  }

  public toSnapshot(
    petVisible: boolean,
    monitoringStatus: MonitoringStatus = 'paused',
    trackingEnabled = true,
    monitoringError: string | null = null,
    browserTrackingEnabled = true,
    browserConnectionStatus: BrowserConnectionStatus = 'disconnected'
  ): CompanionAppStateSnapshot {
    return {
      petVisible,
      petMood: this.petMood,
      petMessage: this.petMessage,
      invitationDismissed: this.invitationDismissed,
      pendingReviewDate: this.pendingReviewDate,
      dailyReviewAvailable: this.dailyReviewAvailable,
      activeSection: this.activeSection,
      monitoringStatus,
      trackingEnabled,
      browserTrackingEnabled,
      browserConnectionStatus,
      monitoringError,
    };
  }
}

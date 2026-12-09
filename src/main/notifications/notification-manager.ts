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
  private activeSection: NavSection = 'overview';

  public isInvitationDismissed(): boolean {
    return this.invitationDismissed;
  }

  public dismissInvitationForSession(): void {
    this.invitationDismissed = true;
  }

  public triggerDemoInvitation(): void {
    this.invitationDismissed = false;
    this.petMood = 'curious';
  }

  public acceptInvitation(): void {
    this.invitationDismissed = true;
    this.petMood = 'happy';
    this.activeSection = 'overview';
  }

  public getPetMood(): PetMood {
    return this.petMood;
  }

  public setPetMood(mood: PetMood): void {
    this.petMood = mood;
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
      invitationDismissed: this.invitationDismissed,
      activeSection: this.activeSection,
      monitoringStatus,
      trackingEnabled,
      browserTrackingEnabled,
      browserConnectionStatus,
      monitoringError,
    };
  }
}

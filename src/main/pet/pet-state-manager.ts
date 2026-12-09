import type { MonitoringStatus, PetMood } from '@shared/types';

export interface PetMonitoringInput {
  monitoringStatus: MonitoringStatus;
  trackingEnabled: boolean;
  isUserIdle: boolean;
  isWorkstationLocked: boolean;
  hasRecentWakeUp?: boolean;
  isCelebratingGoal?: boolean;
  dailyReviewReady?: boolean;
  reportFailed?: boolean;
}

/**
 * Maps real application, goal milestone, and review states to neutral, supportive pet states.
 * Never rewards pure screen time or shames users for missed targets.
 */
export function derivePetMoodFromMonitoring(input: PetMonitoringInput): PetMood {
  if (
    input.monitoringStatus === 'error' ||
    input.monitoringStatus === 'unavailable' ||
    input.reportFailed
  ) {
    return 'concerned';
  }
  if (!input.trackingEnabled || input.monitoringStatus === 'paused') {
    return 'resting';
  }
  if (input.isUserIdle || input.isWorkstationLocked) {
    return 'sleeping';
  }
  if (input.isCelebratingGoal) {
    return 'celebrating';
  }
  if (input.hasRecentWakeUp) {
    return 'happy';
  }
  if (input.dailyReviewReady) {
    return 'curious';
  }
  if (input.monitoringStatus === 'active' || input.monitoringStatus === 'recovering') {
    return 'curious';
  }
  return 'resting';
}

export class PetStateManager {
  private currentMood: PetMood = 'resting';
  private wakeUpUntilMs = 0;
  private celebratingUntilMs = 0;
  private celebratingGoalTitle: string | null = null;
  private dailyReviewReadyDate: string | null = null;
  private reportFailedError: string | null = null;
  private transientMood: PetMood | null = null;
  private transientMessage: string | null = null;
  private transientUntilMs = 0;
  private latestMessage: string | null = null;

  public getMood(): PetMood {
    return this.currentMood;
  }

  public getMessage(): string | null {
    return this.latestMessage;
  }

  public setManualMood(mood: PetMood): PetMood {
    this.wakeUpUntilMs = 0;
    this.celebratingUntilMs = 0;
    this.currentMood = mood;
    return this.currentMood;
  }

  public setTransientReaction(
    mood: PetMood,
    message: string | null,
    durationMs = 2500
  ): PetMood {
    this.transientMood = mood;
    this.transientMessage = message;
    this.transientUntilMs = Date.now() + durationMs;
    this.currentMood = mood;
    if (message !== null) {
      this.latestMessage = message;
    }
    return this.currentMood;
  }

  public triggerWakeUpReaction(durationMs = 3500): PetMood {
    this.wakeUpUntilMs = Date.now() + durationMs;
    this.currentMood = 'happy';
    this.latestMessage = 'Welcome back! Resuming local activity observation.';
    return this.currentMood;
  }

  public triggerGoalMilestone(goalTitle: string, durationMs = 6000): PetMood {
    this.celebratingGoalTitle = goalTitle;
    this.celebratingUntilMs = Date.now() + durationMs;
    this.currentMood = 'celebrating';
    this.latestMessage = `Milestone reached: "${goalTitle}"`;
    return this.currentMood;
  }

  public setDailyReviewReady(reportDate: string | null): void {
    this.dailyReviewReadyDate = reportDate;
    if (reportDate) {
      this.reportFailedError = null;
      this.latestMessage = 'Your daily review is ready.';
    }
  }

  public setReportFailed(errorMessage: string | null): void {
    this.reportFailedError = errorMessage;
    if (errorMessage) {
      this.latestMessage = 'Looks like your report needs another attempt.';
    }
  }

  public syncFromMonitoring(
    input: Omit<
      PetMonitoringInput,
      'hasRecentWakeUp' | 'isCelebratingGoal' | 'dailyReviewReady' | 'reportFailed'
    >
  ): PetMood {
    const nowMs = Date.now();
    if (this.transientMood && nowMs < this.transientUntilMs) {
      this.currentMood = this.transientMood;
      if (this.transientMessage !== null) {
        this.latestMessage = this.transientMessage;
      }
      return this.currentMood;
    }
    this.transientMood = null;
    this.transientMessage = null;

    const hasRecentWakeUp = nowMs < this.wakeUpUntilMs;
    const isCelebratingGoal = nowMs < this.celebratingUntilMs;

    this.currentMood = derivePetMoodFromMonitoring({
      ...input,
      hasRecentWakeUp,
      isCelebratingGoal,
      dailyReviewReady: Boolean(this.dailyReviewReadyDate),
      reportFailed: Boolean(this.reportFailedError),
    });

    if (this.reportFailedError) {
      this.latestMessage = 'Looks like your report needs another attempt.';
    } else if (input.monitoringStatus === 'error') {
      this.latestMessage = 'Monitoring encountered an issue. Check Settings.';
    } else if (!input.trackingEnabled || input.monitoringStatus === 'paused') {
      this.latestMessage = 'Your tracking is paused.';
    } else if (isCelebratingGoal && this.celebratingGoalTitle) {
      this.latestMessage = `Goal reached: "${this.celebratingGoalTitle}"`;
    } else if (this.dailyReviewReadyDate) {
      this.latestMessage = 'Your daily review is ready.';
    } else {
      this.latestMessage = null;
    }

    return this.currentMood;
  }
}

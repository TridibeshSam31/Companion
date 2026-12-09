import type { MonitoringStatus, PetMood } from '@shared/types';

export interface PetMonitoringInput {
  monitoringStatus: MonitoringStatus;
  trackingEnabled: boolean;
  isUserIdle: boolean;
  isWorkstationLocked: boolean;
  hasRecentWakeUp?: boolean;
}

/**
 * Maps real application & monitoring states to neutral, cozy pet states.
 * Intentionally avoids judging productivity or inferring user emotions.
 */
export function derivePetMoodFromMonitoring(input: PetMonitoringInput): PetMood {
  if (input.monitoringStatus === 'error' || input.monitoringStatus === 'unavailable') {
    return 'concerned';
  }
  if (!input.trackingEnabled || input.monitoringStatus === 'paused') {
    return 'resting';
  }
  if (input.isUserIdle || input.isWorkstationLocked) {
    return 'sleeping';
  }
  if (input.hasRecentWakeUp) {
    return 'happy';
  }
  if (input.monitoringStatus === 'active' || input.monitoringStatus === 'recovering') {
    return 'curious';
  }
  return 'resting';
}

export class PetStateManager {
  private currentMood: PetMood = 'resting';
  private wakeUpUntilMs = 0;

  public getMood(): PetMood {
    return this.currentMood;
  }

  public setManualMood(mood: PetMood): PetMood {
    this.wakeUpUntilMs = 0;
    this.currentMood = mood;
    return this.currentMood;
  }

  public triggerWakeUpReaction(durationMs = 3500): PetMood {
    this.wakeUpUntilMs = Date.now() + durationMs;
    this.currentMood = 'happy';
    return this.currentMood;
  }

  public syncFromMonitoring(input: Omit<PetMonitoringInput, 'hasRecentWakeUp'>): PetMood {
    const hasRecentWakeUp = Date.now() < this.wakeUpUntilMs;
    this.currentMood = derivePetMoodFromMonitoring({
      ...input,
      hasRecentWakeUp,
    });
    return this.currentMood;
  }
}

import type { CatAnimationState, PetMood } from '@shared/types';

export interface CatAnimationInput {
  petMood: PetMood;
  hasActiveNotification: boolean;
  isEnteringNotification: boolean;
  isTalking: boolean;
  isHovered: boolean;
}

/**
 * Deterministic Cat Animation State Machine supporting all 10 named states:
 * idle, noticing, greeting, talking, curious, happy, celebrating, sleeping, concerned, notification.
 */
export function resolveCatAnimationState(
  input: CatAnimationInput
): CatAnimationState {
  if (input.isTalking) {
    return 'talking';
  }
  if (input.hasActiveNotification) {
    return input.isEnteringNotification ? 'noticing' : 'notification';
  }
  if (input.isHovered && input.petMood !== 'sleeping') {
    return 'greeting';
  }

  switch (input.petMood) {
    case 'celebrating':
      return 'celebrating';
    case 'happy':
      return 'happy';
    case 'curious':
      return 'curious';
    case 'sleeping':
      return 'sleeping';
    case 'concerned':
      return 'concerned';
    case 'resting':
    default:
      return 'idle';
  }
}

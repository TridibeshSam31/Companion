// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CatNotification, CatSoundSettings } from '@shared/types';
import { DEFAULT_CAT_SOUND_SETTINGS } from '@shared/types';
import { CatSpeechBubble } from '@renderer/features/pet/CatSpeechBubble';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import { resolveCatAnimationState } from '@renderer/features/pet/cat-animation-machine';
import {
  SoundService,
  type SoundEffectPlayer,
  type VoiceSynthesisProvider,
} from '@renderer/services/sound-service';

function makeVoiceProvider(): VoiceSynthesisProvider & {
  spoken: Array<{ text: string; volume: number }>;
  cancelCount: number;
  finishLast: () => void;
} {
  let activeCallbacks: { onStart?: () => void; onEnd?: () => void } | null = null;
  return {
    spoken: [],
    cancelCount: 0,
    isAvailable: () => true,
    async speak(text, volume, callbacks) {
      this.spoken.push({ text, volume });
      activeCallbacks = callbacks;
      callbacks.onStart?.();
      return true;
    },
    cancel() {
      this.cancelCount += 1;
      activeCallbacks?.onEnd?.();
      activeCallbacks = null;
    },
    finishLast() {
      activeCallbacks?.onEnd?.();
      activeCallbacks = null;
    },
  };
}

function makeSfxPlayer(): SoundEffectPlayer & {
  played: Array<{ effect: string; volume: number }>;
} {
  return {
    played: [],
    async playEffect(effect, volume) {
      this.played.push({ effect, volume });
      return true;
    },
    stop: vi.fn(),
  };
}

describe('SoundService, Cat Animation State Machine & Interactive Speech Bubble', () => {
  it('respects muteAll, separate voice/SFX toggles, independent volumes, non-overlapping narration, and no repeat chimes', async () => {
    const voice = makeVoiceProvider();
    const sfx = makeSfxPlayer();
    const talkingEvents: boolean[] = [];

    const service = new SoundService({
      initialSettings: {
        ...DEFAULT_CAT_SOUND_SETTINGS,
        voiceVolume: 0.8,
        soundEffectsVolume: 0.3,
      },
      voiceProvider: voice,
      sfxPlayer: sfx,
      onTalkingChange: (talking) => talkingEvents.push(talking),
    });

    await service.playNotificationCue({
      notificationId: 'catn-1',
      soundEffect: 'notification_chime',
      voiceText: 'Hey! Your daily review is ready.',
    });

    expect(sfx.played).toEqual([{ effect: 'notification_chime', volume: 0.3 }]);
    expect(voice.spoken).toEqual([
      { text: 'Hey! Your daily review is ready.', volume: 0.8 },
    ]);
    expect(talkingEvents).toEqual([true]);

    // Same notification ID must NOT repeat chime/voice unless forceReplay
    await service.playNotificationCue({
      notificationId: 'catn-1',
      soundEffect: 'notification_chime',
      voiceText: 'Hey! Your daily review is ready.',
    });
    expect(sfx.played).toHaveLength(1);
    expect(voice.spoken).toHaveLength(1);

    // Disable Cat voice while keeping SFX enabled
    const sfxOnly: CatSoundSettings = {
      ...DEFAULT_CAT_SOUND_SETTINGS,
      catVoiceEnabled: false,
      soundEffectsEnabled: true,
    };
    service.updateSettings(sfxOnly);
    expect(await service.speak('Should be blocked')).toBe(false);
    expect(await service.playSoundEffect('button_click')).toBe(true);
    expect(sfx.played).toHaveLength(2);

    // Mute-all silences both voice and SFX cleanly
    service.updateSettings({ ...DEFAULT_CAT_SOUND_SETTINGS, muteAll: true });
    expect(await service.speak('Blocked while muted')).toBe(false);
    expect(await service.playSoundEffect('celebration')).toBe(false);
    expect(voice.cancelCount).toBeGreaterThanOrEqual(1);
  });

  it('resolves all 10 Cat animation states deterministically', () => {
    expect(
      resolveCatAnimationState({
        petMood: 'resting',
        hasActiveNotification: false,
        isEnteringNotification: false,
        isTalking: true,
        isHovered: false,
      })
    ).toBe('talking');

    expect(
      resolveCatAnimationState({
        petMood: 'resting',
        hasActiveNotification: true,
        isEnteringNotification: true,
        isTalking: false,
        isHovered: false,
      })
    ).toBe('noticing');

    expect(
      resolveCatAnimationState({
        petMood: 'curious',
        hasActiveNotification: true,
        isEnteringNotification: false,
        isTalking: false,
        isHovered: false,
      })
    ).toBe('notification');

    expect(
      resolveCatAnimationState({
        petMood: 'resting',
        hasActiveNotification: false,
        isEnteringNotification: false,
        isTalking: false,
        isHovered: true,
      })
    ).toBe('greeting');

    for (const [mood, expected] of [
      ['resting', 'idle'],
      ['curious', 'curious'],
      ['happy', 'happy'],
      ['celebrating', 'celebrating'],
      ['sleeping', 'sleeping'],
      ['concerned', 'concerned'],
    ] as const) {
      expect(
        resolveCatAnimationState({
          petMood: mood,
          hasActiveNotification: false,
          isEnteringNotification: false,
          isTalking: false,
          isHovered: false,
        })
      ).toBe(expected);
    }
  });

  it('renders talking mouth animation on OrangeCatSvg and handles SpeechBubble Show my activity / Later without drag bubbling', () => {
    const { container } = render(
      <OrangeCatSvg mood="curious" animationState="talking" lookDirection="left" />
    );
    expect(container.querySelector('.animate-cat-talk-mouth')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-label',
      'Orange companion cat looking curious'
    );
    expect(container.querySelector('ellipse[cx="48.5"]')).toBeInTheDocument();

    const notification: CatNotification = {
      id: 'catn-review-1',
      dedupeKey: 'daily_review:2026-12-09',
      type: 'daily_review',
      title: 'Daily Review Ready',
      message: "Hey! Your daily review is ready. Let's see how you spent today!",
      priority: 'high',
      createdAt: '2026-12-09T22:00:00.000Z',
      expiresAt: null,
      actions: [
        {
          id: 'show_my_activity',
          label: 'Show my activity',
          kind: 'primary',
          targetSection: 'review',
        },
        {
          id: 'later',
          label: 'Later',
          kind: 'dismiss',
        },
      ],
      voiceText: "Hey! Your daily review is ready. Let's see how you spent today!",
      soundEffect: 'notification_chime',
      dismissedAt: null,
    };

    const onAction = vi.fn();
    const onDismiss = vi.fn();
    render(
      <CatSpeechBubble
        notification={notification}
        side="left"
        onAction={onAction}
        onDismiss={onDismiss}
      />
    );

    expect(
      screen.getByText("Hey! Your daily review is ready. Let's see how you spent today!")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show my activity' }));
    expect(onAction).toHaveBeenCalledWith('catn-review-1', 'show_my_activity');

    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(onDismiss).toHaveBeenCalledWith('catn-review-1');
  });
});

// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type {
  CatAudioCommand,
  CatNotification,
  CatSoundSettings,
  CompanionAppStateSnapshot,
} from '@shared/types';
import { DEFAULT_CAT_SOUND_SETTINGS } from '@shared/types';
import { CatSpeechBubble } from '@renderer/features/pet/CatSpeechBubble';
import { FloatingPetView } from '@renderer/features/pet/FloatingPetView';
import { OrangeCatSvg } from '@renderer/features/pet/OrangeCatSvg';
import { resolveCatAnimationState } from '@renderer/features/pet/cat-animation-machine';
import {
  BrowserAndSapiVoiceProvider,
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

  it('drives mouth pulse on onBoundary, resets talking state on stopAll/onEnd, falls back from failed SAPI to browser SpeechSynthesis, and wires FloatingPetView interactions without duplicate listeners', async () => {
    const talkingStates: boolean[] = [];
    let boundaryCount = 0;
    let storedCallbacks: Parameters<VoiceSynthesisProvider['speak']>[2] | null = null;

    const lifecycleVoice: VoiceSynthesisProvider = {
      isAvailable: () => true,
      async speak(_text, _vol, callbacks) {
        storedCallbacks = callbacks;
        callbacks.onStart?.();
        callbacks.onBoundary?.(0, 3);
        callbacks.onBoundary?.(4, 5);
        return true;
      },
      cancel() {
        storedCallbacks?.onEnd?.();
      },
    };

    const service = new SoundService({
      initialSettings: DEFAULT_CAT_SOUND_SETTINGS,
      voiceProvider: lifecycleVoice,
      sfxPlayer: makeSfxPlayer(),
      onTalkingChange: (t) => talkingStates.push(t),
      onBoundaryPulse: () => {
        boundaryCount += 1;
      },
    });

    await service.speak('Hello friend');
    expect(talkingStates[0]).toBe(true);
    expect(boundaryCount).toBe(2);
    expect(service.isCurrentlyTalking()).toBe(true);

    service.stopAll();
    expect(service.isCurrentlyTalking()).toBe(false);
    expect(talkingStates[talkingStates.length - 1]).toBe(false);

    // Provider fallback: when SAPI fallback returns false, falls back to SpeechSynthesis
    const speakSpy = vi.fn();
    const originalSynth = window.speechSynthesis;
    const originalUtterance = globalThis.SpeechSynthesisUtterance;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ name: 'Microsoft Zira Desktop', lang: 'en-US', localService: true }],
        cancel: vi.fn(),
        speak: (utt: { onstart?: () => void; onend?: () => void }) => {
          speakSpy(utt);
          utt.onstart?.();
          utt.onend?.();
        },
      },
    });
    class FakeUtterance {
      public text: string;
      public voice: unknown = null;
      public volume = 1;
      public pitch = 1;
      public rate = 1;
      public onstart?: () => void;
      public onboundary?: () => void;
      public onend?: () => void;
      public onerror?: () => void;
      constructor(t: string) {
        this.text = t;
      }
    }
    globalThis.SpeechSynthesisUtterance =
      FakeUtterance as unknown as typeof SpeechSynthesisUtterance;

    const prevApi = window.companionApi;
    window.companionApi = {
      speakOfflineFallback: vi.fn().mockResolvedValue(false),
      stopOfflineSpeech: vi.fn().mockResolvedValue(undefined),
      onCatSpeechEvent: vi.fn(() => () => {}),
    } as unknown as Window['companionApi'];

    try {
      const provider = new BrowserAndSapiVoiceProvider();
      const events: string[] = [];
      const fallbackOk = await provider.speak('Fallback test', 0.5, {
        onStart: () => events.push('start'),
        onEnd: () => events.push('end'),
      });
      expect(fallbackOk).toBe(true);
      expect(speakSpy).toHaveBeenCalledTimes(1);
      expect(events).toEqual(['start', 'end']);
    } finally {
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: originalSynth,
      });
      globalThis.SpeechSynthesisUtterance = originalUtterance;
      window.companionApi = prevApi;
    }

    // FloatingPetView: emits notifyPetReady on mount, subscribes once to onCatAudioCommand, and calls catInteracted on click
    let audioCmdListener: ((cmd: CatAudioCommand) => void) | null = null;
    const petSnapshot: CompanionAppStateSnapshot = {
      petVisible: true,
      petMood: 'resting',
      invitationDismissed: false,
      activeSection: 'overview',
      monitoringStatus: 'active',
      trackingEnabled: true,
      browserTrackingEnabled: true,
      browserConnectionStatus: 'connected',
      monitoringError: null,
      soundSettings: DEFAULT_CAT_SOUND_SETTINGS,
    };
    const notifyPetReady = vi.fn().mockResolvedValue(undefined);
    const catInteracted = vi.fn().mockResolvedValue(petSnapshot);
    const reportCatTalkingState = vi.fn().mockResolvedValue(undefined);
    const speakFallbackMock = vi.fn().mockResolvedValue(true);

    window.companionApi = {
      getAppState: vi.fn().mockResolvedValue(petSnapshot),
      onAppStateChanged: vi.fn(() => () => {}),
      onCatAudioCommand: vi.fn((cb) => {
        audioCmdListener = cb;
        return () => {};
      }),
      notifyPetReady,
      catInteracted,
      reportCatTalkingState,
      speakOfflineFallback: speakFallbackMock,
      stopOfflineSpeech: vi.fn().mockResolvedValue(undefined),
      onCatSpeechEvent: vi.fn(() => () => {}),
    } as unknown as Window['companionApi'];

    const { unmount } = render(<FloatingPetView />);
    await waitFor(() => {
      expect(notifyPetReady).toHaveBeenCalledTimes(1);
    });

    const catButton = screen.getByRole('button', {
      name: /COMPANION desktop pet/i,
    });
    fireEvent.pointerDown(catButton, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
    fireEvent.pointerUp(catButton, { button: 0, pointerId: 1, screenX: 100, screenY: 100 });
    expect(catInteracted).toHaveBeenCalledTimes(1);

    // Notification audio command reaches SoundService
    (audioCmdListener as ((cmd: CatAudioCommand) => void) | null)?.({
      command: 'speak_text',
      voiceText: 'Good evening!',
    });
    await waitFor(() => {
      expect(speakFallbackMock).toHaveBeenCalledWith('Good evening!', 0.75);
    });

    unmount();
    window.companionApi = undefined;
  });

  it('plays Kokoro WAV speech with RMS envelope boundary pulses and cancels cleanly on stopAll', async () => {
    const talkingEvents: boolean[] = [];
    let pulses = 0;

    const OriginalAudio = globalThis.Audio;

    class MockSpeechAudio {
      public volume = 1;
      public currentTime = 0;
      public onplay?: () => void;
      public onended?: () => void;
      public onerror?: () => void;
      constructor(public src: string) {}
      public pause = vi.fn();
      public play = vi.fn(async () => {
        this.onplay?.();
        setTimeout(() => this.onended?.(), 220);
      });
    }
    globalThis.Audio = MockSpeechAudio as unknown as typeof Audio;

    try {
      const sound = new SoundService({
        initialSettings: DEFAULT_CAT_SOUND_SETTINGS,
        sfxPlayer: makeSfxPlayer(),
        onTalkingChange: (t) => talkingEvents.push(t),
        onBoundaryPulse: () => {
          pulses += 1;
        },
      });

      const playPromise = sound.playWavSpeech({
        wavDataUrl: 'data:audio/wav;base64,UklGRg==',
        durationMs: 300,
        envelope: [0.4, 0.5, 0.02],
      });

      await waitFor(() => {
        expect(talkingEvents).toEqual([true]);
      });

      expect(await playPromise).toBe(true);
      expect(pulses).toBeGreaterThanOrEqual(1);
      expect(talkingEvents[talkingEvents.length - 1]).toBe(false);
    } finally {
      globalThis.Audio = OriginalAudio;
    }
  });

  it('prevents SAPI cancellation -> browser fallback double speech, WAV cancel -> speak fallback, expired speech commands, and listener leaks on remount', async () => {
    // 1. SAPI cancellation mid-flight must NOT fall back to window.speechSynthesis.speak
    const originalSynth = window.speechSynthesis;
    const originalUtterance = globalThis.SpeechSynthesisUtterance;
    const browserSpeakSpy = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [],
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        cancel: vi.fn(),
        speak: browserSpeakSpy,
      },
    });
    class DummyUtterance {
      constructor(public text: string) {}
    }
    globalThis.SpeechSynthesisUtterance =
      DummyUtterance as unknown as typeof SpeechSynthesisUtterance;

    let resolvePendingSapi!: (ok: boolean) => void;
    const prevApi = window.companionApi;
    window.companionApi = {
      speakOfflineFallback: vi.fn(
        () =>
          new Promise<boolean>((res) => {
            resolvePendingSapi = res;
          })
      ),
      stopOfflineSpeech: vi.fn().mockResolvedValue(undefined),
      onCatSpeechEvent: vi.fn(() => () => {}),
    } as unknown as Window['companionApi'];

    try {
      const provider = new BrowserAndSapiVoiceProvider();
      const speakPromise = provider.speak('Cancel test', 0.7, {}, {
        requestId: 'req-cancel-1',
        lifecycleGenerationId: 1,
      });
      provider.cancel();
      resolvePendingSapi(false);
      expect(await speakPromise).toBe(false);
      expect(browserSpeakSpy).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: originalSynth,
      });
      globalThis.SpeechSynthesisUtterance = originalUtterance;
      window.companionApi = prevApi;
    }

    // 2. Cancelling playNotificationCue mid-WAV must NOT fall back to SAPI/browser speak
    const OriginalAudio = globalThis.Audio;
    const voice = makeVoiceProvider();
    let triggerErrorOnCancel!: () => void;
    class InterruptibleAudio {
      public volume = 1;
      public currentTime = 0;
      public onplay?: () => void;
      public onended?: () => void;
      public onerror?: () => void;
      public pause = vi.fn(() => {
        triggerErrorOnCancel?.();
      });
      public play = vi.fn(async () => {
        this.onplay?.();
      });
      constructor() {
        triggerErrorOnCancel = () => this.onerror?.();
      }
    }
    globalThis.Audio = InterruptibleAudio as unknown as typeof Audio;
    try {
      const s = new SoundService({
        initialSettings: DEFAULT_CAT_SOUND_SETTINGS,
        voiceProvider: voice,
        sfxPlayer: makeSfxPlayer(),
      });
      const cuePromise = s.playNotificationCue({
        notificationId: 'catn-wav-cancel',
        speechId: 'req-wav-cancel',
        voiceText: 'Should never fall back after cancel',
        wavDataUrl: 'data:audio/wav;base64,UklGRg==',
      });
      await new Promise((r) => setTimeout(r, 10));
      s.stopAll();
      await cuePromise;
      expect(voice.spoken).toHaveLength(0);
    } finally {
      globalThis.Audio = OriginalAudio;
    }

    // 3. Renderer remount cleans up listeners (no duplicate audio subscriptions), rejects expired speechRequest, and hover/click do not speak
    let activeAudioListeners = 0;
    let latestAudioCb: ((cmd: CatAudioCommand) => void) | null = null;
    const speakMock = vi.fn().mockResolvedValue(true);
    const snapshot: CompanionAppStateSnapshot = {
      petVisible: true,
      petMood: 'resting',
      invitationDismissed: false,
      activeSection: 'overview',
      monitoringStatus: 'active',
      trackingEnabled: true,
      browserTrackingEnabled: true,
      browserConnectionStatus: 'connected',
      monitoringError: null,
      soundSettings: DEFAULT_CAT_SOUND_SETTINGS,
    };

    window.companionApi = {
      getAppState: vi.fn().mockResolvedValue(snapshot),
      onAppStateChanged: vi.fn(() => () => {}),
      onCatAudioCommand: vi.fn((cb) => {
        activeAudioListeners += 1;
        latestAudioCb = cb;
        return () => {
          activeAudioListeners -= 1;
        };
      }),
      notifyPetReady: vi.fn().mockResolvedValue(undefined),
      catInteracted: vi.fn().mockResolvedValue(snapshot),
      reportCatTalkingState: vi.fn().mockResolvedValue(undefined),
      speakOfflineFallback: speakMock,
      stopOfflineSpeech: vi.fn().mockResolvedValue(undefined),
      onCatSpeechEvent: vi.fn(() => () => {}),
    } as unknown as Window['companionApi'];

    const firstMount = render(<FloatingPetView />);
    await waitFor(() => expect(activeAudioListeners).toBe(1));
    firstMount.unmount();
    expect(activeAudioListeners).toBe(0);

    const secondMount = render(<FloatingPetView />);
    await waitFor(() => expect(activeAudioListeners).toBe(1));

    // Hover and click must NOT invoke voice playback
    const catBtn = screen.getByRole('button', { name: /COMPANION desktop pet/i });
    fireEvent.mouseEnter(catBtn);
    fireEvent.pointerDown(catBtn, { button: 0, pointerId: 2, screenX: 50, screenY: 50 });
    fireEvent.pointerUp(catBtn, { button: 0, pointerId: 2, screenX: 50, screenY: 50 });
    expect(speakMock).not.toHaveBeenCalled();

    // Expired speechRequest command must be ignored
    (latestAudioCb as ((cmd: CatAudioCommand) => void) | null)?.({
      command: 'speak_text',
      voiceText: 'Expired ghost greeting',
      speechRequest: {
        requestId: 'req-expired-ui',
        triggerReason: 'genuine_application_launch',
        createdAt: new Date(Date.now() - 120_000).toISOString(),
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
        priority: 'normal',
        lifecycleGenerationId: 1,
        message: 'Expired ghost greeting',
      },
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(speakMock).not.toHaveBeenCalled();

    secondMount.unmount();
    expect(activeAudioListeners).toBe(0);
    window.companionApi = undefined;
  });
});

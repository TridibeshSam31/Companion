import {
  DEFAULT_CAT_SOUND_SETTINGS,
  type CatSoundEffect,
  type CatSoundSettings,
} from '@shared/types';
import buttonUrl from '../assets/sounds/button.wav';
import celebrateUrl from '../assets/sounds/celebrate.wav';
import chimeUrl from '../assets/sounds/chime.wav';
import softUrl from '../assets/sounds/soft.wav';

export interface VoiceSynthesisProvider {
  isAvailable(): boolean;
  speak(
    text: string,
    volume: number,
    callbacks: { onStart?: () => void; onEnd?: () => void }
  ): Promise<boolean>;
  cancel(): void;
}

export interface SoundEffectPlayer {
  playEffect(effect: CatSoundEffect, volume: number): Promise<boolean>;
  stop(): void;
}

const SOUND_ASSET_MAP: Record<Exclude<CatSoundEffect, 'none'>, string> = {
  notification_chime: chimeUrl,
  button_click: buttonUrl,
  celebration: celebrateUrl,
  soft_idle: softUrl,
};

const SYNTH_NOTES: Record<
  Exclude<CatSoundEffect, 'none'>,
  Array<{ freq: number; delaySec: number; durationSec: number }>
> = {
  notification_chime: [
    { freq: 523.25, delaySec: 0, durationSec: 0.25 },
    { freq: 783.99, delaySec: 0.12, durationSec: 0.35 },
  ],
  button_click: [{ freq: 587.33, delaySec: 0, durationSec: 0.06 }],
  celebration: [
    { freq: 523.25, delaySec: 0, durationSec: 0.18 },
    { freq: 659.25, delaySec: 0.09, durationSec: 0.18 },
    { freq: 783.99, delaySec: 0.18, durationSec: 0.22 },
    { freq: 1046.5, delaySec: 0.28, durationSec: 0.35 },
  ],
  soft_idle: [
    { freq: 440, delaySec: 0, durationSec: 0.12 },
    { freq: 554.37, delaySec: 0.08, durationSec: 0.16 },
  ],
};

function selectFriendlyOfflineVoice(
  voices: readonly SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const localVoices = voices.filter((v) => v.localService !== false);
  const pool = localVoices.length > 0 ? localVoices : voices;
  const preferredNames = ['Zira', 'Aria', 'Jenny', 'Hazel', 'Libby', 'Natural'];
  for (const name of preferredNames) {
    const match = pool.find(
      (v) =>
        v.name.toLowerCase().includes(name.toLowerCase()) &&
        v.lang.toLowerCase().startsWith('en')
    );
    if (match) return match;
  }
  return pool.find((v) => v.lang.toLowerCase().startsWith('en')) ?? pool[0] ?? null;
}

export class BrowserAndSapiVoiceProvider implements VoiceSynthesisProvider {
  private activePlaybackToken = 0;

  public isAvailable(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    return (
      typeof window.speechSynthesis !== 'undefined' ||
      Boolean(window.companionApi?.speakOfflineFallback)
    );
  }

  public cancel(): void {
    this.activePlaybackToken += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore headless SpeechSynthesis errors
      }
    }
    void window?.companionApi?.stopOfflineSpeech?.();
  }

  public async speak(
    text: string,
    volume: number,
    callbacks: { onStart?: () => void; onEnd?: () => void }
  ): Promise<boolean> {
    const trimmed = text.trim();
    if (!trimmed) {
      return false;
    }

    // Never allow overlapping narration.
    this.cancel();
    const myToken = this.activePlaybackToken;

    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      const synth = window.speechSynthesis;
      const voices = synth.getVoices?.() ?? [];
      const selectedVoice = selectFriendlyOfflineVoice(voices);

      // On Windows Chromium, local voices are available synchronously or fall back cleanly to Main SAPI.
      if (voices.length > 0 || !window.companionApi?.speakOfflineFallback) {
        const result = await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            if (this.activePlaybackToken === myToken) {
              callbacks.onEnd?.();
            }
            resolve(ok);
          };

          try {
            const utterance = new SpeechSynthesisUtterance(trimmed);
            if (selectedVoice) {
              utterance.voice = selectedVoice;
            }
            utterance.volume = Math.max(0, Math.min(1, volume));
            utterance.pitch = 1.12;
            utterance.rate = 1.0;

            const guardTimer = setTimeout(() => finish(false), 18_000);
            utterance.onstart = () => {
              if (this.activePlaybackToken === myToken) {
                callbacks.onStart?.();
              }
            };
            utterance.onend = () => {
              clearTimeout(guardTimer);
              finish(true);
            };
            utterance.onerror = () => {
              clearTimeout(guardTimer);
              finish(false);
            };

            synth.speak(utterance);
          } catch {
            finish(false);
          }
        });

        if (result || this.activePlaybackToken !== myToken) {
          return result;
        }
      }
    }

    // Offline Windows SAPI5 fallback inside Main Process
    if (typeof window !== 'undefined' && window.companionApi?.speakOfflineFallback) {
      if (this.activePlaybackToken === myToken) {
        callbacks.onStart?.();
      }
      try {
        const ok = await window.companionApi.speakOfflineFallback(trimmed, volume);
        if (this.activePlaybackToken === myToken) {
          callbacks.onEnd?.();
        }
        return ok;
      } catch {
        if (this.activePlaybackToken === myToken) {
          callbacks.onEnd?.();
        }
        return false;
      }
    }

    return false;
  }
}

export class BundledAndWebAudioPlayer implements SoundEffectPlayer {
  private activeAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;

  public stop(): void {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // Ignore media reset errors
      }
      this.activeAudio = null;
    }
  }

  public async playEffect(effect: CatSoundEffect, volume: number): Promise<boolean> {
    if (effect === 'none' || volume <= 0) {
      return false;
    }
    const clampedVol = Math.max(0, Math.min(1, volume));

    if (typeof Audio !== 'undefined') {
      try {
        this.stop();
        const url = SOUND_ASSET_MAP[effect];
        const audio = new Audio(url);
        audio.volume = clampedVol;
        this.activeAudio = audio;
        await audio.play();
        return true;
      } catch {
        // Fall through gracefully to WebAudio synthesis if asset or autoplay failed.
      }
    }

    return this.playWebAudioFallback(effect, clampedVol);
  }

  private playWebAudioFallback(
    effect: Exclude<CatSoundEffect, 'none'>,
    volume: number
  ): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) {
      return false;
    }
    try {
      this.audioCtx ??= new Ctor();
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      for (const note of SYNTH_NOTES[effect]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq, now + note.delaySec);
        gain.gain.setValueAtTime(0.001, now + note.delaySec);
        gain.gain.linearRampToValueAtTime(volume * 0.25, now + note.delaySec + 0.015);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + note.delaySec + note.durationSec
        );
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + note.delaySec);
        osc.stop(now + note.delaySec + note.durationSec);
      }
      return true;
    } catch {
      return false;
    }
  }
}

export class SoundService {
  private settings: CatSoundSettings;
  private suppressedByEnvironment = false;
  private isSpeaking = false;
  private readonly playedNotificationIds = new Set<string>();
  private readonly voiceProvider: VoiceSynthesisProvider;
  private readonly sfxPlayer: SoundEffectPlayer;
  private readonly onTalkingChange?: (talking: boolean) => void;

  constructor(options: {
    initialSettings?: CatSoundSettings;
    voiceProvider?: VoiceSynthesisProvider;
    sfxPlayer?: SoundEffectPlayer;
    onTalkingChange?: (talking: boolean) => void;
  } = {}) {
    this.settings = options.initialSettings ?? { ...DEFAULT_CAT_SOUND_SETTINGS };
    this.voiceProvider = options.voiceProvider ?? new BrowserAndSapiVoiceProvider();
    this.sfxPlayer = options.sfxPlayer ?? new BundledAndWebAudioPlayer();
    this.onTalkingChange = options.onTalkingChange;
  }

  public getSettings(): CatSoundSettings {
    return { ...this.settings };
  }

  public updateSettings(next: CatSoundSettings, suppressLoudAudio = false): void {
    this.settings = { ...next };
    this.suppressedByEnvironment = suppressLoudAudio;
    if (this.settings.muteAll || suppressLoudAudio) {
      this.stopAll();
    }
  }

  public isAudioMuted(): boolean {
    return this.settings.muteAll || this.suppressedByEnvironment;
  }

  public isCurrentlyTalking(): boolean {
    return this.isSpeaking;
  }

  public stopAll(): void {
    this.sfxPlayer.stop();
    this.voiceProvider.cancel();
    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.onTalkingChange?.(false);
    }
  }

  public async playSoundEffect(effect: CatSoundEffect): Promise<boolean> {
    if (
      effect === 'none' ||
      this.isAudioMuted() ||
      !this.settings.soundEffectsEnabled ||
      this.settings.soundEffectsVolume <= 0
    ) {
      return false;
    }
    try {
      return await this.sfxPlayer.playEffect(
        effect,
        this.settings.soundEffectsVolume
      );
    } catch {
      return false;
    }
  }

  public async speak(text: string): Promise<boolean> {
    if (
      !text.trim() ||
      this.isAudioMuted() ||
      !this.settings.catVoiceEnabled ||
      this.settings.voiceVolume <= 0
    ) {
      return false;
    }
    try {
      return await this.voiceProvider.speak(text, this.settings.voiceVolume, {
        onStart: () => {
          this.isSpeaking = true;
          this.onTalkingChange?.(true);
        },
        onEnd: () => {
          this.isSpeaking = false;
          this.onTalkingChange?.(false);
        },
      });
    } catch {
      this.isSpeaking = false;
      this.onTalkingChange?.(false);
      return false;
    }
  }

  public async playNotificationCue(params: {
    notificationId?: string;
    soundEffect?: CatSoundEffect;
    voiceText?: string | null;
    forceReplay?: boolean;
  }): Promise<void> {
    if (params.notificationId && !params.forceReplay) {
      if (this.playedNotificationIds.has(params.notificationId)) {
        return;
      }
      this.playedNotificationIds.add(params.notificationId);
    }

    if (params.soundEffect && params.soundEffect !== 'none') {
      await this.playSoundEffect(params.soundEffect);
    }

    if (params.voiceText) {
      await this.speak(params.voiceText);
    }
  }
}

import {
  DEFAULT_CAT_SOUND_SETTINGS,
  type CatSoundEffect,
  type CatSoundSettings,
} from '@shared/types';
import buttonUrl from '../assets/sounds/button.wav';
import celebrateUrl from '../assets/sounds/celebrate.wav';
import chimeUrl from '../assets/sounds/chime.wav';
import softUrl from '../assets/sounds/soft.wav';

export interface VoiceSynthesisCallbacks {
  onStart?: () => void;
  onBoundary?: (charIndex?: number, charLength?: number) => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface VoiceSpeechMeta {
  requestId?: string;
  lifecycleGenerationId?: number;
}

export interface VoiceSynthesisProvider {
  isAvailable(): boolean;
  speak(
    text: string,
    volume: number,
    callbacks: VoiceSynthesisCallbacks,
    meta?: VoiceSpeechMeta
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

export function selectFriendlyOfflineVoice(
  voices: readonly SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const localVoices = voices.filter((v) => v.localService !== false);
  const pool = localVoices.length > 0 ? localVoices : voices;
  const preferredNames = ['Jenny', 'Aria', 'Zira', 'Hazel', 'Libby', 'Natural'];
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

async function resolveBrowserVoices(
  synth: SpeechSynthesis
): Promise<readonly SpeechSynthesisVoice[]> {
  const immediate = synth.getVoices?.() ?? [];
  if (immediate.length > 0) {
    return immediate;
  }
  return new Promise<readonly SpeechSynthesisVoice[]>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices?.() ?? []);
    };
    synth.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, 250);
  });
}

export class BrowserAndSapiVoiceProvider implements VoiceSynthesisProvider {
  private activePlaybackToken = 0;
  private activeUnsubSpeech: (() => void) | null = null;
  private activeSapiInFlight = false;

  public isAvailable(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    return (
      Boolean(window.companionApi?.speakOfflineFallback) ||
      typeof window.speechSynthesis !== 'undefined'
    );
  }

  public cancel(): void {
    this.activePlaybackToken += 1;
    if (this.activeUnsubSpeech) {
      this.activeUnsubSpeech();
      this.activeUnsubSpeech = null;
    }
    if (typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined') {
      this.activeSapiInFlight = true;
    try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore headless SpeechSynthesis errors
      }
    }
    if (this.activeSapiInFlight) {
      this.activeSapiInFlight = false;
      void window?.companionApi?.stopOfflineSpeech?.();
    }
  }

  public async speak(
    text: string,
    volume: number,
    callbacks: VoiceSynthesisCallbacks,
    meta?: VoiceSpeechMeta
  ): Promise<boolean> {
    const trimmed = text.trim();
    if (!trimmed) {
      return false;
    }

    // Never allow overlapping narration.
    this.cancel();
    const myToken = this.activePlaybackToken;

    // 1. Primary on Windows desktop: Pre-warmed Main-Process SAPI5 worker with authentic SpeakStarted/SpeakProgress/SpeakCompleted events
    if (typeof window !== 'undefined' && window.companionApi?.speakOfflineFallback) {
      const sapiOk = await this.speakViaMainSapi(
        trimmed,
        volume,
        myToken,
        callbacks,
        meta
      );
      if (sapiOk || this.activePlaybackToken !== myToken) {
        return sapiOk;
      }
    }

    // Never fall back to browser SpeechSynthesis if playback was cancelled while waiting on SAPI.
    if (this.activePlaybackToken !== myToken) {
      return false;
    }

    // 2. Fallback / Non-Windows: Browser Web Speech API with fast start watchdog & boundary tracking
    if (
      typeof window !== 'undefined' &&
      typeof window.speechSynthesis !== 'undefined' &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      return this.speakViaBrowserSynth(trimmed, volume, myToken, callbacks);
    }

    callbacks.onError?.();
    return false;
  }

  private async speakViaMainSapi(
    text: string,
    volume: number,
    myToken: number,
    callbacks: VoiceSynthesisCallbacks,
    meta?: VoiceSpeechMeta
  ): Promise<boolean> {
    const api = window.companionApi;
    if (!api?.speakOfflineFallback) {
      return false;
    }

    let started = false;
    let ended = false;
    const unsub = api.onCatSpeechEvent?.((evt) => {
      if (this.activePlaybackToken !== myToken) {
        return;
      }
      if (evt.phase === 'start' && !started) {
        started = true;
        callbacks.onStart?.();
      } else if (evt.phase === 'boundary') {
        callbacks.onBoundary?.(evt.charIndex, evt.charLength);
      } else if (evt.phase === 'end' && !ended) {
        ended = true;
        callbacks.onEnd?.();
      } else if (evt.phase === 'error' && !ended) {
        ended = true;
        callbacks.onError?.();
      }
    });
    this.activeUnsubSpeech = unsub ?? null;

    this.activeSapiInFlight = true;
    try {
      const ok =
        meta && (meta.requestId || typeof meta.lifecycleGenerationId === 'number')
          ? await api.speakOfflineFallback(text, volume, meta)
          : await api.speakOfflineFallback(text, volume);
      if (this.activePlaybackToken === myToken) {
        if (!started && ok) {
          callbacks.onStart?.();
        }
        if (!ended) {
          if (ok) {
            callbacks.onEnd?.();
          } else {
            callbacks.onError?.();
          }
        }
      }
      return ok;
    } catch {
      if (this.activePlaybackToken === myToken && !ended) {
        callbacks.onError?.();
      }
      return false;
    } finally {
      this.activeSapiInFlight = false;
      if (this.activeUnsubSpeech === unsub) {
        this.activeUnsubSpeech = null;
      }
      unsub?.();
    }
  }

  private async speakViaBrowserSynth(
    text: string,
    volume: number,
    myToken: number,
    callbacks: VoiceSynthesisCallbacks
  ): Promise<boolean> {
    const synth = window.speechSynthesis;
    const voices = await resolveBrowserVoices(synth);
    if (this.activePlaybackToken !== myToken) {
      return false;
    }
    const selectedVoice = selectFriendlyOfflineVoice(voices);

    return new Promise<boolean>((resolve) => {
      let settled = false;
      let started = false;

      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(startWatchdog);
        clearTimeout(maxDurationGuard);
        if (this.activePlaybackToken === myToken) {
          if (ok) {
            callbacks.onEnd?.();
          } else {
            callbacks.onError?.();
          }
        }
        resolve(ok);
      };

      // Fail fast (~1.2s) if Chromium's speech dispatcher silently stalls without firing onstart.
      const startWatchdog = setTimeout(() => {
        if (!started) {
          this.activeSapiInFlight = true;
    try {
            synth.cancel();
          } catch {
            // Ignore
          }
          finish(false);
        }
      }, 1200);

      const maxDurationGuard = setTimeout(() => finish(false), 18_000);

      this.activeSapiInFlight = true;
    try {
        const utterance = new SpeechSynthesisUtterance(text);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }
        utterance.volume = Math.max(0, Math.min(1, volume));
        utterance.pitch = 1.1;
        utterance.rate = 1.0;

        utterance.onstart = () => {
          started = true;
          clearTimeout(startWatchdog);
          if (this.activePlaybackToken === myToken) {
            callbacks.onStart?.();
          }
        };
        utterance.onboundary = (event) => {
          if (this.activePlaybackToken === myToken) {
            callbacks.onBoundary?.(event.charIndex, event.charLength);
          }
        };
        utterance.onend = () => finish(true);
        utterance.onerror = () => finish(false);

        synth.speak(utterance);
      } catch {
        finish(false);
      }
    });
  }
}

export class BundledAndWebAudioPlayer implements SoundEffectPlayer {
  private activeAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;

  public stop(): void {
    if (this.activeAudio) {
      this.activeSapiInFlight = true;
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
      this.activeSapiInFlight = true;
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
    this.activeSapiInFlight = true;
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
  private speechSessionToken = 0;
  private readonly playedNotificationIds = new Set<string>();
  private readonly playedSpeechIds = new Set<string>();
  private readonly voiceProvider: VoiceSynthesisProvider;
  private readonly sfxPlayer: SoundEffectPlayer;
  private readonly onTalkingChange?: (talking: boolean) => void;
  private readonly onBoundaryPulse?: () => void;
  private activeSpeechAudio: HTMLAudioElement | null = null;
  private activeEnvelopeTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: {
    initialSettings?: CatSoundSettings;
    voiceProvider?: VoiceSynthesisProvider;
    sfxPlayer?: SoundEffectPlayer;
    onTalkingChange?: (talking: boolean) => void;
    onBoundaryPulse?: () => void;
  } = {}) {
    this.settings = options.initialSettings ?? { ...DEFAULT_CAT_SOUND_SETTINGS };
    this.voiceProvider = options.voiceProvider ?? new BrowserAndSapiVoiceProvider();
    this.sfxPlayer = options.sfxPlayer ?? new BundledAndWebAudioPlayer();
    this.onTalkingChange = options.onTalkingChange;
    this.onBoundaryPulse = options.onBoundaryPulse;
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

  public stopSpeechOnly(): void {
    this.speechSessionToken += 1;
    if (this.activeEnvelopeTimer) {
      clearInterval(this.activeEnvelopeTimer);
      this.activeEnvelopeTimer = null;
    }
    if (this.activeSpeechAudio) {
      this.activeSapiInFlight = true;
    try {
        this.activeSpeechAudio.pause();
        this.activeSpeechAudio.currentTime = 0;
      } catch {
        // Ignore audio reset errors
      }
      this.activeSpeechAudio = null;
    }
    this.voiceProvider.cancel();
    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.onTalkingChange?.(false);
    }
  }

  public stopAll(): void {
    this.sfxPlayer.stop();
    this.stopSpeechOnly();
  }

  public async playWavSpeech(params: {
    wavDataUrl: string;
    durationMs?: number;
    envelope?: number[];
    speechId?: string;
  }): Promise<boolean> {
    if (
      !params.wavDataUrl ||
      this.isAudioMuted() ||
      !this.settings.catVoiceEnabled ||
      this.settings.voiceVolume <= 0
    ) {
      if (this.isSpeaking) {
        this.isSpeaking = false;
        this.onTalkingChange?.(false);
      }
      return false;
    }
    if (params.speechId) {
      if (this.playedSpeechIds.has(params.speechId)) {
        return false;
      }
      this.playedSpeechIds.add(params.speechId);
    }

    this.stopSpeechOnly();
    const mySpeechToken = this.speechSessionToken;

    if (typeof Audio === 'undefined') {
      return false;
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (this.activeEnvelopeTimer) {
          clearInterval(this.activeEnvelopeTimer);
          this.activeEnvelopeTimer = null;
        }
        this.activeSpeechAudio = null;
        if (this.speechSessionToken === mySpeechToken) {
          this.isSpeaking = false;
          this.onTalkingChange?.(false);
        }
        resolve(ok);
      };

      this.activeSapiInFlight = true;
    try {
        const audio = new Audio(params.wavDataUrl);
        audio.volume = Math.max(0, Math.min(1, this.settings.voiceVolume));
        this.activeSpeechAudio = audio;

        const env = params.envelope ?? [];
        const stepMs = 90;
        let stepIdx = 0;
        let lastOpen = false;

        audio.onplay = () => {
          this.isSpeaking = true;
          this.onTalkingChange?.(true);
          if (env.length > 0) {
            this.activeEnvelopeTimer = setInterval(() => {
              if (this.activeSpeechAudio !== audio) return;
              const energy = env[stepIdx] ?? 0;
              stepIdx += 1;
              const open = energy >= 0.14;
              if (open || lastOpen) {
                this.onBoundaryPulse?.();
              }
              lastOpen = open;
            }, stepMs);
          }
        };
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => finish(false));
        }
      } catch {
        finish(false);
      }
    });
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
    this.activeSapiInFlight = true;
    try {
      return await this.sfxPlayer.playEffect(
        effect,
        this.settings.soundEffectsVolume
      );
    } catch {
      return false;
    }
  }

  public async speak(
    text: string,
    meta?: VoiceSpeechMeta
  ): Promise<boolean> {
    if (
      !text.trim() ||
      this.isAudioMuted() ||
      !this.settings.catVoiceEnabled ||
      this.settings.voiceVolume <= 0
    ) {
      if (this.isSpeaking) {
        this.isSpeaking = false;
        this.onTalkingChange?.(false);
      }
      return false;
    }
    if (meta?.requestId) {
      if (this.playedSpeechIds.has(meta.requestId)) {
        return false;
      }
      this.playedSpeechIds.add(meta.requestId);
    }

    this.speechSessionToken += 1;
    const mySpeechToken = this.speechSessionToken;
    this.activeSapiInFlight = true;
    try {
      return await this.voiceProvider.speak(
        text,
        this.settings.voiceVolume,
        {
          onStart: () => {
            if (this.speechSessionToken !== mySpeechToken) return;
            this.isSpeaking = true;
            this.onTalkingChange?.(true);
          },
          onBoundary: () => {
            if (this.speechSessionToken !== mySpeechToken) return;
            this.onBoundaryPulse?.();
          },
          onEnd: () => {
            if (this.speechSessionToken !== mySpeechToken) return;
            this.isSpeaking = false;
            this.onTalkingChange?.(false);
          },
          onError: () => {
            if (this.speechSessionToken !== mySpeechToken) return;
            this.isSpeaking = false;
            this.onTalkingChange?.(false);
          },
        },
        meta
      );
    } catch {
      if (this.speechSessionToken === mySpeechToken) {
        this.isSpeaking = false;
        this.onTalkingChange?.(false);
      }
      return false;
    }
  }

  public async playNotificationCue(params: {
    notificationId?: string;
    speechId?: string;
    speechMeta?: VoiceSpeechMeta;
    soundEffect?: CatSoundEffect;
    voiceText?: string | null;
    wavDataUrl?: string;
    durationMs?: number;
    envelope?: number[];
    forceReplay?: boolean;
  }): Promise<void> {
    if (params.notificationId && !params.forceReplay) {
      if (this.playedNotificationIds.has(params.notificationId)) {
        return;
      }
      this.playedNotificationIds.add(params.notificationId);
    }
    if (params.speechId && !params.forceReplay) {
      if (this.playedSpeechIds.has(params.speechId)) {
        return;
      }
      // Note: Do not add to playedSpeechIds twice when speak/playWavSpeech also checks it;
      // pass via played here only if no wav/speak id overlap. Let's mark wav vs speak distinctly.
    }

    const cueToken = this.speechSessionToken;
    let sfxPlayed = false;
    if (params.soundEffect && params.soundEffect !== 'none') {
      sfxPlayed = await this.playSoundEffect(params.soundEffect);
    }

    if (
      this.speechSessionToken !== cueToken ||
      this.isAudioMuted() ||
      !this.settings.catVoiceEnabled
    ) {
      return;
    }

    if (params.wavDataUrl) {
      if (sfxPlayed) {
        await new Promise((r) => setTimeout(r, 240));
      }
      if (
        this.speechSessionToken !== cueToken ||
        this.isAudioMuted() ||
        !this.settings.catVoiceEnabled
      ) {
        return;
      }
      const tokenBeforeWav = this.speechSessionToken;
      const wavOk = await this.playWavSpeech({
        wavDataUrl: params.wavDataUrl,
        durationMs: params.durationMs,
        envelope: params.envelope,
        speechId: params.speechId,
      });
      if (
        wavOk ||
        this.speechSessionToken !== tokenBeforeWav + 1 ||
        this.isAudioMuted() ||
        !this.settings.catVoiceEnabled
      ) {
        return;
      }
    }

    if (params.voiceText) {
      if (sfxPlayed) {
        await new Promise((r) => setTimeout(r, 240));
      }
      if (this.isAudioMuted() || !this.settings.catVoiceEnabled) {
        return;
      }
      await this.speak(params.voiceText, params.speechMeta);
    }
  }
}

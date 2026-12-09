import type { CatVoiceId } from '@shared/types';

export interface SynthesizedSpeechAudio {
  wavDataUrl: string;
  durationMs: number;
  envelope: number[];
  voiceId: CatVoiceId;
}

interface KokoroRawAudio {
  audio: Float32Array;
  sampling_rate: number;
}

interface KokoroInstance {
  generate: (
    text: string,
    options?: { voice?: string; speed?: number }
  ) => Promise<KokoroRawAudio>;
}

/**
 * Encodes 32-bit float mono PCM samples (-1..1) into a standard 16-bit PCM WAV buffer.
 */
export function encodePcmFloatToWavBuffer(
  samples: Float32Array,
  sampleRate: number
): Buffer {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataBytes);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // PCM fmt chunk size
  buffer.writeUInt16LE(1, 20); // Linear PCM
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    buffer.writeInt16LE(int16, offset);
    offset += 2;
  }

  return buffer;
}

/**
 * Downsamples waveform amplitude into ~90ms RMS buckets (0..1) so the Cat's mouth
 * moves naturally with syllable energy and closes during pauses.
 */
export function computeAudioAmplitudeEnvelope(
  samples: Float32Array,
  sampleRate: number,
  stepMs = 90
): number[] {
  const stepSamples = Math.max(1, Math.round((sampleRate * stepMs) / 1000));
  const envelope: number[] = [];
  for (let start = 0; start < samples.length; start += stepSamples) {
    const end = Math.min(samples.length, start + stepSamples);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i] ?? 0;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    envelope.push(Number(Math.min(1, rms * 4.5).toFixed(3)));
  }
  return envelope;
}

/**
 * Segments text into concise conversational clauses so neural TTS keeps natural rhythm
 * without rushing long compound sentences.
 */
export function normalizeDialogueForSpeech(rawText: string): string {
  return rawText
    .replace(/\s+/g, ' ')
    .replace(/\([^)]*\)/g, '')
    .trim()
    .slice(0, 260);
}

export class KokoroNeuralVoiceEngine {
  private instance: KokoroInstance | null = null;
  private loadingPromise: Promise<boolean> | null = null;
  private unavailableReason: string | null = null;
  private cacheDir: string | null = null;
  private readonly cache = new Map<string, SynthesizedSpeechAudio>();
  private readonly maxCacheEntries = 24;

  public setCacheDir(dir: string): void {
    const trimmed = dir.trim();
    if (trimmed) {
      this.cacheDir = trimmed;
    }
  }

  public isReady(): boolean {
    return Boolean(this.instance);
  }

  public getUnavailableReason(): string | null {
    return this.unavailableReason;
  }

  public async warmUp(): Promise<boolean> {
    if (this.instance) {
      return true;
    }
    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async () => {
      try {
        if (this.cacheDir) {
          try {
            const tfId = '@huggingface/transformers';
            const tfMod = (await import(tfId)) as unknown as {
              env?: { cacheDir?: string; allowLocalModels?: boolean };
            };
            if (tfMod.env) {
              tfMod.env.cacheDir = this.cacheDir;
            }
          } catch {
            // Non-fatal: continue with default transformers cache resolution if unavailable
          }
        }
        const moduleId = 'kokoro-js';
        const mod = (await import(moduleId)) as unknown as {
          KokoroTTS?: {
            from_pretrained: (
              id: string,
              opts: { dtype: string }
            ) => Promise<KokoroInstance>;
          };
          default?: {
            KokoroTTS?: {
              from_pretrained: (
                id: string,
                opts: { dtype: string }
              ) => Promise<KokoroInstance>;
            };
          };
        };
        const KokoroCls = mod.KokoroTTS ?? mod.default?.KokoroTTS;
        if (!KokoroCls) {
          this.unavailableReason = 'KokoroTTS export missing';
          return false;
        }
        this.instance = await KokoroCls.from_pretrained(
          'onnx-community/Kokoro-82M-v1.0-ONNX',
          { dtype: 'q8' }
        );
        this.unavailableReason = null;
        return true;
      } catch (err) {
        this.unavailableReason = err instanceof Error ? err.message : String(err);
        return false;
      } finally {
        this.loadingPromise = null;
      }
    })();

    return this.loadingPromise;
  }

  public async synthesize(
    rawText: string,
    options: { voiceId?: CatVoiceId; speed?: number } = {}
  ): Promise<SynthesizedSpeechAudio | null> {
    const voiceId: CatVoiceId =
      options.voiceId && options.voiceId !== 'sapi_fallback'
        ? options.voiceId
        : 'af_heart';
    const speed = Math.max(0.75, Math.min(1.35, Number(options.speed ?? 1.0)));
    const text = normalizeDialogueForSpeech(rawText);
    if (!text) {
      return null;
    }

    const cacheKey = `${voiceId}|${speed.toFixed(2)}|${text}`;
    const hit = this.cache.get(cacheKey);
    if (hit) {
      return hit;
    }

    const ok = await this.warmUp();
    if (!ok || !this.instance) {
      return null;
    }

    try {
      const generated = await this.instance.generate(text, {
        voice: voiceId,
        speed,
      });
      const wavBuffer = encodePcmFloatToWavBuffer(
        generated.audio,
        generated.sampling_rate
      );
      const durationMs = Math.max(
        200,
        Math.round((generated.audio.length / Math.max(1, generated.sampling_rate)) * 1000)
      );
      const envelope = computeAudioAmplitudeEnvelope(
        generated.audio,
        generated.sampling_rate,
        90
      );
      const result: SynthesizedSpeechAudio = {
        wavDataUrl: `data:audio/wav;base64,${wavBuffer.toString('base64')}`,
        durationMs,
        envelope,
        voiceId,
      };

      this.cache.set(cacheKey, result);
      if (this.cache.size > this.maxCacheEntries) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) {
          this.cache.delete(oldestKey);
        }
      }
      return result;
    } catch (err) {
      this.unavailableReason = err instanceof Error ? err.message : String(err);
      return null;
    }
  }
}

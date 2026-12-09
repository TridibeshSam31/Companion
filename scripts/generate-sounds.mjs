import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const outDir = resolve(__dirname, '../src/renderer/assets/sounds');

const SAMPLE_RATE = 22_050;

function encodeWavPcm16(samples) {
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buf;
}

function synthNotes(durationSeconds, notes) {
  const totalSamples = Math.floor(SAMPLE_RATE * durationSeconds);
  const out = new Float32Array(totalSamples);

  for (const note of notes) {
    const startSample = Math.floor(note.start * SAMPLE_RATE);
    const lenSamples = Math.floor(note.duration * SAMPLE_RATE);
    for (let i = 0; i < lenSamples && startSample + i < totalSamples; i += 1) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.015);
      const decay = Math.exp(-t * (note.decay ?? 7));
      const amp = (note.gain ?? 0.35) * attack * decay;
      const tone =
        Math.sin(2 * Math.PI * note.freq * t) +
        0.25 * Math.sin(2 * Math.PI * (note.freq * 2) * t);
      out[startSample + i] += amp * tone;
    }
  }
  return out;
}

mkdirSync(outDir, { recursive: true });

// 1. Warm cozy notification chime (C5 -> G5)
writeFileSync(
  resolve(outDir, 'chime.wav'),
  encodeWavPcm16(
    synthNotes(0.6, [
      { freq: 523.25, start: 0.0, duration: 0.35, gain: 0.32, decay: 6.5 },
      { freq: 783.99, start: 0.14, duration: 0.45, gain: 0.32, decay: 5.5 },
    ])
  )
);

// 2. Soft amber button interaction pop
writeFileSync(
  resolve(outDir, 'button.wav'),
  encodeWavPcm16(
    synthNotes(0.09, [
      { freq: 587.33, start: 0.0, duration: 0.08, gain: 0.25, decay: 26 },
    ])
  )
);

// 3. Cheerful goal celebration arpeggio (C5 -> E5 -> G5 -> C6)
writeFileSync(
  resolve(outDir, 'celebrate.wav'),
  encodeWavPcm16(
    synthNotes(0.8, [
      { freq: 523.25, start: 0.0, duration: 0.25, gain: 0.28, decay: 8 },
      { freq: 659.25, start: 0.1, duration: 0.25, gain: 0.28, decay: 8 },
      { freq: 783.99, start: 0.2, duration: 0.28, gain: 0.3, decay: 7 },
      { freq: 1046.5, start: 0.32, duration: 0.48, gain: 0.32, decay: 5 },
    ])
  )
);

// 4. Soft gentle chirp for subtle idle interaction
writeFileSync(
  resolve(outDir, 'soft.wav'),
  encodeWavPcm16(
    synthNotes(0.32, [
      { freq: 440.0, start: 0.0, duration: 0.14, gain: 0.2, decay: 12 },
      { freq: 554.37, start: 0.09, duration: 0.22, gain: 0.2, decay: 10 },
    ])
  )
);

console.log('[generate-sounds] Generated original CC0 PCM WAV effects in', outDir);

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = resolve(rootDir, 'build');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    c = (CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8)) >>> 0;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function renderCatIconPng(size) {
  const rgba = Buffer.alloc(size * size * 4, 0);
  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = a;
  };

  const margin = Math.max(1, Math.round(size * 0.06));
  const corner = Math.max(2, Math.round(size * 0.22));
  for (let y = margin; y < size - margin; y++) {
    for (let x = margin; x < size - margin; x++) {
      const dx = Math.min(x - margin, size - 1 - margin - x);
      const dy = Math.min(y - margin, size - 1 - margin - y);
      if (dx < corner && dy < corner) {
        const distSq = (corner - dx) ** 2 + (corner - dy) ** 2;
        if (distSq > corner * corner) continue;
      }
      setPx(x, y, 17, 19, 25, 255);
    }
  }

  // Warm orange cat head silhouette
  const cx = size * 0.5;
  const cy = size * 0.56;
  const rx = size * 0.27;
  const ry = size * 0.23;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const norm = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (norm <= 1.0) {
        const t = Math.max(0, Math.min(1, (y - (cy - ry)) / (2 * ry)));
        const r = Math.round(251 - t * 17);
        const g = Math.round(146 - t * 44);
        const b = Math.round(60 - t * 38);
        setPx(x, y, r, g, b, 255);
      }
    }
  }

  // Triangular cat ears
  const earBaseY = Math.round(size * 0.42);
  const earPeakY = Math.round(size * 0.17);
  for (let y = earPeakY; y <= earBaseY; y++) {
    const progress = (y - earPeakY) / Math.max(1, earBaseY - earPeakY);
    const halfWidth = Math.max(1, Math.round(progress * size * 0.11));
    const leftCx = Math.round(size * 0.31);
    const rightCx = Math.round(size * 0.69);
    for (let dx = -halfWidth; dx <= halfWidth; dx++) {
      setPx(leftCx + dx, y, 249, 115, 22, 255);
      setPx(rightCx + dx, y, 249, 115, 22, 255);
    }
  }

  // Expressive eyes
  const eyeY = Math.round(size * 0.55);
  const eyeRadius = Math.max(1, Math.round(size * 0.045));
  const leftEyeX = Math.round(size * 0.39);
  const rightEyeX = Math.round(size * 0.61);
  for (let dy = -eyeRadius; dy <= eyeRadius; dy++) {
    for (let dx = -eyeRadius; dx <= eyeRadius; dx++) {
      if (dx * dx + dy * dy <= eyeRadius * eyeRadius) {
        setPx(leftEyeX + dx, eyeY + dy, 17, 19, 25, 255);
        setPx(rightEyeX + dx, eyeY + dy, 17, 19, 25, 255);
      }
    }
  }

  // Pink nose
  const noseY = Math.round(size * 0.63);
  const noseR = Math.max(1, Math.round(size * 0.025));
  for (let dy = -noseR; dy <= noseR; dy++) {
    for (let dx = -noseR; dx <= noseR; dx++) {
      setPx(Math.round(cx) + dx, noseY + dy, 253, 164, 175, 255);
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (stride + 1);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildMultiSizeIco(pngBuffersWithSize) {
  const count = pngBuffersWithSize.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;
  for (const { size, png } of pngBuffersWithSize) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([
    header,
    ...dirEntries,
    ...pngBuffersWithSize.map((item) => item.png),
  ]);
}

mkdirSync(buildDir, { recursive: true });
const sizes = [16, 24, 32, 48, 64, 128, 256];
const entries = sizes.map((size) => ({ size, png: renderCatIconPng(size) }));
const ico = buildMultiSizeIco(entries);
const png256 = entries[entries.length - 1].png;

writeFileSync(resolve(buildDir, 'icon.ico'), ico);
writeFileSync(resolve(buildDir, 'icon.png'), png256);
console.log('[generate-icons] Wrote build/icon.ico and build/icon.png');

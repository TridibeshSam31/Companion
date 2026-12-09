import { build } from 'esbuild';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const extDir = resolve(rootDir, 'extension');
const extDistDir = resolve(extDir, 'dist');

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

function generateCatIconPng(size) {
  const rgba = Buffer.alloc(size * size * 4, 0);
  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = a;
  };

  const margin = Math.max(1, Math.round(size * 0.08));
  for (let y = margin; y < size - margin; y++) {
    for (let x = margin; x < size - margin; x++) {
      setPx(x, y, 22, 25, 34, 255);
    }
  }

  const headLeft = Math.round(size * 0.22);
  const headRight = Math.round(size * 0.78);
  const headTop = Math.round(size * 0.34);
  const headBottom = Math.round(size * 0.78);

  for (let y = headTop; y <= headBottom; y++) {
    for (let x = headLeft; x <= headRight; x++) {
      setPx(x, y, 249, 115, 22, 255);
    }
  }

  const earTop = Math.round(size * 0.18);
  for (let y = earTop; y < headTop; y++) {
    const span = Math.max(1, Math.round(((y - earTop) / Math.max(1, headTop - earTop)) * size * 0.18));
    for (let dx = 0; dx < span; dx++) {
      setPx(headLeft + dx, y, 251, 146, 60, 255);
      setPx(headRight - dx, y, 251, 146, 60, 255);
    }
  }

  const eyeY = Math.round(size * 0.52);
  const eyeRadius = Math.max(1, Math.round(size * 0.05));
  for (let dy = -eyeRadius; dy <= eyeRadius; dy++) {
    for (let dx = -eyeRadius; dx <= eyeRadius; dx++) {
      setPx(Math.round(size * 0.38) + dx, eyeY + dy, 17, 19, 25, 255);
      setPx(Math.round(size * 0.62) + dx, eyeY + dy, 17, 19, 25, 255);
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

export async function buildExtension() {
  mkdirSync(resolve(extDistDir, 'icons'), { recursive: true });
  mkdirSync(resolve(extDir, 'public/icons'), { recursive: true });

  await Promise.all([
    build({
      entryPoints: [resolve(extDir, 'src/background/service-worker.ts')],
      outfile: resolve(extDistDir, 'background.js'),
      bundle: true,
      platform: 'browser',
      format: 'esm',
      target: 'chrome120',
      tsconfig: resolve(extDir, 'tsconfig.json'),
      sourcemap: true,
    }),
    build({
      entryPoints: [resolve(extDir, 'src/popup/main.tsx')],
      outfile: resolve(extDistDir, 'popup.js'),
      bundle: true,
      platform: 'browser',
      format: 'esm',
      target: 'chrome120',
      tsconfig: resolve(extDir, 'tsconfig.json'),
      sourcemap: true,
    }),
  ]);

  copyFileSync(resolve(extDir, 'manifest.json'), resolve(extDistDir, 'manifest.json'));
  copyFileSync(resolve(extDir, 'src/popup/index.html'), resolve(extDistDir, 'popup.html'));
  copyFileSync(resolve(extDir, 'src/popup/popup.css'), resolve(extDistDir, 'popup.css'));

  for (const size of [16, 48, 128]) {
    const png = generateCatIconPng(size);
    writeFileSync(resolve(extDir, 'public/icons', `icon${size}.png`), png);
    writeFileSync(resolve(extDistDir, 'icons', `icon${size}.png`), png);
  }

  console.log(`[build-extension] Built Chrome MV3 extension at ${extDistDir}`);
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  buildExtension().catch((err) => {
    console.error('[build-extension] Failed:', err);
    process.exit(1);
  });
}

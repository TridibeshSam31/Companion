import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function buildElectron() {
  mkdirSync(resolve(rootDir, 'dist/main'), { recursive: true });
  mkdirSync(resolve(rootDir, 'dist/preload'), { recursive: true });

  await Promise.all([
    build({
      entryPoints: [resolve(rootDir, 'src/main/index.ts')],
      outfile: resolve(rootDir, 'dist/main/index.js'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      external: [
        'electron',
        'electron-updater',
        'kokoro-js',
        '@huggingface/transformers',
        'onnxruntime-node',
        'onnxruntime-web',
        'phonemizer',
        'sharp',
      ],
      tsconfig: resolve(rootDir, 'tsconfig.electron.json'),
      sourcemap: true,
    }),
    // Preload MUST be a single-file CJS bundle so Electron sandbox:true works without relative require() calls.
    build({
      entryPoints: [resolve(rootDir, 'src/preload/index.ts')],
      outfile: resolve(rootDir, 'dist/preload/index.js'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      external: [
        'electron',
        'electron-updater',
        'kokoro-js',
        '@huggingface/transformers',
        'onnxruntime-node',
        'onnxruntime-web',
        'phonemizer',
        'sharp',
      ],
      tsconfig: resolve(rootDir, 'tsconfig.electron.json'),
      sourcemap: true,
    }),
  ]);

  // Stage sql.js WASM next to dist/main/index.js so production & packaged Electron find it reliably.
  const wasmSrc = require.resolve('sql.js/dist/sql-wasm.wasm');
  copyFileSync(wasmSrc, resolve(rootDir, 'dist/main/sql-wasm.wasm'));
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  buildElectron().catch((error) => {
    console.error('[build-electron] Failed:', error);
    process.exit(1);
  });
}

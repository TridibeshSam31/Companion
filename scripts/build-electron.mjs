import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
      external: ['electron'],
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
      external: ['electron'],
      tsconfig: resolve(rootDir, 'tsconfig.electron.json'),
      sourcemap: true,
    }),
  ]);
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  buildElectron().catch((error) => {
    console.error('[build-electron] Failed:', error);
    process.exit(1);
  });
}

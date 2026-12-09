import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveCargoToolchain } from './build-rust.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rustDir = resolve(rootDir, 'native/activity-monitor');

const { cargoExe, env } = resolveCargoToolchain();

const res = spawnSync(cargoExe, ['test'], {
  cwd: rustDir,
  env,
  stdio: 'inherit',
});

if (res.error) {
  throw res.error;
}
process.exit(res.status ?? 1);

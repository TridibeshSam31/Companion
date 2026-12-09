import { spawnSync } from 'node:child_process';
import { resolveCargoToolchain, RUST_CRATES } from './build-rust.mjs';

const { cargoExe, env } = resolveCargoToolchain();

for (const crate of RUST_CRATES) {
  const res = spawnSync(cargoExe, ['test'], {
    cwd: crate.dir,
    env,
    stdio: 'inherit',
  });

  if (res.error) {
    throw res.error;
  }
  if ((res.status ?? 1) !== 0) {
    process.exit(res.status ?? 1);
  }
}

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distNativeDir = resolve(rootDir, 'dist/native');

export const RUST_CRATES = [
  {
    dir: resolve(rootDir, 'native/activity-monitor'),
    binaryName: 'companion-activity-monitor.exe',
  },
  {
    dir: resolve(rootDir, 'native/native-host'),
    binaryName: 'companion-native-host.exe',
  },
];

export function resolveCargoToolchain() {
  const userHome = process.env.USERPROFILE || process.env.HOME || '';
  const gnuBin = resolve(userHome, '.rustup/toolchains/stable-x86_64-pc-windows-gnu/bin');
  const msvcBin = resolve(userHome, '.rustup/toolchains/stable-x86_64-pc-windows-msvc/bin');
  const cargoHomeBin = resolve(userHome, '.cargo/bin');
  const mingwBin = 'C:\\msys64\\mingw64\\bin';

  const useGnuToolchain =
    existsSync(resolve(gnuBin, 'cargo.exe')) && existsSync(mingwBin);

  const preferredBins = useGnuToolchain
    ? [gnuBin, mingwBin]
    : [cargoHomeBin, msvcBin];

  const pathEntries = [
    ...preferredBins,
    process.env.PATH || '',
  ].filter(Boolean);

  const cargoExe = useGnuToolchain
    ? resolve(gnuBin, 'cargo.exe')
    : existsSync(resolve(cargoHomeBin, 'cargo.exe'))
      ? resolve(cargoHomeBin, 'cargo.exe')
      : existsSync(resolve(msvcBin, 'cargo.exe'))
        ? resolve(msvcBin, 'cargo.exe')
        : 'cargo';

  const env = {
    ...process.env,
    PATH: pathEntries.join(';'),
  };
  if (process.env.SSL_CERT_FILE && !env.CARGO_HTTP_CAINFO) {
    env.CARGO_HTTP_CAINFO = process.env.SSL_CERT_FILE;
  }
  if (!env.CARGO_HTTP_CHECK_REVOKE) {
    env.CARGO_HTTP_CHECK_REVOKE = 'false';
  }

  return { cargoExe, env, useGnuToolchain };
}

export function buildRustSidecar(mode = 'release') {
  const { cargoExe, env } = resolveCargoToolchain();
  const args = ['build'];
  if (mode === 'release') {
    args.push('--release');
  }

  mkdirSync(distNativeDir, { recursive: true });

  for (const crate of RUST_CRATES) {
    const result = spawnSync(cargoExe, args, {
      cwd: crate.dir,
      env,
      stdio: 'inherit',
    });

    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      throw new Error(`cargo build in ${crate.dir} exited with code ${result.status}`);
    }

    const builtExe = resolve(crate.dir, 'target', mode, crate.binaryName);
    if (!existsSync(builtExe)) {
      throw new Error(`Expected Rust binary not found at ${builtExe}`);
    }

    const destExe = resolve(distNativeDir, crate.binaryName);
    const alreadyMatches =
      existsSync(destExe) && readFileSync(builtExe).equals(readFileSync(destExe));
    if (!alreadyMatches) {
      copyFileSync(builtExe, destExe);
      console.log(`[build-rust] Built and staged ${destExe}`);
    } else {
      console.log(`[build-rust] Up-to-date ${destExe}`);
    }
  }
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  buildRustSidecar('release');
}

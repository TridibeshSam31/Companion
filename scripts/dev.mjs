import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { buildElectron } from './build-electron.mjs';
import { buildRustSidecar } from './build-rust.mjs';

const require = createRequire(import.meta.url);
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEV_URL = 'http://localhost:5173';

function waitForServer(url, timeoutMs = 15000) {
  const startedAt = Date.now();
  return new Promise((resolvePromise, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolvePromise();
      });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`Timed out waiting for Vite server at ${url}`));
          return;
        }
        setTimeout(attempt, 200);
      });
    };
    attempt();
  });
}

async function start() {
  if (!existsSync(resolve(rootDir, 'dist/native/companion-activity-monitor.exe'))) {
    buildRustSidecar('release');
  }
  await buildElectron();

  const viteServer = await createServer({
    configFile: resolve(rootDir, 'vite.config.ts'),
  });
  await viteServer.listen();
  await waitForServer(DEV_URL);

  // Resolve the electron executable directly so Windows paths with spaces work without shell: true.
  const electronBin = require('electron');

  // Clear ELECTRON_RUN_AS_NODE if inherited from an Electron-hosted IDE terminal (e.g., VS Code),
  // otherwise Electron runs as plain Node and require('electron') returns a path string instead of APIs.
  const childEnv = {
    ...process.env,
    VITE_DEV_SERVER_URL: DEV_URL,
  };
  delete childEnv.ELECTRON_RUN_AS_NODE;

  const child = spawn(electronBin, ['.'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: false,
    env: childEnv,
  });

  const cleanup = async () => {
    if (!child.killed) {
      child.kill();
    }
    await viteServer.close();
  };

  child.on('exit', async (code) => {
    await viteServer.close();
    process.exit(code ?? 0);
  });

  process.on('SIGINT', async () => {
    await cleanup();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    await cleanup();
    process.exit(0);
  });
}

start().catch((error) => {
  console.error('[dev] Failed to start:', error);
  process.exit(1);
});

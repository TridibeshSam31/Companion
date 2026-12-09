import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Resolve electron.exe directly so Windows user folders containing spaces spawn cleanly without shell: true.
const electronBin = require('electron');

// Clear ELECTRON_RUN_AS_NODE if inherited from an Electron-hosted IDE terminal (e.g., VS Code),
// otherwise Electron launches as plain Node without app/BrowserWindow APIs.
const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBin, ['.'], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: false,
  env: childEnv,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

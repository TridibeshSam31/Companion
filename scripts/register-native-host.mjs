import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOST_NAME = 'com.companion.native_host';
const REG_KEY = `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST_NAME}`;

function printUsage() {
  console.log(
    'Usage:\n  node scripts/register-native-host.mjs --extension-id <32-char-id>\n  node scripts/register-native-host.mjs --unregister'
  );
}

const args = process.argv.slice(2);
const unregister = args.includes('--unregister');
const idIndex = args.indexOf('--extension-id');
const extensionId = idIndex >= 0 ? args[idIndex + 1] : undefined;

const appData = process.env.APPDATA || resolve(process.env.USERPROFILE || '.', 'AppData/Roaming');
const manifestPath = join(appData, 'companion', 'native-messaging', `${HOST_NAME}.json`);

if (unregister) {
  if (existsSync(manifestPath)) {
    rmSync(manifestPath, { force: true });
  }
  if (process.platform === 'win32') {
    try {
      execFileSync('reg.exe', ['delete', REG_KEY, '/f'], { stdio: 'inherit' });
    } catch {
      // Ignore if missing.
    }
  }
  console.log('[register-native-host] Unregistered Native Messaging Host.');
  process.exit(0);
}

if (!extensionId || !/^[a-p]{32}$/.test(extensionId.trim())) {
  console.error('[register-native-host] Error: valid 32-character Chrome Extension ID ([a-p]{32}) is required.');
  printUsage();
  process.exit(1);
}

const hostExe = resolve(rootDir, 'dist/native/companion-native-host.exe');
if (!existsSync(hostExe)) {
  console.error(`[register-native-host] Missing ${hostExe}. Run "npm run build:rust" first.`);
  process.exit(1);
}

const manifest = {
  name: HOST_NAME,
  description: 'COMPANION Browser Native Messaging Host',
  path: hostExe,
  type: 'stdio',
  allowed_origins: [`chrome-extension://${extensionId.trim()}/`],
};

mkdirSync(dirname(manifestPath), { recursive: true });
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

if (process.platform === 'win32') {
  execFileSync('reg.exe', ['add', REG_KEY, '/ve', '/t', 'REG_SZ', '/d', manifestPath, '/f'], {
    stdio: 'inherit',
  });
}

console.log(`[register-native-host] Registered ${manifestPath}`);

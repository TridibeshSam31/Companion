import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const NATIVE_HOST_NAME = 'com.companion.native_host';
export const CHROME_REG_KEY = `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`;

export interface NativeHostManifest {
  name: string;
  description: string;
  path: string;
  type: 'stdio';
  allowed_origins: string[];
}

export function isValidChromeExtensionId(extensionId: string): boolean {
  return /^[a-p]{32}$/.test(extensionId.trim());
}

export function resolveNativeHostBinaryPath(appRootDir: string): string {
  const packaged =
    typeof process.resourcesPath === 'string'
      ? resolve(process.resourcesPath, 'bin/companion-native-host.exe')
      : '';
  const candidates = [
    packaged,
    resolve(appRootDir, 'dist/native/companion-native-host.exe'),
    resolve(appRootDir, 'native/native-host/target/release/companion-native-host.exe'),
  ].filter(Boolean);

  for (const c of candidates) {
    if (existsSync(c)) {
      return c;
    }
  }
  return candidates[1] ?? resolve(appRootDir, 'dist/native/companion-native-host.exe');
}

export function buildNativeHostManifest(
  hostExePath: string,
  extensionId: string
): NativeHostManifest {
  const trimmedId = extensionId.trim();
  if (!isValidChromeExtensionId(trimmedId)) {
    throw new Error(
      'Invalid Chrome Extension ID (must be 32 lowercase characters a-p from chrome://extensions).'
    );
  }
  return {
    name: NATIVE_HOST_NAME,
    description: 'COMPANION Browser Native Messaging Host',
    path: resolve(hostExePath),
    type: 'stdio',
    allowed_origins: [`chrome-extension://${trimmedId}/`],
  };
}

export function writeNativeHostManifestFile(
  manifestPath: string,
  hostExePath: string,
  extensionId: string
): NativeHostManifest {
  const manifest = buildNativeHostManifest(hostExePath, extensionId);
  mkdirSync(dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
}

export function isNativeHostManifestPresent(manifestPath: string): boolean {
  if (!existsSync(manifestPath)) {
    return false;
  }
  try {
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8')) as Partial<NativeHostManifest>;
    return (
      parsed.name === NATIVE_HOST_NAME &&
      Array.isArray(parsed.allowed_origins) &&
      parsed.allowed_origins.length > 0 &&
      typeof parsed.path === 'string' &&
      parsed.path.length > 0
    );
  } catch {
    return false;
  }
}

export function registerNativeMessagingHostWindows(options: {
  manifestPath: string;
  hostExePath: string;
  extensionId: string;
}): { ok: boolean; manifestPath: string; message: string } {
  writeNativeHostManifestFile(
    options.manifestPath,
    options.hostExePath,
    options.extensionId
  );

  if (process.platform !== 'win32') {
    return {
      ok: true,
      manifestPath: options.manifestPath,
      message: 'Manifest written (Windows registry registration skipped on non-Windows OS).',
    };
  }

  execFileSync('reg.exe', [
    'add',
    CHROME_REG_KEY,
    '/ve',
    '/t',
    'REG_SZ',
    '/d',
    resolve(options.manifestPath),
    '/f',
  ]);

  return {
    ok: true,
    manifestPath: options.manifestPath,
    message: `Registered Chrome Native Messaging Host in ${CHROME_REG_KEY}.`,
  };
}

export function unregisterNativeMessagingHostWindows(manifestPath?: string): void {
  if (manifestPath && existsSync(manifestPath)) {
    rmSync(manifestPath, { force: true });
  }
  if (process.platform === 'win32') {
    try {
      execFileSync('reg.exe', ['delete', CHROME_REG_KEY, '/f']);
    } catch {
      // Ignore if registry key did not exist.
    }
  }
}

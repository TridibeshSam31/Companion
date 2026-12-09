import { shell, type BrowserWindow, type WebPreferences } from 'electron';

export function getSecureWebPreferences(
  preloadPath: string,
  overrides: Partial<WebPreferences> = {}
): WebPreferences {
  return {
    ...overrides,
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
  };
}

export function isAllowedNavigationUrl(
  targetUrl: string,
  devServerUrl?: string
): boolean {
  try {
    const parsed = new URL(targetUrl);
    if (devServerUrl) {
      const devOrigin = new URL(devServerUrl).origin;
      return parsed.origin === devOrigin;
    }
    return parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

export function isAllowedExternalUrl(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function openSafeExternalUrl(targetUrl: string): Promise<boolean> {
  if (!isAllowedExternalUrl(targetUrl)) {
    return false;
  }
  await shell.openExternal(targetUrl);
  return true;
}

export function attachWindowSecurityGuards(
  win: BrowserWindow,
  devServerUrl?: string
): void {
  // Never allow renderer windows to spawn arbitrary popup windows.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedNavigationUrl(targetUrl, devServerUrl)) {
      event.preventDefault();
    }
  });
}

export function buildContentSecurityPolicy(devServerUrl?: string): string {
  if (devServerUrl) {
    const devOrigin = new URL(devServerUrl).origin;
    const wsOrigin = devOrigin.replace(/^http/, 'ws');
    return [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' ${devOrigin}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: ${devOrigin}`,
      `media-src 'self' data: ${devOrigin}`,
      `font-src 'self' data: ${devOrigin}`,
      `connect-src 'self' ${devOrigin} ${wsOrigin}`,
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
  }

  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "media-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

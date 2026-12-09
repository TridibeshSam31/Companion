// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build as viteBuild } from 'vite';
import { describe, expect, it } from 'vitest';

const rootDir = resolve(__dirname, '../..');

describe('Production Build Output & Security Verification', () => {
  it(
    'builds Electron main, sandboxed preload, and renderer bundles with strict CSP',
    async () => {
      execFileSync(process.execPath, [resolve(rootDir, 'scripts/build-electron.mjs')], {
        cwd: rootDir,
        stdio: 'pipe',
      });
      await viteBuild({
        configFile: resolve(rootDir, 'vite.config.ts'),
        logLevel: 'silent',
      });
      execFileSync(process.execPath, [resolve(rootDir, 'scripts/build-extension.mjs')], {
        cwd: rootDir,
        stdio: 'pipe',
      });

      const mainOut = resolve(rootDir, 'dist/main/index.js');
      const wasmOut = resolve(rootDir, 'dist/main/sql-wasm.wasm');
      const preloadOut = resolve(rootDir, 'dist/preload/index.js');
      const dashboardHtmlPath = resolve(rootDir, 'dist/renderer/index.html');
      const petHtmlPath = resolve(rootDir, 'dist/renderer/pet.html');
      const bubbleHtmlPath = resolve(rootDir, 'dist/renderer/bubble.html');
      const extManifestPath = resolve(rootDir, 'extension/dist/manifest.json');
      const extBgPath = resolve(rootDir, 'extension/dist/background.js');
      const extPopupPath = resolve(rootDir, 'extension/dist/popup.js');
      const extPopupHtmlPath = resolve(rootDir, 'extension/dist/popup.html');

      expect(existsSync(mainOut)).toBe(true);
      expect(existsSync(wasmOut)).toBe(true);
      expect(existsSync(preloadOut)).toBe(true);
      expect(existsSync(dashboardHtmlPath)).toBe(true);
      expect(existsSync(petHtmlPath)).toBe(true);
      expect(existsSync(bubbleHtmlPath)).toBe(true);
      expect(existsSync(extManifestPath)).toBe(true);
      expect(existsSync(extBgPath)).toBe(true);
      expect(existsSync(extPopupPath)).toBe(true);
      expect(existsSync(extPopupHtmlPath)).toBe(true);

      const extManifest = JSON.parse(readFileSync(extManifestPath, 'utf-8')) as {
        manifest_version: number;
        version: string;
        version_name?: string;
        incognito: string;
        permissions: string[];
      };
      expect(extManifest.manifest_version).toBe(3);
      expect(extManifest.version).toBe('0.4.0');
      expect(extManifest.version_name).toBe('0.4.0 Beta');
      expect(extManifest.incognito).toBe('not_allowed');
      expect(extManifest.permissions).toEqual(
        expect.arrayContaining(['tabs', 'storage', 'nativeMessaging', 'idle']),
      );

      const extZipPath = resolve(
        rootDir,
        `dist/extension/companion-chrome-extension-${extManifest.version}-beta.zip`
      );
      expect(existsSync(extZipPath)).toBe(true);
      const zipBuf = readFileSync(extZipPath);
      expect(zipBuf.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));

      const preloadSource = readFileSync(preloadOut, 'utf-8');
      expect(preloadSource).toContain('companionApi');
      // Ensure preload was bundled into a single CJS file without relative require() calls for sandbox:true.
      expect(preloadSource).not.toMatch(/require\(["']\.\//);

      const dashboardHtml = readFileSync(dashboardHtmlPath, 'utf-8');
      const petHtml = readFileSync(petHtmlPath, 'utf-8');
      const bubbleHtml = readFileSync(bubbleHtmlPath, 'utf-8');

      for (const html of [dashboardHtml, petHtml, bubbleHtml]) {
        expect(html).not.toContain('__COMPANION_CSP__');
        expect(html).toContain("script-src 'self';");
        expect(html).toContain("media-src 'self' data:;");
        expect(html).not.toContain("script-src 'self' 'unsafe-inline'");
        expect(html).not.toContain('localhost:5173');
      }

      expect(petHtml).toContain('background: transparent !important');
      expect(bubbleHtml).toContain('background: transparent !important');
    },
    30000
  );
});

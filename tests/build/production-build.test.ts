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

      const mainOut = resolve(rootDir, 'dist/main/index.js');
      const wasmOut = resolve(rootDir, 'dist/main/sql-wasm.wasm');
      const preloadOut = resolve(rootDir, 'dist/preload/index.js');
      const dashboardHtmlPath = resolve(rootDir, 'dist/renderer/index.html');
      const petHtmlPath = resolve(rootDir, 'dist/renderer/pet.html');

      expect(existsSync(mainOut)).toBe(true);
      expect(existsSync(wasmOut)).toBe(true);
      expect(existsSync(preloadOut)).toBe(true);
      expect(existsSync(dashboardHtmlPath)).toBe(true);
      expect(existsSync(petHtmlPath)).toBe(true);

      const preloadSource = readFileSync(preloadOut, 'utf-8');
      expect(preloadSource).toContain('companionApi');
      // Ensure preload was bundled into a single CJS file without relative require() calls for sandbox:true.
      expect(preloadSource).not.toMatch(/require\(["']\.\//);

      const dashboardHtml = readFileSync(dashboardHtmlPath, 'utf-8');
      const petHtml = readFileSync(petHtmlPath, 'utf-8');

      for (const html of [dashboardHtml, petHtml]) {
        expect(html).not.toContain('__COMPANION_CSP__');
        expect(html).toContain("script-src 'self';");
        expect(html).not.toContain("script-src 'self' 'unsafe-inline'");
        expect(html).not.toContain('localhost:5173');
      }

      expect(petHtml).toContain('background: transparent !important');
    },
    30000
  );
});

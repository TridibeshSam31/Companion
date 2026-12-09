// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import { SessionEngine } from '../../src/main/monitoring/session-engine';
import { BrowserSessionEngine } from '../../src/main/monitoring/browser-session-engine';
import { BrowserPipeServer } from '../../src/main/browser/named-pipe-server';
import {
  buildNativeHostManifest,
  isValidChromeExtensionId,
} from '../../src/main/browser/native-host-registration';
import { resolveTargetClassification } from '../../src/main/monitoring/classification-engine';
import {
  extractDomainFromUrl,
  isValidNormalizedDomain,
  matchesDomainPattern,
  normalizeDomainHostname,
} from '../../src/shared/domain';
import { parseBrowserEvent } from '../../src/shared/browser-protocol';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows handle cleanup delays
      }
    }
  }
});

describe('Domain Normalization & Validation', () => {
  it('extracts normalized hostnames and rejects restricted/invalid URLs', () => {
    expect(extractDomainFromUrl('https://github.com/user/repo?tab=repositories#top')).toEqual({
      valid: true,
      domain: 'github.com',
    });
    expect(extractDomainFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      valid: true,
      domain: 'youtube.com',
    });
    expect(extractDomainFromUrl('https://docs.google.com/document/d/123/edit')).toEqual({
      valid: true,
      domain: 'docs.google.com',
    });
    expect(extractDomainFromUrl('chrome://settings/')).toEqual({
      valid: false,
      domain: null,
      reason: 'restricted',
    });
    expect(extractDomainFromUrl('about:blank')).toEqual({
      valid: false,
      domain: null,
      reason: 'restricted',
    });
    expect(extractDomainFromUrl('file:///C:/secret.txt')).toEqual({
      valid: false,
      domain: null,
      reason: 'restricted',
    });
    expect(extractDomainFromUrl('not-a-valid-url')).toEqual({
      valid: false,
      domain: null,
      reason: 'invalid',
    });

    expect(normalizeDomainHostname('WWW.StackOverflow.COM.')).toBe('stackoverflow.com');
    expect(isValidNormalizedDomain('github.com')).toBe(true);
    expect(isValidNormalizedDomain('localhost')).toBe(true);
    expect(isValidNormalizedDomain('bad domain!')).toBe(false);
    expect(matchesDomainPattern('docs.github.com', '*.github.com')).toBe(true);
    expect(matchesDomainPattern('github.com', '*.github.com')).toBe(true);
    expect(matchesDomainPattern('docs.github.com', 'github.com')).toBe(false);
    expect(matchesDomainPattern('notgithub.com', '*.github.com')).toBe(false);
  });

  it('validates browser protocol events strictly and rejects full URLs or bad payloads', () => {
    const valid = parseBrowserEvent({
      protocol_version: 1,
      event_id: 'evt-1',
      type: 'browser_domain_changed',
      timestamp: '2026-12-09T09:00:00.000Z',
      payload: {
        browser: 'chrome',
        domain: 'github.com',
        window_focused: true,
        tab_active: true,
      },
    });
    expect(valid.ok).toBe(true);
    if (valid.ok && valid.event.type === 'browser_domain_changed') {
      expect(valid.event.payload.domain).toBe('github.com');
    }

    // Full URL with path/query MUST be rejected by strict domain-only validator
    const fullUrlRejected = parseBrowserEvent({
      protocol_version: 1,
      event_id: 'evt-full-url',
      type: 'browser_domain_changed',
      timestamp: '2026-12-09T09:00:00.000Z',
      payload: {
        browser: 'chrome',
        domain: 'https://github.com/user/repo?secret=1',
        window_focused: true,
        tab_active: true,
      },
    });
    expect(fullUrlRejected.ok).toBe(false);

    // Wrong protocol version
    expect(
      parseBrowserEvent({
        protocol_version: 99,
        event_id: 'evt-2',
        type: 'browser_connected',
        timestamp: '2026-12-09T09:00:00.000Z',
        payload: { browser: 'chrome' },
      }).ok,
    ).toBe(false);

    // Missing domain
    expect(
      parseBrowserEvent({
        protocol_version: 1,
        event_id: 'evt-3',
        type: 'browser_domain_changed',
        timestamp: '2026-12-09T09:00:00.000Z',
        payload: { browser: 'chrome', domain: '', window_focused: true, tab_active: true },
      }).ok,
    ).toBe(false);
  });
});

describe('Native Host Manifest & Authenticated Named Pipe Server', () => {
  it('validates Chrome extension IDs strictly and builds valid Native Host manifests', () => {
    const validId = 'abcdefghijklmnopabcdefghijklmnop';
    expect(isValidChromeExtensionId(validId)).toBe(true);
    expect(isValidChromeExtensionId('not-valid')).toBe(false);

    const manifest = buildNativeHostManifest(
      'C:\\Program Files\\Companion\\companion-native-host.exe',
      validId,
    );
    expect(manifest.type).toBe('stdio');
    expect(manifest.allowed_origins).toEqual([`chrome-extension://${validId}/`]);
  });

  it('authenticates valid pipe clients with random secret and rejects bad tokens', async () => {
    const dir = makeTempDir('companion-pipe-');
    const receivedEvents: string[] = [];

    const pipeServer = new BrowserPipeServer({
      userDataDir: dir,
      onBrowserEvent: (event) => {
        receivedEvents.push(event.event_id);
      },
      onControlCommand: vi.fn(),
      getStatusPayload: () => ({
        type: 'companion_status',
        connected: true,
        tracking_enabled: true,
        browser_tracking_enabled: true,
        paused: false,
        today_browser_seconds: 120,
        excluded_domains: ['bank.example.com'],
      }),
    });

    await pipeServer.start();

    try {
      const authJson = JSON.parse(readFileSync(pipeServer.getAuthFilePath(), 'utf8')) as {
        pipeName: string;
        authToken: string;
      };
      expect(authJson.authToken).toBe(pipeServer.getAuthToken());

      // 1. Bad token should close the socket immediately
      await new Promise<void>((resolve) => {
        const badClient = net.connect(authJson.pipeName, () => {
          badClient.write(
            JSON.stringify({
              protocol_version: 1,
              type: 'host_hello',
              auth_token: 'wrong-token',
            }) + '\n',
          );
        });
        badClient.once('close', () => resolve());
        badClient.once('error', () => resolve());
      });

      // 2. Valid token receives status push and delivers browser events
      await new Promise<void>((resolve, reject) => {
        const client = net.connect(authJson.pipeName, () => {
          client.write(
            JSON.stringify({
              protocol_version: 1,
              type: 'host_hello',
              auth_token: authJson.authToken,
            }) + '\n',
          );
        });

        let gotStatus = false;
        client.setEncoding('utf8');
        client.on('data', (chunk: string) => {
          if (chunk.includes('companion_status') && !gotStatus) {
            gotStatus = true;
            client.write(
              JSON.stringify({
                protocol_version: 1,
                event_id: 'pipe-evt-1',
                type: 'browser_connected',
                timestamp: '2026-12-09T09:00:00.000Z',
                payload: { browser: 'chrome' },
              }) + '\n',
            );
            setTimeout(() => {
              client.end();
              resolve();
            }, 50);
          }
        });
        client.once('error', reject);
      });

      expect(receivedEvents).toEqual(['pipe-evt-1']);
    } finally {
      await pipeServer.stop();
    }
  });
});

describe('BrowserSessionEngine, SQLite v2, Classification, & Goal Mapping', () => {
  it('enforces parent-child interval attribution without double counting Chrome + domains', async () => {
    const dir = makeTempDir('companion-db-');
    const db = new CompanionSqliteDatabase(join(dir, 'companion.db'));
    await db.initialize();

    let monoMs = 0;
    let currentIso = '2026-12-09T09:00:00.000Z';
    const clock = {
      monotonicMs: () => monoMs,
      nowIso: () => currentIso,
    };

    let browserEngine: BrowserSessionEngine | null = null;
    const sessionEngine = new SessionEngine(db, clock, (endedAtIso, endReason) => {
      browserEngine?.closeActiveDomainForParentEvent(endedAtIso, endReason);
    });
    browserEngine = new BrowserSessionEngine(db, sessionEngine);

    // 09:00:00 Focus Chrome (60m total scenario scaled: 60 minutes = 3600s)
    sessionEngine.processEvent({
      protocol_version: 1,
      event_id: 'win-1',
      type: 'foreground_changed',
      timestamp: '2026-12-09T09:00:00.000Z',
      payload: { process_id: 200, executable: 'chrome.exe', application_id: 'chrome' },
    });

    // 09:00:00 - 09:25:00 github.com (25m = 1500s)
    browserEngine.processEvent({
      protocol_version: 1,
      event_id: 'br-1',
      type: 'browser_domain_changed',
      timestamp: '2026-12-09T09:00:00.000Z',
      payload: { browser: 'chrome', domain: 'github.com', window_focused: true, tab_active: true },
    });

    // 09:25:00 - 09:40:00 youtube.com (15m = 900s)
    monoMs = 1500_000;
    currentIso = '2026-12-09T09:25:00.000Z';
    browserEngine.processEvent({
      protocol_version: 1,
      event_id: 'br-2',
      type: 'browser_domain_changed',
      timestamp: '2026-12-09T09:25:00.000Z',
      payload: { browser: 'chrome', domain: 'youtube.com', window_focused: true, tab_active: true },
    });

    // 09:40:00 - 10:00:00 docs.google.com (20m = 1200s)
    monoMs = 2400_000;
    currentIso = '2026-12-09T09:40:00.000Z';
    browserEngine.processEvent({
      protocol_version: 1,
      event_id: 'br-3',
      type: 'browser_domain_changed',
      timestamp: '2026-12-09T09:40:00.000Z',
      payload: {
        browser: 'chrome',
        domain: 'docs.google.com',
        window_focused: true,
        tab_active: true,
      },
    });

    // 10:00:00 Switch to Code.exe -> automatically closes parent Chrome AND child domain docs.google.com
    monoMs = 3600_000;
    currentIso = '2026-12-09T10:00:00.000Z';
    sessionEngine.processEvent({
      protocol_version: 1,
      event_id: 'win-2',
      type: 'foreground_changed',
      timestamp: '2026-12-09T10:00:00.000Z',
      payload: { process_id: 300, executable: 'Code.exe', application_id: 'code' },
    });

    // Duplicate event is ignored
    const dupRes = browserEngine.processEvent({
      protocol_version: 1,
      event_id: 'br-3',
      type: 'browser_domain_changed',
      timestamp: '2026-12-09T10:01:00.000Z',
      payload: { browser: 'chrome', domain: 'docs.google.com', window_focused: true, tab_active: true },
    });
    expect(dupRes).toBe(false);

    // Trying to start a browser domain while Code.exe is foreground MUST be rejected
    const offParentRes = browserEngine.processEvent({
      protocol_version: 1,
      event_id: 'br-off',
      type: 'browser_domain_changed',
      timestamp: '2026-12-09T10:05:00.000Z',
      payload: { browser: 'chrome', domain: 'reddit.com', window_focused: true, tab_active: true },
    });
    expect(offParentRes).toBe(false);

    // Shutdown cleanly at 10:30:00 (30m Code.exe)
    monoMs = 5400_000;
    currentIso = '2026-12-09T10:30:00.000Z';
    sessionEngine.shutdown(currentIso);
    browserEngine.shutdown(currentIso);

    const summary = db.getTodaySummary('2026-12-09T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
    // Total active MUST equal 60m Chrome + 30m VS Code = 90m (5400s), NOT 5400 + 3600!
    expect(summary.activeSeconds).toBe(5400);
    expect(summary.browserActiveSeconds).toBe(3600);

    const websites = db.getWebsitesSummary('2026-12-09T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
    expect(websites.map((w) => [w.domain, w.totalSeconds])).toEqual([
      ['github.com', 1500],
      ['docs.google.com', 1200],
      ['youtube.com', 900],
    ]);

    const breakdown = db.getCategoryBreakdown(
      '2026-12-09T00:00:00.000Z',
      '2026-12-10T00:00:00.000Z',
    );
    // Code.exe (unknown=1800s), github.com (learning=1500s), docs.google.com (productive=1200s), youtube.com (entertainment=900s)
    expect(
      breakdown.productive +
        breakdown.learning +
        breakdown.communication +
        breakdown.entertainment +
        breakdown.neutral +
        breakdown.unknown,
    ).toBe(5400);
    expect(breakdown.learning).toBe(1500);
    expect(breakdown.productive).toBe(1200);
    expect(breakdown.entertainment).toBe(900);
    expect(breakdown.unknown).toBe(1800);

    // Override YouTube from entertainment -> learning and VS Code -> productive
    db.setClassification('domain', 'youtube.com', 'learning', 'user_override');
    db.setClassification('application', 'code', 'productive', 'user_override');

    const updatedBreakdown = db.getCategoryBreakdown(
      '2026-12-09T00:00:00.000Z',
      '2026-12-10T00:00:00.000Z',
    );
    expect(updatedBreakdown.learning).toBe(2400); // github 1500 + youtube 900
    expect(updatedBreakdown.productive).toBe(3000); // code 1800 + docs 1200

    // Goal creation & exclusive mapping
    const g1 = db.createGoal({
      title: 'System Design',
      targetMinutes: 60,
      category: 'learning',
      mappedDomains: ['github.com', 'youtube.com'],
      mappedApplications: ['code'],
    });
    const g2 = db.createGoal({
      title: 'Docs Writing',
      targetMinutes: 30,
      category: 'productive',
      mappedDomains: ['youtube.com'], // Steals youtube.com exclusively from g1
    });

    const goals = db.getGoals('2026-12-09T00:00:00.000Z', '2026-12-10T00:00:00.000Z');
    const goal1 = goals.find((g) => g.id === g1.id);
    const goal2 = goals.find((g) => g.id === g2.id);
    expect(goal1?.mappedDomains).toEqual(['github.com']);
    expect(goal1?.trackedSecondsToday).toBe(1800 + 1500); // Code (1800) + github (1500)
    expect(goal2?.mappedDomains).toEqual(['youtube.com']);
    expect(goal2?.trackedSecondsToday).toBe(900);

    // Clear browser history removes browser_sessions without erasing Code.exe
    db.clearBrowserHistory();
    expect(
      db.getWebsitesSummary('2026-12-09T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
    ).toEqual([]);
    const afterClearSummary = db.getTodaySummary(
      '2026-12-09T00:00:00.000Z',
      '2026-12-10T00:00:00.000Z',
    );
    expect(afterClearSummary.activeSeconds).toBe(5400);

    db.close();
  });

  it('respects 4-tier classification precedence: override > user rule > default > unknown', () => {
    const base = resolveTargetClassification({
      targetType: 'domain',
      targetIdentifier: 'random-unlisted.example',
      classifications: [],
      domainRules: [],
    });
    expect(base).toEqual({ category: 'unknown', source: 'unknown', confidence: 0 });

    const withRule = resolveTargetClassification({
      targetType: 'domain',
      targetIdentifier: 'youtube.com',
      classifications: [],
      domainRules: [
        {
          id: 'r1',
          domainPattern: 'youtube.com',
          displayName: 'YouTube Study',
          category: 'learning',
          isEnabled: true,
          createdAt: '2026-12-09T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
        },
      ],
    });
    expect(withRule.category).toBe('learning');
    expect(withRule.source).toBe('user_rule');

    const withOverride = resolveTargetClassification({
      targetType: 'domain',
      targetIdentifier: 'youtube.com',
      classifications: [
        {
          id: 'c1',
          targetType: 'domain',
          targetIdentifier: 'youtube.com',
          category: 'communication',
          confidence: 1,
          classificationSource: 'user_override',
          createdAt: '2026-12-09T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
        },
      ],
      domainRules: [
        {
          id: 'r1',
          domainPattern: 'youtube.com',
          displayName: 'YouTube Study',
          category: 'learning',
          isEnabled: true,
          createdAt: '2026-12-09T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
        },
      ],
    });
    expect(withOverride.category).toBe('communication');
    expect(withOverride.source).toBe('user_override');
  });

  it('recovers open browser sessions cleanly on startup after unexpected shutdown', async () => {
    const dir = makeTempDir('companion-recover-');
    const db = new CompanionSqliteDatabase(join(dir, 'companion.db'));
    await db.initialize();

    db.upsertApplication('chrome', 'chrome.exe', '2026-12-09T09:00:00.000Z');
    db.insertSession({
      id: 'sess-crash',
      applicationId: 'chrome',
      applicationName: 'Google Chrome',
      processId: 99,
      startedAt: '2026-12-09T09:00:00.000Z',
      endedAt: null,
      durationSeconds: 0,
      sessionType: 'active',
      endReason: null,
      createdAt: '2026-12-09T09:00:00.000Z',
      updatedAt: '2026-12-09T09:00:00.000Z',
    });
    db.insertBrowserSession({
      id: 'bsess-crash',
      browserName: 'chrome',
      domain: 'github.com',
      parentActivitySessionId: 'sess-crash',
      startedAt: '2026-12-09T09:01:00.000Z',
      endedAt: null,
      durationSeconds: 0,
      endReason: null,
      createdAt: '2026-12-09T09:01:00.000Z',
    });

    const recoveredCount = db.recoverUnfinishedSessions('2026-12-09T09:10:00.000Z');
    expect(recoveredCount).toBe(2);
    expect(db.getOpenSessions()).toEqual([]);
    expect(db.getActiveBrowserDomain()).toBeNull();
    db.close();
  });
});

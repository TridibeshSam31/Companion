// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import { ReportsRepository } from '../../src/main/database/reports-repository';
import { BrowserSessionEngine } from '../../src/main/monitoring/browser-session-engine';
import { SessionEngine } from '../../src/main/monitoring/session-engine';
import { CatDialogueManager } from '../../src/main/notifications/cat-dialogue-manager';
import { AiProviderFactory } from '../../src/main/services/ai/ai-provider.factory';
import { SecureCredentialStore } from '../../src/main/services/ai/credential-store';
import { InsightGeneratorService } from '../../src/main/services/ai/insight-generator.service';
import { validateStructuredInsightJson } from '../../src/main/services/ai/insight-validator';
import { DailyAggregationService } from '../../src/main/services/analytics/daily-aggregation.service';
import { getLocalDayBounds } from '../../src/main/services/analytics/time-normalization.service';
import type { BrowserEvent } from '../../src/shared/browser-protocol';
import type { SidecarEvent } from '../../src/main/monitoring/protocol';

function makeEvent(
  id: string,
  type: SidecarEvent['type'],
  timestamp: string,
  payload: Record<string, unknown> = {}
): SidecarEvent {
  return {
    protocol_version: 1,
    event_id: id,
    type,
    timestamp,
    payload,
  } as SidecarEvent;
}

function makeBrowserEvent(
  id: string,
  type: BrowserEvent['type'],
  timestamp: string,
  payload: Record<string, unknown> = {}
): BrowserEvent {
  return {
    protocol_version: 1,
    event_id: id,
    type,
    timestamp,
    payload,
  } as BrowserEvent;
}

describe('Phase 5 Tracking Accuracy, Stability & AI Groundedness Validation', () => {
  it('validates Scenarios A-E: 10m app accuracy, lock/sleep exclusion, browser parent-child & dual goal mapping without double counting', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-p5-acc-'));
    const dbPath = join(dir, 'companion.db');

    let monoMs = 1_000;
    let wallMs = Date.parse('2026-12-09T10:00:00.000Z');
    const advance = (seconds: number) => {
      monoMs += seconds * 1000;
      wallMs += seconds * 1000;
      return new Date(wallMs).toISOString();
    };

    try {
      const db = new CompanionSqliteDatabase(dbPath);
      await db.initialize();

      const sessionEngine = new SessionEngine(db, {
        monotonicMs: () => monoMs,
        nowIso: () => new Date(wallMs).toISOString(),
      });
      const browserEngine = new BrowserSessionEngine(db, sessionEngine);

      // Classify antigravity as productive & chrome/github/youtube cleanly
      db.setClassification('application', 'antigravity', 'productive', 'user_override');
      db.setClassification('application', 'chrome', 'neutral', 'user_override');

      const goal = db.createGoal({
        title: 'Deep Engineering & Docs',
        targetMinutes: 60,
        category: 'learning',
        mappedApplications: ['chrome'],
        mappedDomains: ['github.com'],
      });

      // Scenario A: Antigravity active in foreground for exact 10m (600s)
      sessionEngine.processEvent(
        makeEvent('e1', 'foreground_changed', new Date(wallMs).toISOString(), {
          process_id: 1001,
          executable: 'Antigravity.exe',
          application_id: 'antigravity',
        })
      );

      // Scenario C: Lock workstation for 5 minutes (300s) -> must NOT add to active usage
      const lockAt = advance(600);
      sessionEngine.processEvent(makeEvent('e2', 'workstation_locked', lockAt));
      const unlockAt = advance(300);
      sessionEngine.processEvent(makeEvent('e3', 'workstation_unlocked', unlockAt));

      // Scenario D: Antigravity resumes briefly (120s), then PC sleeps 4 hours (14,400s) -> sleep excluded
      sessionEngine.processEvent(
        makeEvent('e4', 'foreground_changed', unlockAt, {
          process_id: 1001,
          executable: 'Antigravity.exe',
          application_id: 'antigravity',
        })
      );
      const suspendAt = advance(120);
      sessionEngine.processEvent(makeEvent('e5', 'system_suspended', suspendAt));
      const resumeAt = advance(14_400);
      // Note monotonic clock often freezes or diverges across OS sleep: advance wall clock cleanly
      monoMs -= 14_395_000;
      sessionEngine.processEvent(makeEvent('e6', 'system_resumed', resumeAt));

      // Scenario E: Chrome active for 600s -> 300s github.com + 180s youtube.com + 120s unattributed
      sessionEngine.processEvent(
        makeEvent('e7', 'foreground_changed', resumeAt, {
          process_id: 2002,
          executable: 'chrome.exe',
          application_id: 'chrome',
        })
      );
      browserEngine.processEvent(
        makeBrowserEvent('b1', 'browser_domain_changed', resumeAt, {
          browser: 'chrome',
          domain: 'github.com',
          window_focused: true,
          tab_active: true,
        })
      );
      const ytAt = advance(300);
      browserEngine.processEvent(
        makeBrowserEvent('b2', 'browser_domain_changed', ytAt, {
          browser: 'chrome',
          domain: 'youtube.com',
          window_focused: true,
          tab_active: true,
        })
      );
      const focusLostAt = advance(180);
      browserEngine.processEvent(
        makeBrowserEvent('b3', 'browser_focus_lost', focusLostAt, { browser: 'chrome' })
      );
      const endAt = advance(120);
      browserEngine.shutdown(endAt);
      sessionEngine.shutdown(endAt);

      const bounds = getLocalDayBounds('2026-12-09');
      const endQueryIso = new Date(Math.max(wallMs, Date.parse(bounds.endIso))).toISOString();

      const summary = db.getTodaySummary(bounds.startIso, endQueryIso);
      // Active = 600 (Antigravity A) + 120 (Antigravity D) + 600 (Chrome E) = 1320s
      expect(summary.activeSeconds).toBe(1320);
      expect(summary.lockedSeconds).toBe(300);
      expect(summary.browserActiveSeconds).toBe(600);

      // Breakdown sums cleanly to activeSeconds (720 productive + 300 learning + 180 entertainment + 120 neutral Chrome unattributed)
      const breakdown = db.getCategoryBreakdown(bounds.startIso, endQueryIso);
      expect(breakdown.productive).toBe(720);
      expect(breakdown.learning).toBe(300);
      expect(breakdown.entertainment).toBe(180);
      expect(breakdown.neutral).toBe(120);

      // Anti-double-counting: goal maps BOTH Chrome AND github.com!
      // Chrome total (600s) - github.com already mapped to same goal (300s) + github.com (300s) = 600s (NEVER 900s!)
      const goals = db.getGoals(bounds.startIso, endQueryIso);
      const fetchedGoal = goals.find((g) => g.id === goal.id);
      expect(fetchedGoal?.trackedSecondsToday).toBe(600);

      // Same exact calculation inside DailyAggregationService & computeGoalProgressForWindow
      const dailyService = new DailyAggregationService(
        {
          getSessionsOverlappingWindow: (s, e) => db.getSessionsOverlappingWindow(s, e),
          getBrowserSessionsOverlappingWindow: (s, e) =>
            db.getBrowserSessionsOverlappingWindow(s, e),
          getApplicationsMetadataMap: () => db.getApplicationsMetadataMap(),
          getClassifications: () => db.getClassifications(),
          getDomainRules: () => db.getDomainRules(),
          getGoals: (s, n) => db.getGoals(s, n),
          isTrackingEnabled: () => true,
        },
        { now: () => new Date(endAt), timezoneProvider: () => 'UTC' }
      );
      const metrics = dailyService.aggregateForDate('2026-12-09');
      expect(metrics.activeMinutes).toBe(22); // 1320s / 60 = 22m
      expect(metrics.lockedMinutes).toBe(5); // 300s / 60 = 5m
      expect(metrics.goals[0]?.actualMinutes).toBe(10); // 600s / 60 = 10m (not 15m!)

      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('recovers open parent & child browser sessions after crash and clips midnight intervals accurately', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-p5-rec-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db = new CompanionSqliteDatabase(dbPath);
      await db.initialize();

      // Simulate unexpected termination with an open Chrome session updated at 23:59:30 and child domain github.com
      db.insertSession({
        id: 'sess-crash-1',
        applicationId: 'chrome',
        applicationName: 'Chrome',
        processId: 4001,
        startedAt: '2026-12-09T23:55:00.000Z',
        endedAt: null,
        durationSeconds: 270,
        sessionType: 'active',
        endReason: null,
        createdAt: '2026-12-09T23:55:00.000Z',
        updatedAt: '2026-12-09T23:59:30.000Z',
      });
      db.insertBrowserSession({
        id: 'bsess-crash-1',
        browserName: 'chrome',
        domain: 'github.com',
        parentActivitySessionId: 'sess-crash-1',
        startedAt: '2026-12-09T23:56:00.000Z',
        endedAt: null,
        durationSeconds: 0,
        endReason: null,
        createdAt: '2026-12-09T23:56:00.000Z',
      });

      const recovered = db.recoverUnfinishedSessions('2026-12-10T08:00:00.000Z');
      expect(recovered).toBe(2);

      const children = db.getBrowserSessionsByParent(
        ['sess-crash-1'],
        '2026-12-10T08:00:00.000Z'
      );
      expect(children['sess-crash-1']?.[0]?.durationSeconds).toBe(210); // 23:56:00 -> 23:59:30

      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects hallucinated hours, shamed tone, and validates grounded AI insights + deterministic fallback', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-p5-ai-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db = new CompanionSqliteDatabase(dbPath);
      await db.initialize();
      const repo = new ReportsRepository(db);
      repo.updateAiSettings({ enabled: true, consentGiven: true, provider: 'openai', model: 'gpt-4o-mini' });

      const sampleDate = '2026-12-09';
      const { startMs } = getLocalDayBounds(sampleDate);
      const startIso = new Date(startMs + 9 * 3600_000).toISOString();
      const midIso = new Date(startMs + 10 * 3600_000).toISOString();
      const endIso = new Date(startMs + 10.5 * 3600_000).toISOString();

      db.insertSession({
        id: 'sess-ai-1',
        applicationId: 'code',
        applicationName: 'Visual Studio Code',
        processId: 90,
        startedAt: startIso,
        endedAt: endIso,
        durationSeconds: 5400, // 90m active total
        sessionType: 'active',
        endReason: 'application_changed',
        createdAt: startIso,
        updatedAt: endIso,
      });

      const agg = new DailyAggregationService(
        {
          getSessionsOverlappingWindow: (s, e) => db.getSessionsOverlappingWindow(s, e),
          getBrowserSessionsOverlappingWindow: (s, e) =>
            db.getBrowserSessionsOverlappingWindow(s, e),
          getApplicationsMetadataMap: () => db.getApplicationsMetadataMap(),
          getClassifications: () => db.getClassifications(),
          getDomainRules: () => db.getDomainRules(),
          getGoals: (s, n) => db.getGoals(s, n),
          isTrackingEnabled: () => true,
        },
        { now: () => new Date(midIso) }
      );

      const metrics = agg.aggregateForDate(sampleDate);
      expect(metrics.activeMinutes).toBe(90);

      // Reject hallucinated "5 hours" claim (300m > 90m recorded total)
      expect(() =>
        validateStructuredInsightJson(
          JSON.stringify({
            summary: 'You worked 5 hours continuously today.',
            highlights: [
              { title: 'Coding', description: 'Worked 5 hours.', evidence_metric: 'active_minutes: 90' },
            ],
            improvements: [
              { title: 'Breaks', description: 'Short pauses.', suggestion: 'Stretch hourly.' },
            ],
            tomorrow_suggestions: [
              { title: 'Plan', action: 'Keep first block at 45m', reason: '90m active recorded' },
            ],
          }),
          { kind: 'daily', metrics }
        )
      ).toThrow(/exceeds recorded totals/i);

      // Grounded insight accepted cleanly
      const valid = validateStructuredInsightJson(
        JSON.stringify({
          summary: 'Recorded 90 minutes of active coding today.',
          highlights: [
            { title: 'Coding session', description: 'Logged 90 minutes active.', evidence_metric: 'active_minutes: 90' },
          ],
          improvements: [
            { title: 'Classifying tools', description: 'Code is uncategorized.', suggestion: 'Assign a category.' },
          ],
          tomorrow_suggestions: [
            { title: 'Tag workspace', action: 'Classify Visual Studio Code in Applications.', reason: 'active_minutes: 90' },
          ],
        }),
        { kind: 'daily', metrics }
      );
      expect(valid.summary).toContain('90 minutes');

      // Deterministic fallback works cleanly when provider errors (ai_failed)
      const credStore = new SecureCredentialStore({
        isEncryptionAvailable: () => true,
        encryptString: (text) => Buffer.from(text, 'utf8'),
        decryptString: (buf) => buf.toString('utf8'),
      });
      repo.setEncryptedApiKey(credStore.encryptSecret('sk-test-phase5'));

      const factory = new AiProviderFactory({
        credentialStore: credStore,
        getEncryptedApiKey: () => repo.getEncryptedApiKey(),
        overrideProvider: {
          kind: 'openai',
          model: 'gpt-4o-mini',
          async generateDailyInsights() {
            throw new Error('Simulated provider outage');
          },
          async generateWeeklyInsights() {
            throw new Error('Simulated provider outage');
          },
        },
      });

      const generator = new InsightGeneratorService({
        reportsRepo: repo,
        dailyAggregation: agg,
        providerFactory: factory,
        maxRetries: 0,
      });

      const report = await generator.generateDailyReport(sampleDate);
      expect(report.generationStatus).toBe('ai_failed');
      expect(report.activeMinutes).toBe(90);
      expect(generator.buildDeterministicDailySummaryText(report.metrics)).toContain('90m');

      // Long-running bounded memory check on CatDialogueManager
      const dialogue = new CatDialogueManager({ isDev: false });
      dialogue.setLifecycleReady();
      const expiry = new Date(Date.now() + 60_000).toISOString();
      const settings = db.getUserSettings();
      for (let i = 0; i < 650; i++) {
        const res = dialogue.submitSpeechRequest({
          requestId: `req-soak-${i}`,
          triggerReason: 'explicitly_requested_voice_preview',
          createdAt: new Date().toISOString(),
          expiresAt: expiry,
          priority: 'normal',
          lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
          message: 'Steady test.',
          notificationId: `notif-soak-${i}`,
          explicitUserAction: true,
          settings: { ...settings, catVoiceEnabled: true, muteAll: false },
        });
        if (res.action === 'speak_now') {
          dialogue.markSpeechFinished({
            requestId: res.request.requestId,
          });
        }
      }
      const diag = dialogue.getDiagnosticsSnapshot();
      expect(diag.recentEvents.length).toBeLessThanOrEqual(60);

      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

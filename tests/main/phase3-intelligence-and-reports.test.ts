// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportsRepository } from '../../src/main/database/reports-repository';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import { PetStateManager } from '../../src/main/pet/pet-state-manager';
import { AiProviderFactory } from '../../src/main/services/ai/ai-provider.factory';
import { AiProviderError } from '../../src/main/services/ai/ai.types';
import { SecureCredentialStore } from '../../src/main/services/ai/credential-store';
import { InsightGeneratorService } from '../../src/main/services/ai/insight-generator.service';
import { validateStructuredInsightJson } from '../../src/main/services/ai/insight-validator';
import { OpenAiInsightProvider } from '../../src/main/services/ai/openai.provider';
import { selectTopRecommendations } from '../../src/main/services/ai/recommendation-engine';
import { DailyAggregationService } from '../../src/main/services/analytics/daily-aggregation.service';
import {
  clipIntervalSeconds,
  getLocalDayBounds,
  getLocalWeekRange,
} from '../../src/main/services/analytics/time-normalization.service';
import { aggregateWeeklyMetrics } from '../../src/main/services/analytics/weekly-aggregation.service';
import { DailyReviewSchedulerService } from '../../src/main/services/review/daily-review-scheduler.service';
import type { DailyReportMetrics } from '../../src/shared/types';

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
        // Ignore Windows handle delays
      }
    }
  }
});

function createTestCredentialStore(): SecureCredentialStore {
  return new SecureCredentialStore({
    isEncryptionAvailable: () => true,
    encryptString: (text) => Buffer.from(`enc:${text}`, 'utf8'),
    decryptString: (buf) => {
      const s = buf.toString('utf8');
      if (!s.startsWith('enc:')) throw new Error('Bad ciphertext');
      return s.slice(4);
    },
  });
}

function createSampleDailyMetrics(dateKey = '2026-12-09'): DailyReportMetrics {
  return {
    reportDate: dateKey,
    timezone: 'Asia/Kolkata',
    trackingCompleteness: 'complete',
    totalTrackedMinutes: 130,
    activeMinutes: 120,
    idleMinutes: 10,
    lockedMinutes: 0,
    browserActiveMinutes: 60,
    categoriesMinutes: {
      productive: 45,
      learning: 60,
      communication: 0,
      entertainment: 15,
      neutral: 0,
      unknown: 0,
    },
    goals: [
      {
        goalId: 'g1',
        title: 'Learn System Design',
        category: 'learning',
        targetMinutes: 90,
        actualMinutes: 60,
        completionPercent: 67,
        remainingMinutes: 30,
        contributingSessions: 2,
        deltaFromPreviousDayMinutes: 15,
      },
    ],
    topApplications: [
      {
        applicationId: 'chrome',
        displayName: 'Google Chrome',
        executableName: 'chrome.exe',
        category: 'unknown',
        activeMinutes: 60,
        sessionsCount: 2,
      },
      {
        applicationId: 'code',
        displayName: 'Visual Studio Code',
        executableName: 'Code.exe',
        category: 'productive',
        activeMinutes: 45,
        sessionsCount: 1,
      },
    ],
    topBrowsers: [
      {
        applicationId: 'chrome',
        displayName: 'Google Chrome',
        executableName: 'chrome.exe',
        category: 'unknown',
        activeMinutes: 60,
        sessionsCount: 2,
      },
    ],
    topDomains: [
      {
        domain: 'github.com',
        displayName: 'GitHub',
        category: 'learning',
        activeMinutes: 45,
        sessionsCount: 1,
      },
      {
        domain: 'youtube.com',
        displayName: 'YouTube',
        category: 'entertainment',
        activeMinutes: 15,
        sessionsCount: 1,
      },
    ],
    habits: {
      applicationSwitches: 3,
      longestActiveSessionMinutes: 45,
      idlePeriodsCount: 1,
      browserActiveMinutes: 60,
      learningDistributionByBlock: { morning: 45, afternoon: 15, evening: 0, night: 0 },
      entertainmentDistributionByBlock: { morning: 0, afternoon: 0, evening: 15, night: 0 },
    },
    comparisonWithPreviousDay: {
      previousReportDate: '2026-12-08',
      activeMinutesDelta: 20,
      learningMinutesDelta: 15,
      productiveMinutesDelta: 5,
      entertainmentMinutesDelta: 0,
      idleMinutesDelta: -5,
    },
  };
}

describe('Phase 3 Deterministic Analytics, Time Normalization & Validation', () => {
  it('normalizes local calendar day bounds, midnight overlaps, and Mon-Sun week ranges', () => {
    const bounds = getLocalDayBounds('2026-12-09');
    expect(bounds.endMs - bounds.startMs).toBe(24 * 60 * 60 * 1000);

    const week = getLocalWeekRange('2026-12-09'); // Wednesday
    expect(week.weekStartDate).toBe('2026-12-07');
    expect(week.weekEndDate).toBe('2026-12-13');
    expect(week.dates).toHaveLength(7);

    // Interval spanning across midnight before 2026-12-09 00:00 -> only overlap inside Dec 9 counts
    const beforeMidnight = new Date(2026, 11, 8, 23, 50, 0, 0).toISOString();
    const afterMidnight = new Date(2026, 11, 9, 0, 20, 0, 0).toISOString();
    const secs = clipIntervalSeconds(
      beforeMidnight,
      afterMidnight,
      1800,
      bounds.startMs,
      bounds.endMs,
      bounds.endMs
    );
    expect(secs).toBe(1200);
  });

  it('validates structured AI outputs and rejects malformed, shaming, or fabricated claims', () => {
    const metrics = createSampleDailyMetrics();

    const validJson = JSON.stringify({
      summary: 'You completed 60 minutes of learning toward Learn System Design.',
      highlights: [
        {
          title: 'Learning momentum',
          description: 'Spent 60 minutes in learning resources.',
          evidence_metric: 'learning_minutes: 60',
        },
      ],
      improvements: [
        {
          title: 'Final 30m push',
          description: '30 minutes remaining for Learn System Design.',
          suggestion: 'Add a short 30-minute study block tomorrow.',
        },
      ],
      tomorrow_suggestions: [
        {
          title: 'Schedule 30m System Design',
          action: 'Reserve 30 minutes tomorrow morning.',
          reason: '67% of target completed today.',
        },
      ],
    });

    const ok = validateStructuredInsightJson(validJson, { kind: 'daily', metrics });
    expect(ok.highlights).toHaveLength(1);
    expect(ok.tomorrowSuggestions).toHaveLength(1);

    // Malformed JSON
    expect(() =>
      validateStructuredInsightJson('{not-json', { kind: 'daily', metrics })
    ).toThrow(AiProviderError);

    // Judgmental / shaming language rejected
    expect(() =>
      validateStructuredInsightJson(
        JSON.stringify({
          summary: 'You wasted your afternoon being lazy.',
          highlights: [
            { title: 'Note', description: 'You look addicted.', evidence_metric: 'idle_minutes: 10' },
          ],
          improvements: [],
          tomorrow_suggestions: [],
        }),
        { kind: 'daily', metrics }
      )
    ).toThrow(/judgmental/i);

    // Fabricated unsupported numeric duration rejected
    expect(() =>
      validateStructuredInsightJson(
        JSON.stringify({
          summary: 'You spent 999 minutes coding.',
          highlights: [
            { title: 'Huge day', description: 'Coding 999 minutes.', evidence_metric: 'active_minutes: 999' },
          ],
          improvements: [],
          tomorrow_suggestions: [],
        }),
        { kind: 'daily', metrics }
      )
    ).toThrow(/exceeds recorded totals|unsupported/i);

    // Missing evidence_metric rejected
    expect(() =>
      validateStructuredInsightJson(
        JSON.stringify({
          summary: 'Nice day.',
          highlights: [{ title: 'No proof', description: 'Looks productive.' }],
          improvements: [],
          tomorrow_suggestions: [],
        }),
        { kind: 'daily', metrics }
      )
    ).toThrow(/evidence_metric/i);
  });

  it('caps recommendations to 3 and avoids repeating dismissed/ignored titles', () => {
    const metrics = createSampleDailyMetrics();
    const selected = selectTopRecommendations({
      metrics,
      aiSuggestions: [
        {
          title: 'Dismissed Habit',
          action: 'Should not return',
          reason: 'Previously dismissed',
        },
        {
          title: 'Morning System Design Block',
          action: 'Study 30 minutes at 9 AM.',
          reason: '30m remaining on goal.',
        },
      ],
      recentRecommendations: [
        {
          id: 'r-old',
          reportId: 'd-old',
          title: 'Dismissed Habit',
          description: '',
          action: '',
          status: 'dismissed',
          createdAt: '2026-12-08T22:00:00.000Z',
          updatedAt: '2026-12-08T22:00:00.000Z',
        },
      ],
      maxCount: 3,
    });

    expect(selected.length).toBeLessThanOrEqual(3);
    expect(selected.some((s) => s.title === 'Dismissed Habit')).toBe(false);
    expect(selected.some((s) => s.title === 'Morning System Design Block')).toBe(true);
  });

  it('handles PetStateManager transitions including celebrating, daily review ready, and report errors', () => {
    const pet = new PetStateManager();
    expect(
      pet.syncFromMonitoring({
        monitoringStatus: 'active',
        trackingEnabled: true,
        isUserIdle: false,
        isWorkstationLocked: false,
      })
    ).toBe('curious');

    pet.setDailyReviewReady('2026-12-09');
    expect(
      pet.syncFromMonitoring({
        monitoringStatus: 'active',
        trackingEnabled: true,
        isUserIdle: false,
        isWorkstationLocked: false,
      })
    ).toBe('curious');
    expect(pet.getMessage()).toBe('Your daily review is ready.');

    pet.triggerGoalMilestone('Learn System Design');
    expect(pet.getMood()).toBe('celebrating');

    pet.setReportFailed('Network timeout');
    expect(
      pet.syncFromMonitoring({
        monitoringStatus: 'active',
        trackingEnabled: true,
        isUserIdle: false,
        isWorkstationLocked: false,
      })
    ).toBe('concerned');
  });

  it('refuses storing API keys in plaintext when DPAPI encryption is unavailable', () => {
    const unavailableStore = new SecureCredentialStore({
      isEncryptionAvailable: () => false,
      encryptString: () => Buffer.from(''),
      decryptString: () => '',
    });
    expect(() => unavailableStore.encryptSecret('sk-secret')).toThrow(/refusing/i);

    const workingStore = createTestCredentialStore();
    const cipher = workingStore.encryptSecret('sk-secret-123');
    expect(cipher).not.toContain('sk-secret-123');
    expect(workingStore.decryptSecret(cipher)).toBe('sk-secret-123');
  });
});

describe('Phase 3 End-to-End Integration Scenarios (SQLite v3, AI Consent, Recovery, Weekly)', () => {
  async function setupRealDbWithDayData(dateKey: string) {
    const dir = makeTempDir('companion-p3-');
    const db = new CompanionSqliteDatabase(join(dir, 'companion.db'));
    await db.initialize();
    const reportsRepo = new ReportsRepository(db);

    const bounds = getLocalDayBounds(dateKey);
    const t0 = new Date(bounds.startMs + 9 * 3600_000).toISOString();
    const t1 = new Date(bounds.startMs + 10 * 3600_000).toISOString(); // 60m Chrome
    const t2 = new Date(bounds.startMs + 10 * 3600_000 + 45 * 60_000).toISOString(); // 45m VS Code

    db.upsertApplication('chrome', 'chrome.exe', t0);
    db.upsertApplication('code', 'Code.exe', t1);
    db.setClassification('application', 'code', 'productive', 'user_override');

    db.insertSession({
      id: `s-chrome-${dateKey}`,
      applicationId: 'chrome',
      applicationName: 'Google Chrome',
      processId: 100,
      startedAt: t0,
      endedAt: t1,
      durationSeconds: 3600,
      sessionType: 'active',
      endReason: 'application_changed',
      createdAt: t0,
      updatedAt: t1,
    });
    db.insertBrowserSession({
      id: `bs-gh-${dateKey}`,
      browserName: 'chrome',
      domain: 'github.com',
      parentActivitySessionId: `s-chrome-${dateKey}`,
      startedAt: t0,
      endedAt: new Date(bounds.startMs + 9 * 3600_000 + 2700_000).toISOString(),
      durationSeconds: 2700, // 45m learning
      endReason: 'domain_changed',
      createdAt: t0,
    });
    db.insertBrowserSession({
      id: `bs-yt-${dateKey}`,
      browserName: 'chrome',
      domain: 'youtube.com',
      parentActivitySessionId: `s-chrome-${dateKey}`,
      startedAt: new Date(bounds.startMs + 9 * 3600_000 + 2700_000).toISOString(),
      endedAt: t1,
      durationSeconds: 900, // 15m entertainment
      endReason: 'application_changed',
      createdAt: t0,
    });
    db.insertSession({
      id: `s-code-${dateKey}`,
      applicationId: 'code',
      applicationName: 'Visual Studio Code',
      processId: 200,
      startedAt: t1,
      endedAt: t2,
      durationSeconds: 2700, // 45m productive
      sessionType: 'active',
      endReason: 'application_shutdown',
      createdAt: t1,
      updatedAt: t2,
    });

    db.createGoal({
      title: 'Learn System Design',
      targetMinutes: 60,
      category: 'learning',
      mappedDomains: ['github.com'],
    });

    const aggregation = new DailyAggregationService(
      {
        getSessionsOverlappingWindow: (s, e) => db.getSessionsOverlappingWindow(s, e),
        getBrowserSessionsOverlappingWindow: (s, e) =>
          db.getBrowserSessionsOverlappingWindow(s, e),
        getApplicationsMetadataMap: () => db.getApplicationsMetadataMap(),
        getClassifications: () => db.getClassifications(),
        getDomainRules: () => db.getDomainRules(),
        getGoals: (s, n) => db.getGoals(s, n),
        isTrackingEnabled: () => db.getUserSettings().trackingEnabled,
        getDailyReportByDate: (d) => reportsRepo.getDailyReportByDate(d),
      },
      {
        now: () => new Date(bounds.startMs + 22 * 3600_000),
        timezoneProvider: () => 'Asia/Kolkata',
      }
    );

    return { db, reportsRepo, aggregation, bounds };
  }

  it('Scenario 1 & 2: Generates deterministic daily report without AI consent and sends zero external calls', async () => {
    const { db, reportsRepo, aggregation } = await setupRealDbWithDayData('2026-12-09');
    const fetchSpy = vi.fn();

    const factory = new AiProviderFactory({
      credentialStore: createTestCredentialStore(),
      getEncryptedApiKey: () => null,
      overrideProvider: new OpenAiInsightProvider({
        apiKey: 'sk-test',
        fetchImpl: fetchSpy as unknown as typeof fetch,
      }),
    });

    const generator = new InsightGeneratorService({
      reportsRepo,
      dailyAggregation: aggregation,
      providerFactory: factory,
    });

    // Consent disabled -> deterministic_only and ZERO fetch calls
    const report = await generator.generateDailyReport('2026-12-09');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(report.generationStatus).toBe('deterministic_only');
    expect(report.activeMinutes).toBe(105); // 60m Chrome + 45m Code (zero double counting)
    expect(report.learningMinutes).toBe(45);
    expect(report.productiveMinutes).toBe(45);
    expect(report.entertainmentMinutes).toBe(15);
    expect(report.goalCompletionSummary[0]?.actualMinutes).toBe(45);
    expect(report.recommendations.length).toBeGreaterThan(0);

    // Duplicate call returns existing row without regenerating
    const duplicate = await generator.generateDailyReport('2026-12-09');
    expect(duplicate.id).toBe(report.id);

    db.close();
  });

  it('Scenario 3 & Privacy Delete: Generates consented AI report via OpenAI adapter and allows deleting AI text', async () => {
    const { db, reportsRepo, aggregation } = await setupRealDbWithDayData('2026-12-09');
    const store = createTestCredentialStore();
    reportsRepo.updateAiSettings({
      provider: 'openai',
      model: 'gpt-4o-mini',
      enabled: true,
      consentGiven: true,
    });
    reportsRepo.setEncryptedApiKey(store.encryptSecret('sk-valid-key'));

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary:
                  'You recorded 105 minutes active today including 45 minutes learning on github.com.',
                highlights: [
                  {
                    title: 'Steady System Design Progress',
                    description: 'Completed 45 minutes toward your 60-minute target.',
                    evidence_metric: 'learning_minutes: 45',
                  },
                ],
                improvements: [
                  {
                    title: 'Close 15m Goal Gap',
                    description: '15 minutes remain on Learn System Design.',
                    suggestion: 'Reserve a 15-minute morning session tomorrow.',
                  },
                ],
                tomorrow_suggestions: [
                  {
                    title: 'Add 15m System Design session',
                    action: 'Read one architecture note for 15 minutes tomorrow.',
                    reason: '45 of 60 target minutes completed.',
                  },
                ],
              }),
            },
          },
        ],
      }),
    });

    const factory = new AiProviderFactory({
      credentialStore: store,
      getEncryptedApiKey: () => reportsRepo.getEncryptedApiKey(),
      overrideProvider: new OpenAiInsightProvider({
        apiKey: store.decryptSecret(reportsRepo.getEncryptedApiKey()!),
        fetchImpl: mockFetch as unknown as typeof fetch,
      }),
    });

    const generator = new InsightGeneratorService({
      reportsRepo,
      dailyAggregation: aggregation,
      providerFactory: factory,
    });

    const report = await generator.generateDailyReport('2026-12-09');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    // Verify raw URLs are NOT in payload sent to provider
    const reqBody = (mockFetch.mock.calls[0]?.[1] as { body: string }).body;
    expect(reqBody).not.toContain('https://');
    expect(report.generationStatus).toBe('ai_enriched');
    expect(report.aiSummary).toContain('105 minutes');
    expect(report.aiInsights?.highlights[0]?.evidenceMetric).toBe('learning_minutes: 45');

    // Delete stored AI reports keeps deterministic metrics intact
    const cleared = reportsRepo.deleteAiReports();
    expect(cleared).toBe(1);
    const afterDelete = reportsRepo.getDailyReportByDate('2026-12-09');
    expect(afterDelete?.aiSummary).toBeNull();
    expect(afterDelete?.generationStatus).toBe('deterministic_only');
    expect(afterDelete?.activeMinutes).toBe(105);

    db.close();
  });

  it('Scenario 6: Survives AI timeout / 429 rate limit without breaking deterministic analytics', async () => {
    const { db, reportsRepo, aggregation } = await setupRealDbWithDayData('2026-12-09');
    reportsRepo.updateAiSettings({
      provider: 'openai',
      enabled: true,
      consentGiven: true,
    });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({}),
    });

    const generator = new InsightGeneratorService({
      reportsRepo,
      dailyAggregation: aggregation,
      maxRetries: 1,
      providerFactory: new AiProviderFactory({
        credentialStore: createTestCredentialStore(),
        getEncryptedApiKey: () => null,
        overrideProvider: new OpenAiInsightProvider({
          apiKey: 'sk-test',
          fetchImpl: mockFetch as unknown as typeof fetch,
        }),
      }),
    });

    const report = await generator.generateDailyReport('2026-12-09');
    expect(mockFetch).toHaveBeenCalledTimes(2); // Initial attempt + 1 retry
    expect(report.generationStatus).toBe('ai_failed');
    expect(report.aiError).toMatch(/rate limit/i);
    expect(report.activeMinutes).toBe(105); // Deterministic totals untouched

    db.close();
  });

  it('Scenario 4 & 5: Recovers missed previous-day report on startup and aggregates weekly trends honestly', async () => {
    const { db, reportsRepo, aggregation } = await setupRealDbWithDayData('2026-12-08');
    const generator = new InsightGeneratorService({
      reportsRepo,
      dailyAggregation: aggregation,
      providerFactory: new AiProviderFactory({
        credentialStore: createTestCredentialStore(),
        getEncryptedApiKey: () => null,
      }),
    });

    const generatedEvents: string[] = [];
    const desktopNotify = vi.fn();

    // Launch app on 2026-12-09 at 09:00 AM -> should recover missed 2026-12-08 report!
    const scheduler = new DailyReviewSchedulerService({
      reportsRepo,
      insightGenerator: generator,
      hasActivityOnDate: (_d, startIso, endIso) =>
        db.getSessionsOverlappingWindow(startIso, endIso).length > 0,
      isTrackingEnabled: () => true,
      getReviewTimeLocal: () => '22:00',
      getLastDismissedReviewDate: () => null,
      onReportGenerated: (rep) => generatedEvents.push(rep.reportDate),
      onReportFailed: vi.fn(),
      onNotificationClick: vi.fn(),
      desktopNotification: {
        isSupported: () => true,
        showReviewReadyNotification: desktopNotify,
      },
      now: () => new Date(2026, 11, 9, 9, 0, 0, 0),
    });

    const startupRes = await scheduler.recoverMissedReportsAndCheckToday();
    expect(startupRes.recoveredReport?.reportDate).toBe('2026-12-08');
    expect(startupRes.recoveredReport?.isMissedRecovery).toBe(true);
    expect(startupRes.todayReport).toBeNull(); // Before 22:00

    // Weekly report on incomplete week (only 1 tracked day out of 7)
    const weekly = await generator.generateWeeklyReport('2026-12-09');
    expect(weekly.metrics.daysWithData).toBe(1);
    expect(weekly.metrics.missingDays).toBe(6);
    expect(weekly.metrics.hasSufficientTrendData).toBe(false);
    // Average divides ONLY over daysWithData (105 / 1 = 105), never 105 / 7!
    expect(weekly.metrics.averageDailyActiveMinutes).toBe(105);

    // Explicitly check aggregateWeeklyMetrics >= 3 days -> hasSufficientTrendData = true
    const threeDaysMetrics = aggregateWeeklyMetrics({
      anchorDate: '2026-12-09',
      timezone: 'Asia/Kolkata',
      currentWeekReports: [
        { ...startupRes.recoveredReport!, reportDate: '2026-12-07' },
        { ...startupRes.recoveredReport!, reportDate: '2026-12-08' },
        { ...startupRes.recoveredReport!, reportDate: '2026-12-09' },
      ],
      previousWeekReports: [],
    });
    expect(threeDaysMetrics.daysWithData).toBe(3);
    expect(threeDaysMetrics.hasSufficientTrendData).toBe(true);

    db.close();
  });
});

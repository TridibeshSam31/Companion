// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CompanionSqliteDatabase,
  formatAppDisplayName,
} from '../../src/main/database/sqlite-database';
import { SessionEngine } from '../../src/main/monitoring/session-engine';

describe('SQLite Persistence, Migrations & Crash Recovery', () => {
  it('runs versioned migrations idempotently and persists across reopen', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-db-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db1 = new CompanionSqliteDatabase(dbPath);
      await db1.initialize();
      expect(db1.getAppliedMigrationVersions()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(db1.runMigrations()).toEqual([]);

      db1.updateUserSettings({
        trackingEnabled: false,
        idleThresholdSeconds: 120,
        petX: 420,
        petY: 310,
      });
      db1.upsertApplication('code', 'Code.exe', '2026-12-09T09:00:00.000Z');
      db1.insertSession({
        id: 'sess-persist-1',
        applicationId: 'code',
        applicationName: 'Visual Studio Code',
        processId: 42,
        startedAt: '2026-12-09T09:00:00.000Z',
        endedAt: '2026-12-09T09:10:00.000Z',
        durationSeconds: 600,
        sessionType: 'active',
        endReason: 'application_changed',
        createdAt: '2026-12-09T09:00:00.000Z',
        updatedAt: '2026-12-09T09:10:00.000Z',
      });
      db1.close();

      const db2 = new CompanionSqliteDatabase(dbPath);
      await db2.initialize();
      const settings = db2.getUserSettings();
      expect(settings.trackingEnabled).toBe(false);
      expect(settings.idleThresholdSeconds).toBe(120);
      expect(settings.petX).toBe(420);
      expect(settings.petY).toBe(310);

      const sessions = db2.getRecentSessions(10, '2026-12-09T10:00:00.000Z');
      expect(sessions).toHaveLength(1);
      expect(sessions[0]!.durationSeconds).toBe(600);
      db2.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('recovers unfinished sessions safely without spanning crash downtime', async () => {
    const db = new CompanionSqliteDatabase(':memory:');
    await db.initialize();

    db.insertSession({
      id: 'sess-crash-1',
      applicationId: 'code',
      applicationName: 'Visual Studio Code',
      processId: 99,
      startedAt: '2026-12-09T09:00:00.000Z',
      endedAt: null,
      durationSeconds: 120,
      sessionType: 'active',
      endReason: null,
      createdAt: '2026-12-09T09:00:00.000Z',
      updatedAt: '2026-12-09T09:02:00.000Z',
    });

    const recovered = db.recoverUnfinishedSessions('2026-12-09T14:00:00.000Z');
    expect(recovered).toBe(1);
    expect(db.getOpenSessions()).toHaveLength(0);

    const rows = db.getRecentSessions(5, '2026-12-09T14:00:00.000Z');
    expect(rows[0]!.endedAt).toBe('2026-12-09T09:02:00.000Z');
    expect(rows[0]!.durationSeconds).toBe(120);
    expect(rows[0]!.endReason).toBe('recovery');
    db.close();
  });
});

describe('Deterministic SessionEngine', () => {
  it('tracks app switching, idle, lock/unlock, sleep/wake, pause/resume, and deduplication', async () => {
    const db = new CompanionSqliteDatabase(':memory:');
    await db.initialize();

    let monoMs = 1_000;
    const engine = new SessionEngine(db, {
      monotonicMs: () => monoMs,
      nowIso: () => '2026-12-09T12:00:00.000Z',
    });

    // 09:00:00 VS Code
    expect(
      engine.processEvent({
        protocol_version: 1,
        event_id: 'e1',
        type: 'foreground_changed',
        timestamp: '2026-12-09T09:00:00.000Z',
        payload: { process_id: 1, executable: 'Code.exe', application_id: 'code' },
      })
    ).toBe(true);

    // Duplicate event_id ignored
    expect(
      engine.processEvent({
        protocol_version: 1,
        event_id: 'e1',
        type: 'foreground_changed',
        timestamp: '2026-12-09T09:00:05.000Z',
        payload: { process_id: 2, executable: 'chrome.exe', application_id: 'chrome' },
      })
    ).toBe(false);

    // Out-of-order delayed event ignored
    expect(
      engine.processEvent({
        protocol_version: 1,
        event_id: 'e-old',
        type: 'foreground_changed',
        timestamp: '2026-12-09T08:59:00.000Z',
        payload: { process_id: 2, executable: 'chrome.exe', application_id: 'chrome' },
      })
    ).toBe(false);

    // 09:05:00 Switch to Chrome
    monoMs += 300_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e2',
      type: 'foreground_changed',
      timestamp: '2026-12-09T09:05:00.000Z',
      payload: { process_id: 2, executable: 'chrome.exe', application_id: 'chrome' },
    });

    // 09:10:00 Idle started
    monoMs += 300_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e3',
      type: 'idle_started',
      timestamp: '2026-12-09T09:10:00.000Z',
      payload: { idle_seconds: 60, threshold_seconds: 60 },
    });

    // 09:12:00 Idle ended
    monoMs += 120_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e4',
      type: 'idle_ended',
      timestamp: '2026-12-09T09:12:00.000Z',
      payload: { idle_duration_seconds: 120 },
    });

    // 09:12:01 VS Code again, then Workstation Locked at 09:13:01
    monoMs += 1_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e5',
      type: 'foreground_changed',
      timestamp: '2026-12-09T09:12:01.000Z',
      payload: { process_id: 1, executable: 'Code.exe', application_id: 'code' },
    });

    monoMs += 60_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e6',
      type: 'workstation_locked',
      timestamp: '2026-12-09T09:13:01.000Z',
      payload: {},
    });

    // Foreground event during lock is ignored
    expect(
      engine.processEvent({
        protocol_version: 1,
        event_id: 'e7',
        type: 'foreground_changed',
        timestamp: '2026-12-09T09:14:00.000Z',
        payload: { process_id: 2, executable: 'chrome.exe', application_id: 'chrome' },
      })
    ).toBe(false);

    // Unlock at 09:15:01
    monoMs += 120_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e8',
      type: 'workstation_unlocked',
      timestamp: '2026-12-09T09:15:01.000Z',
      payload: {},
    });

    // Foreground at 09:15:02, then sleep at 09:16:02
    monoMs += 1_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e9',
      type: 'foreground_changed',
      timestamp: '2026-12-09T09:15:02.000Z',
      payload: { process_id: 1, executable: 'Code.exe', application_id: 'code' },
    });

    monoMs += 60_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'e10',
      type: 'system_suspended',
      timestamp: '2026-12-09T09:16:02.000Z',
      payload: {},
    });

    engine.processEvent({
      protocol_version: 1,
      event_id: 'e11',
      type: 'system_resumed',
      timestamp: '2026-12-09T10:16:02.000Z',
      payload: {},
    });

    // Pause blocks tracking until resume
    engine.pause('2026-12-09T10:16:05.000Z');
    expect(
      engine.processEvent({
        protocol_version: 1,
        event_id: 'e12',
        type: 'foreground_changed',
        timestamp: '2026-12-09T10:17:00.000Z',
        payload: { process_id: 1, executable: 'Code.exe', application_id: 'code' },
      })
    ).toBe(false);

    const summary = db.getTodaySummary(
      '2026-12-09T00:00:00.000Z',
      '2026-12-09T10:20:00.000Z'
    );
    // The 60s measured idle span before idle_started is no longer credited to Chrome.
    // Active: 300s (Code) + 240s (Chrome) + 60s (Code) + 60s (Code) = 660s
    expect(summary.activeSeconds).toBe(660);
    // Idle: 120s
    expect(summary.idleSeconds).toBe(120);
    // Locked: 120s
    expect(summary.lockedSeconds).toBe(120);

    db.close();
  });

  it('keeps continuous session across multi-PID shifts, separates unknown identity vs unclassified category, clips midnight rollover, and reconciles totals', async () => {
    const db = new CompanionSqliteDatabase(':memory:');
    await db.initialize();

    let monoMs = 5_000;
    const engine = new SessionEngine(db, {
      monotonicMs: () => monoMs,
      nowIso: () => '2026-12-09T12:10:00.000Z',
    });

    // 5 minutes in Antigravity with child PID shifts must remain 1 continuous 300s session
    engine.processEvent({
      protocol_version: 1,
      event_id: 'pid-1',
      type: 'foreground_changed',
      timestamp: '2026-12-09T12:00:00.000Z',
      payload: { process_id: 1001, executable: 'Antigravity.exe', application_id: 'antigravity' },
    });
    monoMs += 120_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'pid-2',
      type: 'foreground_changed',
      timestamp: '2026-12-09T12:02:00.000Z',
      payload: { process_id: 1002, executable: 'Antigravity.exe', application_id: 'antigravity' },
    });
    monoMs += 180_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'pid-3',
      type: 'foreground_changed',
      timestamp: '2026-12-09T12:05:00.000Z',
      payload: { process_id: 2001, executable: 'chrome.exe', application_id: 'chrome' },
    });

    // Protected / unresolvable process identity vs known app
    expect(formatAppDisplayName('Antigravity.exe')).toBe('Antigravity');
    expect(formatAppDisplayName('unknown')).toBe('Unknown Process');

    monoMs += 120_000;
    engine.shutdown('2026-12-09T12:07:00.000Z');

    // Also test midnight rollover session (23:55 yesterday -> 00:05 today = 300s today)
    db.upsertApplication('notepad', 'notepad.exe', '2026-12-08T23:55:00.000Z');
    db.insertSession({
      id: 'sess-midnight',
      applicationId: 'notepad',
      applicationName: 'Notepad',
      processId: 3001,
      startedAt: '2026-12-08T23:55:00.000Z',
      endedAt: '2026-12-09T00:05:00.000Z',
      durationSeconds: 600,
      sessionType: 'active',
      endReason: 'application_changed',
      createdAt: '2026-12-08T23:55:00.000Z',
      updatedAt: '2026-12-09T00:05:00.000Z',
    });

    const dayStart = '2026-12-09T00:00:00.000Z';
    const nowIso = '2026-12-09T12:10:00.000Z';
    const today = db.getTodaySummary(dayStart, nowIso);
    const apps = db.getApplicationsSummary(dayStart, nowIso);
    const categories = db.getCategoryBreakdown(dayStart, nowIso);

    const antigravity = apps.find((a) => a.id === 'antigravity');
    expect(antigravity?.displayName).toBe('Antigravity');
    expect(antigravity?.totalActiveSeconds).toBe(300);
    expect(antigravity?.sessionsCount).toBe(1);
    expect(antigravity?.category).toBe('unknown');

    const notepad = apps.find((a) => a.id === 'notepad');
    expect(notepad?.totalActiveSeconds).toBe(300);

    // Reconciliation: activeSeconds === sum(apps) === sum(categories)
    const sumApps = apps.reduce((acc, a) => acc + a.totalActiveSeconds, 0);
    const sumCats = Object.values(categories).reduce((acc, v) => acc + v, 0);
    expect(today.activeSeconds).toBe(300 + 120 + 300);
    expect(sumApps).toBe(today.activeSeconds);
    expect(sumCats).toBe(today.activeSeconds);

    db.close();
  });

  it('does not attribute the measured idle span to the foreground application', async () => {
    const db = new CompanionSqliteDatabase(':memory:');
    await db.initialize();
    let monoMs = 0;
    const engine = new SessionEngine(db, {
      monotonicMs: () => monoMs,
      nowIso: () => '2026-12-09T09:10:00.000Z',
    });

    engine.processEvent({
      protocol_version: 1,
      event_id: 'active-before-idle',
      type: 'foreground_changed',
      timestamp: '2026-12-09T09:00:00.000Z',
      payload: { process_id: 1, executable: 'Code.exe', application_id: 'code' },
    });
    monoMs = 600_000;
    engine.processEvent({
      protocol_version: 1,
      event_id: 'idle-detected',
      type: 'idle_started',
      timestamp: '2026-12-09T09:10:00.000Z',
      payload: {
        idle_seconds: 120,
        idle_milliseconds: 120_000,
        threshold_seconds: 60,
      },
    });

    const sessions = db.getRecentSessions(10, '2026-12-09T09:10:00.000Z');
    const active = sessions.find((session) => session.applicationId === 'code');
    expect(active?.endedAt).toBe('2026-12-09T09:08:00.000Z');
    expect(active?.durationSeconds).toBe(480);
    db.close();
  });
});

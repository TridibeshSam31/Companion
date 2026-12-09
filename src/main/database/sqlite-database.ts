import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import type {
  CurrentForegroundSummary,
  PersistedActivitySession,
  PersistedApplicationSummary,
  PersistedUserSettings,
  SessionEndReason,
  SessionType,
  TodayActivitySummary,
} from '@shared/types';
import { DATABASE_MIGRATIONS } from './migrations';

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

function resolveSqlWasmPath(): string {
  const adjacentWasm = resolve(__dirname, 'sql-wasm.wasm');
  if (existsSync(adjacentWasm)) {
    return adjacentWasm;
  }
  return resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
}

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    const wasmBinary = readFileSync(resolveSqlWasmPath());
    sqlJsPromise = initSqlJs({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer });
  }
  return sqlJsPromise;
}

export function formatAppDisplayName(executableName: string): string {
  const cleaned = executableName.trim();
  const lower = cleaned.toLowerCase();
  const knownNames: Record<string, string> = {
    'code.exe': 'Visual Studio Code',
    'chrome.exe': 'Google Chrome',
    'msedge.exe': 'Microsoft Edge',
    'firefox.exe': 'Mozilla Firefox',
    'windowsterminal.exe': 'Windows Terminal',
    'powershell.exe': 'PowerShell',
    'pwsh.exe': 'PowerShell 7',
    'cmd.exe': 'Command Prompt',
    'discord.exe': 'Discord',
    'slack.exe': 'Slack',
    'spotify.exe': 'Spotify',
    'explorer.exe': 'File Explorer',
    'notepad.exe': 'Notepad',
    'electron.exe': 'COMPANION',
  };
  if (knownNames[lower]) {
    return knownNames[lower]!;
  }
  const withoutExe = cleaned.replace(/\.exe$/i, '');
  if (!withoutExe) {
    return 'Unknown Application';
  }
  return withoutExe.charAt(0).toUpperCase() + withoutExe.slice(1);
}

export class CompanionSqliteDatabase {
  private db: Database | null = null;
  private dbPath: string;
  private inTransaction = false;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  public async initialize(): Promise<void> {
    if (this.db) {
      return;
    }
    const SQL = await getSqlJs();
    if (this.dbPath !== ':memory:' && existsSync(this.dbPath)) {
      const fileBuffer = readFileSync(this.dbPath);
      this.db = new SQL.Database(new Uint8Array(fileBuffer));
    } else {
      this.db = new SQL.Database();
    }

    this.runMigrations();
    this.ensureDefaultSettings();
    this.persistToDisk();
  }

  private getDb(): Database {
    if (!this.db) {
      throw new Error('SQLite database is not initialized');
    }
    return this.db;
  }

  public runMigrations(): number[] {
    const db = this.getDb();
    db.run(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );`
    );

    const appliedRows = this.queryAll<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC'
    );
    const appliedSet = new Set(appliedRows.map((row) => row.version));
    const newlyApplied: number[] = [];

    for (const migration of DATABASE_MIGRATIONS) {
      if (appliedSet.has(migration.version)) {
        continue;
      }
      this.transaction(() => {
        for (const stmt of migration.statements) {
          db.run(stmt);
        }
        db.run(
          'INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)',
          [migration.version, new Date().toISOString()]
        );
      });
      newlyApplied.push(migration.version);
    }

    return newlyApplied;
  }

  public getAppliedMigrationVersions(): number[] {
    return this.queryAll<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC'
    ).map((r) => r.version);
  }

  private ensureDefaultSettings(): void {
    const existing = this.queryOne<{ id: number }>(
      'SELECT id FROM user_settings WHERE id = 1'
    );
    if (!existing) {
      const now = new Date().toISOString();
      this.getDb().run(
        `INSERT INTO user_settings (
          id, tracking_enabled, idle_threshold_seconds, polling_interval_ms,
          pet_visible, pet_x, pet_y, created_at, updated_at
        ) VALUES (1, 1, 60, 1000, 1, NULL, NULL, ?, ?)`,
        [now, now]
      );
    }
  }

  public transaction<T>(fn: () => T): T {
    const db = this.getDb();
    if (this.inTransaction) {
      return fn();
    }
    this.inTransaction = true;
    db.run('BEGIN IMMEDIATE TRANSACTION');
    try {
      const result = fn();
      db.run('COMMIT');
      this.inTransaction = false;
      this.persistToDisk();
      return result;
    } catch (error) {
      this.inTransaction = false;
      try {
        db.run('ROLLBACK');
      } catch {
        // Ignore rollback failure if transaction was already closed.
      }
      throw error;
    }
  }

  public persistToDisk(): void {
    if (!this.db || this.dbPath === ':memory:') {
      return;
    }
    const dir = dirname(this.dbPath);
    mkdirSync(dir, { recursive: true });
    const data = this.db.export();
    const tmpPath = `${this.dbPath}.tmp`;
    writeFileSync(tmpPath, Buffer.from(data));
    renameSync(tmpPath, this.dbPath);
  }

  private queryAll<T extends Record<string, unknown>>(
    sql: string,
    params: SqlValue[] = []
  ): T[] {
    const stmt = this.getDb().prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  }

  private queryOne<T extends Record<string, unknown>>(
    sql: string,
    params: SqlValue[] = []
  ): T | null {
    const all = this.queryAll<T>(sql, params);
    return all[0] ?? null;
  }

  public hasEvent(eventId: string): boolean {
    const row = this.queryOne<{ count: number }>(
      'SELECT COUNT(*) as count FROM activity_events WHERE event_id = ?',
      [eventId]
    );
    return (row?.count ?? 0) > 0;
  }

  public recordEvent(
    id: string,
    eventId: string,
    eventType: string,
    occurredAt: string,
    payloadJson: string
  ): boolean {
    if (this.hasEvent(eventId)) {
      return false;
    }
    const now = new Date().toISOString();
    this.getDb().run(
      `INSERT OR IGNORE INTO activity_events (
        id, event_id, event_type, occurred_at, payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, eventId, eventType, occurredAt, payloadJson, now]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
    return true;
  }

  public upsertApplication(
    applicationId: string,
    executableName: string,
    timestampIso: string
  ): void {
    const displayName = formatAppDisplayName(executableName);
    const existing = this.queryOne<{ id: string }>(
      'SELECT id FROM applications WHERE id = ?',
      [applicationId]
    );
    if (existing) {
      this.getDb().run(
        'UPDATE applications SET executable_name = ?, display_name = ?, updated_at = ? WHERE id = ?',
        [executableName, displayName, timestampIso, applicationId]
      );
    } else {
      this.getDb().run(
        `INSERT INTO applications (
          id, executable_name, display_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?)`,
        [applicationId, executableName, displayName, timestampIso, timestampIso]
      );
    }
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public insertSession(session: {
    id: string;
    applicationId: string;
    applicationName: string;
    processId: number | null;
    startedAt: string;
    endedAt: string | null;
    durationSeconds: number;
    sessionType: SessionType;
    endReason: SessionEndReason | null;
    createdAt: string;
    updatedAt: string;
  }): void {
    const safeDuration = Math.max(0, Math.round(session.durationSeconds));
    this.getDb().run(
      `INSERT INTO activity_sessions (
        id, application_id, application_name, process_id, started_at, ended_at,
        duration_seconds, session_type, end_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.applicationId,
        session.applicationName,
        session.processId,
        session.startedAt,
        session.endedAt,
        safeDuration,
        session.sessionType,
        session.endReason,
        session.createdAt,
        session.updatedAt,
      ]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public closeSession(
    sessionId: string,
    endedAt: string,
    durationSeconds: number,
    endReason: SessionEndReason,
    updatedAt: string = endedAt
  ): void {
    const safeDuration = Math.max(0, Math.round(durationSeconds));
    this.getDb().run(
      `UPDATE activity_sessions
       SET ended_at = ?, duration_seconds = ?, end_reason = ?, updated_at = ?
       WHERE id = ? AND ended_at IS NULL`,
      [endedAt, safeDuration, endReason, updatedAt, sessionId]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public touchOpenSession(sessionId: string, durationSeconds: number, updatedAt: string): void {
    const safeDuration = Math.max(0, Math.round(durationSeconds));
    this.getDb().run(
      `UPDATE activity_sessions
       SET duration_seconds = ?, updated_at = ?
       WHERE id = ? AND ended_at IS NULL`,
      [safeDuration, updatedAt, sessionId]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public getOpenSessions(): PersistedActivitySession[] {
    const rows = this.queryAll<{
      id: string;
      application_id: string;
      application_name: string;
      process_id: number | null;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
      session_type: SessionType;
      end_reason: SessionEndReason | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM activity_sessions WHERE ended_at IS NULL ORDER BY started_at ASC');

    return rows.map((row) => ({
      id: row.id,
      applicationId: row.application_id,
      applicationName: row.application_name,
      processId: row.process_id,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      durationSeconds: Math.max(0, Number(row.duration_seconds)),
      sessionType: row.session_type,
      endReason: row.end_reason,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  public recoverUnfinishedSessions(recoveredAtIso: string): number {
    const open = this.getOpenSessions();
    if (open.length === 0) {
      return 0;
    }

    this.transaction(() => {
      for (const session of open) {
        // Close crashed sessions at their last known updated_at (never spanning crash downtime).
        const startMs = Date.parse(session.startedAt);
        const lastKnownMs = Date.parse(session.updatedAt);
        const endIso =
          Number.isFinite(lastKnownMs) && lastKnownMs >= startMs
            ? session.updatedAt
            : session.startedAt;
        const computedDuration =
          Number.isFinite(startMs) && Number.isFinite(lastKnownMs)
            ? Math.max(0, Math.round((lastKnownMs - startMs) / 1000))
            : session.durationSeconds;
        const finalDuration = Math.max(session.durationSeconds, computedDuration);

        this.closeSession(
          session.id,
          endIso,
          finalDuration,
          'recovery',
          recoveredAtIso
        );
      }
    });

    return open.length;
  }

  public getUserSettings(): PersistedUserSettings {
    const row = this.queryOne<{
      id: number;
      tracking_enabled: number;
      idle_threshold_seconds: number;
      polling_interval_ms: number;
      pet_visible: number;
      pet_x: number | null;
      pet_y: number | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM user_settings WHERE id = 1');

    if (!row) {
      this.ensureDefaultSettings();
      return this.getUserSettings();
    }

    return {
      id: row.id,
      trackingEnabled: row.tracking_enabled === 1,
      idleThresholdSeconds: row.idle_threshold_seconds,
      pollingIntervalMs: row.polling_interval_ms,
      petVisible: row.pet_visible === 1,
      petX: row.pet_x,
      petY: row.pet_y,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public updateUserSettings(
    updates: Partial<
      Pick<
        PersistedUserSettings,
        | 'trackingEnabled'
        | 'idleThresholdSeconds'
        | 'pollingIntervalMs'
        | 'petVisible'
        | 'petX'
        | 'petY'
      >
    >
  ): PersistedUserSettings {
    const current = this.getUserSettings();
    const next: PersistedUserSettings = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    this.getDb().run(
      `UPDATE user_settings
       SET tracking_enabled = ?,
           idle_threshold_seconds = ?,
           polling_interval_ms = ?,
           pet_visible = ?,
           pet_x = ?,
           pet_y = ?,
           updated_at = ?
       WHERE id = 1`,
      [
        next.trackingEnabled ? 1 : 0,
        next.idleThresholdSeconds,
        next.pollingIntervalMs,
        next.petVisible ? 1 : 0,
        next.petX,
        next.petY,
        next.updatedAt,
      ]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
    return next;
  }

  public getCurrentOpenForeground(): CurrentForegroundSummary | null {
    const row = this.queryOne<{
      application_id: string;
      application_name: string;
      process_id: number | null;
      started_at: string;
      executable_name: string | null;
    }>(
      `SELECT s.application_id, s.application_name, s.process_id, s.started_at, a.executable_name
       FROM activity_sessions s
       LEFT JOIN applications a ON a.id = s.application_id
       WHERE s.ended_at IS NULL AND s.session_type = 'active'
       ORDER BY s.started_at DESC
       LIMIT 1`
    );

    if (!row) {
      return null;
    }

    return {
      applicationId: row.application_id,
      displayName: row.application_name,
      executableName: row.executable_name ?? row.application_name,
      processId: row.process_id,
      startedAt: row.started_at,
    };
  }

  public getTodaySummary(dayStartIso: string, nowIso: string = new Date().toISOString()): TodayActivitySummary {
    const rows = this.queryAll<{
      session_type: SessionType;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
    }>(
      `SELECT session_type, started_at, ended_at, duration_seconds
       FROM activity_sessions
       WHERE started_at >= ? OR ended_at IS NULL`,
      [dayStartIso]
    );

    const summary: TodayActivitySummary = {
      activeSeconds: 0,
      idleSeconds: 0,
      lockedSeconds: 0,
      unknownSeconds: 0,
      sessionsCount: rows.length,
    };

    const nowMs = Date.parse(nowIso);
    for (const row of rows) {
      let seconds = Math.max(0, Number(row.duration_seconds));
      if (row.ended_at === null) {
        const startMs = Date.parse(row.started_at);
        if (Number.isFinite(startMs) && Number.isFinite(nowMs)) {
          seconds = Math.max(seconds, Math.round((nowMs - startMs) / 1000));
        }
      }
      if (row.session_type === 'active') {
        summary.activeSeconds += seconds;
      } else if (row.session_type === 'idle') {
        summary.idleSeconds += seconds;
      } else if (row.session_type === 'locked') {
        summary.lockedSeconds += seconds;
      } else {
        summary.unknownSeconds += seconds;
      }
    }

    return summary;
  }

  public getApplicationsSummary(
    dayStartIso?: string,
    nowIso: string = new Date().toISOString()
  ): PersistedApplicationSummary[] {
    const apps = this.queryAll<{
      id: string;
      executable_name: string;
      display_name: string;
    }>('SELECT id, executable_name, display_name FROM applications');

    const sessions = this.queryAll<{
      application_id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
    }>(
      dayStartIso
        ? `SELECT application_id, started_at, ended_at, duration_seconds
           FROM activity_sessions
           WHERE session_type = 'active' AND (started_at >= ? OR ended_at IS NULL)`
        : `SELECT application_id, started_at, ended_at, duration_seconds
           FROM activity_sessions
           WHERE session_type = 'active'`,
      dayStartIso ? [dayStartIso] : []
    );

    const nowMs = Date.parse(nowIso);
    const agg = new Map<
      string,
      { totalSeconds: number; count: number; lastUsedAt: string | null }
    >();

    for (const s of sessions) {
      const entry = agg.get(s.application_id) ?? {
        totalSeconds: 0,
        count: 0,
        lastUsedAt: null,
      };
      let dur = Math.max(0, Number(s.duration_seconds));
      if (s.ended_at === null) {
        const startMs = Date.parse(s.started_at);
        if (Number.isFinite(startMs) && Number.isFinite(nowMs)) {
          dur = Math.max(dur, Math.round((nowMs - startMs) / 1000));
        }
      }
      entry.totalSeconds += dur;
      entry.count += 1;
      const candidateLast = s.ended_at ?? s.started_at;
      if (!entry.lastUsedAt || candidateLast > entry.lastUsedAt) {
        entry.lastUsedAt = candidateLast;
      }
      agg.set(s.application_id, entry);
    }

    const result: PersistedApplicationSummary[] = [];
    for (const app of apps) {
      const stats = agg.get(app.id);
      if (!stats && dayStartIso) {
        continue;
      }
      result.push({
        id: app.id,
        executableName: app.executable_name,
        displayName: app.display_name,
        totalActiveSeconds: stats?.totalSeconds ?? 0,
        sessionsCount: stats?.count ?? 0,
        lastUsedAt: stats?.lastUsedAt ?? null,
      });
    }

    return result.sort((a, b) => b.totalActiveSeconds - a.totalActiveSeconds);
  }

  public getRecentSessions(
    limit = 40,
    nowIso: string = new Date().toISOString()
  ): PersistedActivitySession[] {
    const rows = this.queryAll<{
      id: string;
      application_id: string;
      application_name: string;
      process_id: number | null;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
      session_type: SessionType;
      end_reason: SessionEndReason | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM activity_sessions ORDER BY started_at DESC LIMIT ?', [limit]);

    const nowMs = Date.parse(nowIso);
    return rows.map((row) => {
      let durationSeconds = Math.max(0, Number(row.duration_seconds));
      if (row.ended_at === null) {
        const startMs = Date.parse(row.started_at);
        if (Number.isFinite(startMs) && Number.isFinite(nowMs)) {
          durationSeconds = Math.max(
            durationSeconds,
            Math.round((nowMs - startMs) / 1000)
          );
        }
      }
      return {
        id: row.id,
        applicationId: row.application_id,
        applicationName: row.application_name,
        processId: row.process_id,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        durationSeconds,
        sessionType: row.session_type,
        endReason: row.end_reason,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  public close(): void {
    if (!this.db) {
      return;
    }
    this.persistToDisk();
    this.db.close();
    this.db = null;
  }
}

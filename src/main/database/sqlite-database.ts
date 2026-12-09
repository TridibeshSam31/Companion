import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import { matchesDomainPattern } from '@shared/domain';
import type {
  ActiveBrowserDomainSummary,
  ActivityCategory,
  ActivityClassification,
  ActivityFilterOptions,
  BrowserSessionRecord,
  CategoryBreakdownTotals,
  CurrentForegroundSummary,
  DomainRule,
  PersistedActivitySession,
  PersistedApplicationSummary,
  PersistedGoalItem,
  PersistedUserSettings,
  SessionEndReason,
  SessionType,
  TodayActivitySummary,
  WebsiteSummary,
} from '@shared/types';
import {
  formatDomainDisplayName,
  resolveTargetClassification,
} from '../monitoring/classification-engine';
import { isBrowserApplicationId } from '../monitoring/browser-session-engine';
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
    sqlJsPromise = initSqlJs({
      wasmBinary: wasmBinary.buffer.slice(
        wasmBinary.byteOffset,
        wasmBinary.byteOffset + wasmBinary.byteLength
      ) as ArrayBuffer,
    });
  }
  return sqlJsPromise;
}

export function formatAppDisplayName(executableName: string): string {
  const cleaned = executableName.trim();
  const lower = cleaned.toLowerCase();
  if (lower === 'unknown' || lower === 'unknown.exe') {
    return 'Unknown Process';
  }
  const knownNames: Record<string, string> = {
    'antigravity.exe': 'Antigravity',
    'code.exe': 'Visual Studio Code',
    'cursor.exe': 'Cursor',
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

export function resolveDateFilterRange(
  filters?: ActivityFilterOptions,
  now: Date = new Date()
): { startIso: string; endIso: string } {
  const preset = filters?.datePreset ?? 'today';
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );

  if (preset === 'yesterday') {
    const yStart = new Date(startOfToday);
    yStart.setDate(yStart.getDate() - 1);
    return {
      startIso: yStart.toISOString(),
      endIso: startOfToday.toISOString(),
    };
  }

  if (preset === 'last7days') {
    const wStart = new Date(startOfToday);
    wStart.setDate(wStart.getDate() - 6);
    return {
      startIso: wStart.toISOString(),
      endIso: now.toISOString(),
    };
  }

  if (preset === 'custom' && filters?.startDate) {
    const parsedStart = new Date(filters.startDate);
    const parsedEnd = filters.endDate ? new Date(filters.endDate) : now;
    if (Number.isFinite(parsedStart.getTime()) && Number.isFinite(parsedEnd.getTime())) {
      const endPlusDay = new Date(parsedEnd);
      endPlusDay.setHours(23, 59, 59, 999);
      return {
        startIso: parsedStart.toISOString(),
        endIso: endPlusDay.toISOString(),
      };
    }
  }

  return {
    startIso: startOfToday.toISOString(),
    endIso: now.toISOString(),
  };
}

let dbSeq = 1;
function nextDbId(prefix: string): string {
  dbSeq += 1;
  return `${prefix}-${Date.now()}-${dbSeq}`;
}

export class CompanionSqliteDatabase {
  private db: Database | null = null;
  private dbPath: string;
  private inTransaction = false;
  private lastPersistAt: string | null = null;
  private lastPersistError: string | null = null;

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

    this.getDb().run('PRAGMA foreign_keys = ON;');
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
          id, tracking_enabled, browser_tracking_enabled, idle_threshold_seconds,
          polling_interval_ms, pet_visible, pet_x, pet_y, created_at, updated_at
        ) VALUES (1, 1, 1, 60, 1000, 1, NULL, NULL, ?, ?)`,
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

  public getPersistenceStatus(): { lastPersistAt: string | null; lastPersistError: string | null } {
    return {
      lastPersistAt: this.lastPersistAt,
      lastPersistError: this.lastPersistError,
    };
  }

  public persistToDisk(): void {
    if (!this.db || this.dbPath === ':memory:') {
      return;
    }
    const dir = dirname(this.dbPath);
    mkdirSync(dir, { recursive: true });
    const data = this.db.export();
    const buf = Buffer.from(data);
    const tmpPath = `${this.dbPath}.tmp`;
    try {
      writeFileSync(tmpPath, buf);
      renameSync(tmpPath, this.dbPath);
      this.lastPersistAt = new Date().toISOString();
      this.lastPersistError = null;
    } catch (err) {
      // Fallback for Windows AV / OneDrive transient locks on renameSync
      try {
        writeFileSync(this.dbPath, buf);
        this.lastPersistAt = new Date().toISOString();
        this.lastPersistError = null;
      } catch (fallbackErr) {
        const msg =
          fallbackErr instanceof Error
            ? fallbackErr.message
            : err instanceof Error
              ? err.message
              : String(fallbackErr);
        this.lastPersistError = msg;
      }
    }
  }

  public selectAll<T extends Record<string, unknown>>(
    sql: string,
    params: SqlValue[] = []
  ): T[] {
    return this.queryAll<T>(sql, params);
  }

  public selectOne<T extends Record<string, unknown>>(
    sql: string,
    params: SqlValue[] = []
  ): T | null {
    return this.queryOne<T>(sql, params);
  }

  public executeSql(sql: string, params: SqlValue[] = []): void {
    this.getDb().run(sql, params);
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public getApplicationsMetadataMap(): Map<
    string,
    { executableName: string; displayName: string }
  > {
    const rows = this.queryAll<{
      id: string;
      executable_name: string;
      display_name: string;
    }>('SELECT id, executable_name, display_name FROM applications');
    const map = new Map<string, { executableName: string; displayName: string }>();
    for (const row of rows) {
      map.set(row.id, {
        executableName: row.executable_name,
        displayName: row.display_name,
      });
    }
    return map;
  }

  public getSessionsOverlappingWindow(
    startIso: string,
    endIso: string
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
    }>(
      `SELECT * FROM activity_sessions
       WHERE started_at < ? AND (ended_at IS NULL OR ended_at > ?)
       ORDER BY started_at ASC`,
      [endIso, startIso]
    );
    return rows.map((row) => ({
      id: row.id,
      applicationId: row.application_id,
      applicationName: row.application_name,
      processId: row.process_id,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      durationSeconds: row.duration_seconds,
      sessionType: row.session_type,
      endReason: row.end_reason,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  public getBrowserSessionsOverlappingWindow(
    startIso: string,
    endIso: string
  ): BrowserSessionRecord[] {
    const rows = this.queryAll<{
      id: string;
      browser_name: string;
      domain: string;
      parent_activity_session_id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
      end_reason: SessionEndReason | null;
      created_at: string;
    }>(
      `SELECT * FROM browser_sessions
       WHERE started_at < ? AND (ended_at IS NULL OR ended_at > ?)
       ORDER BY started_at ASC`,
      [endIso, startIso]
    );
    return rows.map((row) => ({
      id: row.id,
      browserName: row.browser_name,
      domain: row.domain,
      parentActivitySessionId: row.parent_activity_session_id,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      durationSeconds: row.duration_seconds,
      endReason: row.end_reason,
      createdAt: row.created_at,
    }));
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
    const openBrowser = this.queryAll<{
      id: string;
      parent_activity_session_id: string;
      started_at: string;
      duration_seconds: number;
    }>(
      'SELECT id, parent_activity_session_id, started_at, duration_seconds FROM browser_sessions WHERE ended_at IS NULL'
    );

    if (open.length === 0 && openBrowser.length === 0) {
      return 0;
    }

    const recoveredParentById = new Map<
      string,
      { endIso: string; endMs: number }
    >();

    this.transaction(() => {
      for (const session of open) {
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
        const parsedEndMs = Date.parse(endIso);
        if (Number.isFinite(parsedEndMs)) {
          recoveredParentById.set(session.id, { endIso, endMs: parsedEndMs });
        }
      }

      for (const b of openBrowser) {
        const startMs = Date.parse(b.started_at);
        const recoveredParent = recoveredParentById.get(b.parent_activity_session_id);
        let recoveredEndIso = b.started_at;
        let safeDur = Math.max(0, Number(b.duration_seconds) || 0);
        if (
          recoveredParent &&
          Number.isFinite(startMs) &&
          recoveredParent.endMs >= startMs
        ) {
          recoveredEndIso = recoveredParent.endIso;
          safeDur = Math.max(
            safeDur,
            Math.round((recoveredParent.endMs - startMs) / 1000)
          );
        }
        this.closeBrowserSession(b.id, recoveredEndIso, safeDur, 'recovery');
      }
    });

    return open.length + openBrowser.length;
  }

  // --- Phase 2 Browser Sessions & Connections ---

  public insertBrowserSession(session: BrowserSessionRecord): void {
    const safeDuration = Math.max(0, Math.round(session.durationSeconds));
    this.getDb().run(
      `INSERT INTO browser_sessions (
        id, browser_name, domain, parent_activity_session_id, started_at,
        ended_at, duration_seconds, end_reason, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.browserName,
        session.domain,
        session.parentActivitySessionId,
        session.startedAt,
        session.endedAt,
        safeDuration,
        session.endReason,
        session.createdAt,
      ]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public closeBrowserSession(
    browserSessionId: string,
    endedAt: string,
    durationSeconds: number,
    endReason: SessionEndReason
  ): void {
    const safeDuration = Math.max(0, Math.round(durationSeconds));
    this.getDb().run(
      `UPDATE browser_sessions
       SET ended_at = ?, duration_seconds = ?, end_reason = ?
       WHERE id = ? AND ended_at IS NULL`,
      [endedAt, safeDuration, endReason, browserSessionId]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public getActiveBrowserDomain(): ActiveBrowserDomainSummary | null {
    const row = this.queryOne<{
      browser_name: string;
      domain: string;
      started_at: string;
    }>(
      `SELECT browser_name, domain, started_at
       FROM browser_sessions
       WHERE ended_at IS NULL
       ORDER BY started_at DESC
       LIMIT 1`
    );
    if (!row) {
      return null;
    }
    return {
      browserName: row.browser_name,
      domain: row.domain,
      startedAt: row.started_at,
    };
  }

  public recordBrowserConnected(browserName: string, connectedAt: string): void {
    this.getDb().run(
      `UPDATE browser_connections
       SET connection_status = 'disconnected', disconnected_at = ?
       WHERE browser_name = ? AND disconnected_at IS NULL`,
      [connectedAt, browserName]
    );
    this.getDb().run(
      `INSERT INTO browser_connections (
        id, browser_name, connection_status, connected_at, disconnected_at
      ) VALUES (?, ?, 'connected', ?, NULL)`,
      [nextDbId('bconn'), browserName, connectedAt]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public recordBrowserDisconnected(browserName: string, disconnectedAt: string): void {
    this.getDb().run(
      `UPDATE browser_connections
       SET connection_status = 'disconnected', disconnected_at = ?
       WHERE browser_name = ? AND disconnected_at IS NULL`,
      [disconnectedAt, browserName]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public clearBrowserHistory(): void {
    this.transaction(() => {
      this.getDb().run('DELETE FROM browser_sessions');
      this.getDb().run('DELETE FROM browser_connections');
    });
  }

  // --- Phase 2 Domain Rules & Classifications ---

  public getDomainRules(): DomainRule[] {
    const rows = this.queryAll<{
      id: string;
      domain_pattern: string;
      display_name: string;
      category: ActivityCategory;
      is_enabled: number;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM domain_rules ORDER BY domain_pattern ASC');

    return rows.map((row) => ({
      id: row.id,
      domainPattern: row.domain_pattern,
      displayName: row.display_name,
      category: row.category,
      isEnabled: row.is_enabled === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  public isDomainExcluded(domain: string): boolean {
    const rules = this.getDomainRules();
    return rules.some(
      (rule) => !rule.isEnabled && matchesDomainPattern(domain, rule.domainPattern)
    );
  }

  public getExcludedDomains(): string[] {
    return this.getDomainRules()
      .filter((r) => !r.isEnabled)
      .map((r) => r.domainPattern);
  }

  public upsertDomainRule(input: {
    domainPattern: string;
    displayName?: string;
    category: ActivityCategory;
    isEnabled: boolean;
  }): DomainRule {
    const pattern = input.domainPattern.trim().toLowerCase();
    const displayName =
      input.displayName?.trim() || formatDomainDisplayName(pattern);
    const now = new Date().toISOString();

    const existing = this.queryOne<{ id: string; created_at: string }>(
      'SELECT id, created_at FROM domain_rules WHERE domain_pattern = ?',
      [pattern]
    );

    let id: string;
    let createdAt: string;
    if (existing) {
      id = existing.id;
      createdAt = existing.created_at;
      this.getDb().run(
        `UPDATE domain_rules
         SET display_name = ?, category = ?, is_enabled = ?, updated_at = ?
         WHERE id = ?`,
        [displayName, input.category, input.isEnabled ? 1 : 0, now, id]
      );
    } else {
      id = nextDbId('drule');
      createdAt = now;
      this.getDb().run(
        `INSERT INTO domain_rules (
          id, domain_pattern, display_name, category, is_enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, pattern, displayName, input.category, input.isEnabled ? 1 : 0, now, now]
      );
    }

    if (!this.inTransaction) {
      this.persistToDisk();
    }

    return {
      id,
      domainPattern: pattern,
      displayName,
      category: input.category,
      isEnabled: input.isEnabled,
      createdAt,
      updatedAt: now,
    };
  }

  public deleteDomainRule(domainPattern: string): void {
    const pattern = domainPattern.trim().toLowerCase();
    this.getDb().run('DELETE FROM domain_rules WHERE domain_pattern = ?', [pattern]);
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public getClassifications(): ActivityClassification[] {
    const rows = this.queryAll<{
      id: string;
      target_type: 'domain' | 'application';
      target_identifier: string;
      category: ActivityCategory;
      confidence: number;
      classification_source: ActivityClassification['classificationSource'];
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM activity_classifications ORDER BY updated_at DESC');

    return rows.map((row) => ({
      id: row.id,
      targetType: row.target_type,
      targetIdentifier: row.target_identifier,
      category: row.category,
      confidence: row.confidence,
      classificationSource: row.classification_source,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  public setClassification(
    targetType: 'domain' | 'application',
    targetIdentifier: string,
    category: ActivityCategory,
    source: ActivityClassification['classificationSource'] = 'user_override'
  ): void {
    const cleanId = targetIdentifier.trim().toLowerCase();
    const now = new Date().toISOString();
    const existing = this.queryOne<{ id: string }>(
      'SELECT id FROM activity_classifications WHERE target_type = ? AND target_identifier = ?',
      [targetType, cleanId]
    );

    if (existing) {
      this.getDb().run(
        `UPDATE activity_classifications
         SET category = ?, confidence = 1.0, classification_source = ?, updated_at = ?
         WHERE id = ?`,
        [category, source, now, existing.id]
      );
    } else {
      this.getDb().run(
        `INSERT INTO activity_classifications (
          id, target_type, target_identifier, category, confidence, classification_source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 1.0, ?, ?, ?)`,
        [nextDbId('cls'), targetType, cleanId, category, source, now, now]
      );
    }

    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public resetClassification(
    targetType: 'domain' | 'application',
    targetIdentifier: string
  ): void {
    const cleanId = targetIdentifier.trim().toLowerCase();
    this.getDb().run(
      'DELETE FROM activity_classifications WHERE target_type = ? AND target_identifier = ?',
      [targetType, cleanId]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  // --- Phase 2 Goals & Explicit Goal Mapping ---

  private getGoalMappingsMap(): Map<
    string,
    { applications: string[]; domains: string[] }
  > {
    const rows = this.queryAll<{
      goal_id: string;
      target_type: 'application' | 'domain';
      target_identifier: string;
    }>('SELECT goal_id, target_type, target_identifier FROM goal_mappings');

    const map = new Map<string, { applications: string[]; domains: string[] }>();
    for (const row of rows) {
      const entry = map.get(row.goal_id) ?? { applications: [], domains: [] };
      if (row.target_type === 'application') {
        entry.applications.push(row.target_identifier);
      } else {
        entry.domains.push(row.target_identifier);
      }
      map.set(row.goal_id, entry);
    }
    return map;
  }

  public createGoal(input: {
    title: string;
    targetMinutes: number;
    category: ActivityCategory;
    notes?: string;
    mappedApplications?: string[];
    mappedDomains?: string[];
  }): PersistedGoalItem {
    const now = new Date().toISOString();
    const id = nextDbId('goal');
    const safeTarget = Math.max(5, Math.min(720, Math.round(input.targetMinutes)));

    this.transaction(() => {
      this.getDb().run(
        `INSERT INTO goals (
          id, title, target_minutes, completed, category, notes, created_at, updated_at
        ) VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
        [id, input.title.trim(), safeTarget, input.category, input.notes?.trim() ?? null, now, now]
      );

      this.replaceGoalMappingsInternal(
        id,
        input.mappedApplications ?? [],
        input.mappedDomains ?? [],
        now
      );
    });

    return this.getGoals().find((g) => g.id === id)!;
  }

  public updateGoal(input: {
    id: string;
    title?: string;
    targetMinutes?: number;
    completed?: boolean;
    category?: ActivityCategory;
    notes?: string;
  }): void {
    const existing = this.queryOne<{
      id: string;
      title: string;
      target_minutes: number;
      completed: number;
      category: ActivityCategory;
      notes: string | null;
    }>('SELECT * FROM goals WHERE id = ?', [input.id]);

    if (!existing) {
      return;
    }

    const now = new Date().toISOString();
    const title = input.title !== undefined ? input.title.trim() || existing.title : existing.title;
    const targetMinutes =
      input.targetMinutes !== undefined
        ? Math.max(5, Math.min(720, Math.round(input.targetMinutes)))
        : existing.target_minutes;
    const completed =
      input.completed !== undefined ? (input.completed ? 1 : 0) : existing.completed;
    const category = input.category ?? existing.category;
    const notes = input.notes !== undefined ? input.notes.trim() || null : existing.notes;

    this.getDb().run(
      `UPDATE goals
       SET title = ?, target_minutes = ?, completed = ?, category = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [title, targetMinutes, completed, category, notes, now, input.id]
    );
    if (!this.inTransaction) {
      this.persistToDisk();
    }
  }

  public deleteGoal(goalId: string): void {
    this.transaction(() => {
      this.getDb().run('DELETE FROM goal_mappings WHERE goal_id = ?', [goalId]);
      this.getDb().run('DELETE FROM goals WHERE id = ?', [goalId]);
    });
  }

  private replaceGoalMappingsInternal(
    goalId: string,
    mappedApplications: readonly string[],
    mappedDomains: readonly string[],
    nowIso: string
  ): void {
    this.getDb().run('DELETE FROM goal_mappings WHERE goal_id = ?', [goalId]);

    for (const appId of mappedApplications) {
      const clean = appId.trim().toLowerCase();
      if (!clean) continue;
      // Enforce unique mapping: reassign target exclusively to this goal so one interval never counts twice.
      this.getDb().run(
        'DELETE FROM goal_mappings WHERE target_type = ? AND target_identifier = ?',
        ['application', clean]
      );
      this.getDb().run(
        `INSERT INTO goal_mappings (id, goal_id, target_type, target_identifier, created_at)
         VALUES (?, ?, 'application', ?, ?)`,
        [nextDbId('gmap'), goalId, clean, nowIso]
      );
    }

    for (const domain of mappedDomains) {
      const clean = domain.trim().toLowerCase();
      if (!clean) continue;
      this.getDb().run(
        'DELETE FROM goal_mappings WHERE target_type = ? AND target_identifier = ?',
        ['domain', clean]
      );
      this.getDb().run(
        `INSERT INTO goal_mappings (id, goal_id, target_type, target_identifier, created_at)
         VALUES (?, ?, 'domain', ?, ?)`,
        [nextDbId('gmap'), goalId, clean, nowIso]
      );
    }
  }

  public setGoalMappings(
    goalId: string,
    mappedApplications: readonly string[],
    mappedDomains: readonly string[]
  ): void {
    const now = new Date().toISOString();
    this.transaction(() => {
      this.replaceGoalMappingsInternal(goalId, mappedApplications, mappedDomains, now);
    });
  }

  public getGoals(
    dayStartIso: string = resolveDateFilterRange().startIso,
    nowIso: string = new Date().toISOString()
  ): PersistedGoalItem[] {
    const rows = this.queryAll<{
      id: string;
      title: string;
      target_minutes: number;
      completed: number;
      category: ActivityCategory;
      notes: string | null;
      created_at: string;
      updated_at: string;
    }>('SELECT * FROM goals ORDER BY created_at DESC');

    const mappings = this.getGoalMappingsMap();
    const apps = this.getApplicationsSummary(dayStartIso, nowIso);
    const websites = this.getWebsitesSummary(dayStartIso, nowIso);
    const classifications = this.getClassifications();
    const rules = this.getDomainRules();

    const appSecondsMap = new Map<string, number>();
    for (const app of apps) {
      // Unknown applications never count as goal-aligned.
      if (app.category !== 'unknown') {
        appSecondsMap.set(app.id.toLowerCase(), app.totalActiveSeconds);
      }
    }

    const domainSecondsMap = new Map<string, number>();
    for (const site of websites) {
      if (site.category !== 'unknown') {
        domainSecondsMap.set(site.domain.toLowerCase(), site.totalSeconds);
      }
    }

    // Track browser seconds already attributed to domain mappings so mapping both Chrome and github.com doesn't double-count.
    const domainByParentApp = new Map<string, Map<string, number>>();
    const parentRows = this.queryAll<{
      id: string;
      application_id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
    }>(
      `SELECT id, application_id, started_at, ended_at, duration_seconds
       FROM activity_sessions
       WHERE session_type = 'active'
         AND started_at <= ? AND (ended_at IS NULL OR ended_at >= ?)`,
      [nowIso, dayStartIso]
    );
    const windowStartMs = Date.parse(dayStartIso);
    const nowMs = Date.parse(nowIso);
    for (const parent of parentRows) {
      const appIdLower = parent.application_id.toLowerCase();
      if (!isBrowserApplicationId(appIdLower)) {
        continue;
      }
      const parentSecs = this.computeClippedSessionSeconds(parent, windowStartMs, nowMs);
      const { items } = this.computeParentAwareBrowserSeconds(parent.id, parentSecs, nowMs);
      let appDomMap = domainByParentApp.get(appIdLower);
      if (!appDomMap) {
        appDomMap = new Map<string, number>();
        domainByParentApp.set(appIdLower, appDomMap);
      }
      for (const item of items) {
        const domKey = item.domain.toLowerCase();
        appDomMap.set(domKey, (appDomMap.get(domKey) ?? 0) + item.durationSeconds);
      }
    }

    return rows.map((row) => {
      const m = mappings.get(row.id) ?? { applications: [], domains: [] };
      let trackedSeconds = 0;

      const mappedBrowserDomainSet = new Set(
        m.domains.map((d) => d.trim().toLowerCase()).filter(Boolean)
      );

      for (const appId of m.applications) {
        const clean = appId.toLowerCase();
        const cls = resolveTargetClassification({
          targetType: 'application',
          targetIdentifier: clean,
          classifications,
          domainRules: rules,
        });
        if (cls.category === 'unknown') {
          continue;
        }
        let appSecs = appSecondsMap.get(clean) ?? 0;
        if (isBrowserApplicationId(clean) && mappedBrowserDomainSet.size > 0) {
          const childMap = domainByParentApp.get(clean);
          if (childMap) {
            for (const dom of mappedBrowserDomainSet) {
              appSecs = Math.max(0, appSecs - (childMap.get(dom) ?? 0));
            }
          }
        }
        trackedSeconds += appSecs;
      }

      for (const domain of m.domains) {
        const clean = domain.toLowerCase();
        const cls = resolveTargetClassification({
          targetType: 'domain',
          targetIdentifier: clean,
          classifications,
          domainRules: rules,
        });
        if (cls.category === 'unknown') {
          continue;
        }
        trackedSeconds += domainSecondsMap.get(clean) ?? 0;
      }

      return {
        id: row.id,
        title: row.title,
        targetMinutes: row.target_minutes,
        completed: row.completed === 1,
        category: row.category,
        notes: row.notes ?? undefined,
        mappedApplications: m.applications,
        mappedDomains: m.domains,
        trackedSecondsToday: trackedSeconds,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  // --- User Settings ---

  public getUserSettings(): PersistedUserSettings {
    const row = this.queryOne<{
      id: number;
      tracking_enabled: number;
      browser_tracking_enabled?: number;
      idle_threshold_seconds: number;
      polling_interval_ms: number;
      pet_visible: number;
      pet_x: number | null;
      pet_y: number | null;
      review_time_local?: string;
      last_dismissed_review_date?: string | null;
      cat_voice_enabled?: number;
      sound_effects_enabled?: number;
      voice_volume?: number;
      sound_effects_volume?: number;
      mute_all?: number;
      notification_duration_seconds?: number;
      quiet_hours_enabled?: number;
      quiet_hours_start?: string;
      quiet_hours_end?: string;
      startup_greeting_enabled?: number;
      return_greeting_enabled?: number;
      greeting_cooldown_minutes?: number;
      last_greeting_at?: string | null;
      last_app_launch_at?: string | null;
      voice_id?: string;
      voice_speed?: number;
      response_cooldown_seconds?: number;
      inactivity_return_minutes?: number;
      last_spoken_response_at?: string | null;
      onboarding_completed?: number;
      crash_reporting_opt_in?: number;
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
      browserTrackingEnabled: (row.browser_tracking_enabled ?? 1) === 1,
      idleThresholdSeconds: row.idle_threshold_seconds,
      pollingIntervalMs: row.polling_interval_ms,
      petVisible: row.pet_visible === 1,
      petX: row.pet_x,
      petY: row.pet_y,
      reviewTimeLocal: row.review_time_local ?? '22:00',
      lastDismissedReviewDate: row.last_dismissed_review_date ?? null,
      catVoiceEnabled: (row.cat_voice_enabled ?? 1) === 1,
      soundEffectsEnabled: (row.sound_effects_enabled ?? 1) === 1,
      voiceVolume: Number(row.voice_volume ?? 0.7),
      soundEffectsVolume: Number(row.sound_effects_volume ?? 0.6),
      muteAll: (row.mute_all ?? 0) === 1,
      notificationDurationSeconds: Number(row.notification_duration_seconds ?? 15),
      quietHoursEnabled: (row.quiet_hours_enabled ?? 0) === 1,
      quietHoursStart: row.quiet_hours_start ?? '23:00',
      quietHoursEnd: row.quiet_hours_end ?? '07:00',
      startupGreetingEnabled: (row.startup_greeting_enabled ?? 1) === 1,
      returnGreetingEnabled: (row.return_greeting_enabled ?? 0) === 1,
      greetingCooldownMinutes: Number(row.greeting_cooldown_minutes ?? 240),
      lastGreetingAt: row.last_greeting_at ?? null,
      lastAppLaunchAt: row.last_app_launch_at ?? null,
      voiceId: (row.voice_id as PersistedUserSettings['voiceId']) ?? 'af_heart',
      voiceSpeed: Number(row.voice_speed ?? 1.0),
      responseCooldownSeconds: Number(row.response_cooldown_seconds ?? 45),
      inactivityReturnMinutes: Number(row.inactivity_return_minutes ?? 15),
      lastSpokenResponseAt: row.last_spoken_response_at ?? null,
      onboardingCompleted: (row.onboarding_completed ?? 0) === 1,
      crashReportingOptIn: (row.crash_reporting_opt_in ?? 0) === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public updateUserSettings(
    updates: Partial<
      Pick<
        PersistedUserSettings,
        | 'trackingEnabled'
        | 'browserTrackingEnabled'
        | 'idleThresholdSeconds'
        | 'pollingIntervalMs'
        | 'petVisible'
        | 'petX'
        | 'petY'
        | 'reviewTimeLocal'
        | 'lastDismissedReviewDate'
        | 'catVoiceEnabled'
        | 'soundEffectsEnabled'
        | 'voiceVolume'
        | 'soundEffectsVolume'
        | 'muteAll'
        | 'notificationDurationSeconds'
        | 'quietHoursEnabled'
        | 'quietHoursStart'
        | 'quietHoursEnd'
        | 'startupGreetingEnabled'
        | 'returnGreetingEnabled'
        | 'greetingCooldownMinutes'
        | 'lastGreetingAt'
        | 'lastAppLaunchAt'
        | 'voiceId'
        | 'voiceSpeed'
        | 'responseCooldownSeconds'
        | 'inactivityReturnMinutes'
        | 'lastSpokenResponseAt'
        | 'onboardingCompleted'
        | 'crashReportingOptIn'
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
           browser_tracking_enabled = ?,
           idle_threshold_seconds = ?,
           polling_interval_ms = ?,
           pet_visible = ?,
           pet_x = ?,
           pet_y = ?,
           review_time_local = ?,
           last_dismissed_review_date = ?,
           cat_voice_enabled = ?,
           sound_effects_enabled = ?,
           voice_volume = ?,
           sound_effects_volume = ?,
           mute_all = ?,
           notification_duration_seconds = ?,
           quiet_hours_enabled = ?,
           quiet_hours_start = ?,
           quiet_hours_end = ?,
           startup_greeting_enabled = ?,
           return_greeting_enabled = ?,
           greeting_cooldown_minutes = ?,
           last_greeting_at = ?,
           last_app_launch_at = ?,
           voice_id = ?,
           voice_speed = ?,
           response_cooldown_seconds = ?,
           inactivity_return_minutes = ?,
           last_spoken_response_at = ?,
           onboarding_completed = ?,
           crash_reporting_opt_in = ?,
           updated_at = ?
       WHERE id = 1`,
      [
        next.trackingEnabled ? 1 : 0,
        next.browserTrackingEnabled ? 1 : 0,
        next.idleThresholdSeconds,
        next.pollingIntervalMs,
        next.petVisible ? 1 : 0,
        next.petX,
        next.petY,
        next.reviewTimeLocal,
        next.lastDismissedReviewDate,
        (next.catVoiceEnabled ?? true) ? 1 : 0,
        (next.soundEffectsEnabled ?? true) ? 1 : 0,
        next.voiceVolume ?? 0.75,
        next.soundEffectsVolume ?? 0.6,
        (next.muteAll ?? false) ? 1 : 0,
        next.notificationDurationSeconds ?? 15,
        (next.quietHoursEnabled ?? false) ? 1 : 0,
        next.quietHoursStart ?? '23:00',
        next.quietHoursEnd ?? '07:00',
        (next.startupGreetingEnabled ?? true) ? 1 : 0,
        (next.returnGreetingEnabled ?? false) ? 1 : 0,
        next.greetingCooldownMinutes ?? 240,
        next.lastGreetingAt ?? null,
        next.lastAppLaunchAt ?? null,
        next.voiceId ?? 'af_heart',
        next.voiceSpeed ?? 1.0,
        next.responseCooldownSeconds ?? 45,
        next.inactivityReturnMinutes ?? 15,
        next.lastSpokenResponseAt ?? null,
        (next.onboardingCompleted ?? false) ? 1 : 0,
        (next.crashReportingOptIn ?? false) ? 1 : 0,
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

  // --- Aggregations & Attribution (No Double Counting) ---

  private computeParentAwareBrowserSeconds(
    parentSessionId: string,
    parentDurationSeconds: number,
    nowMs: number
  ): { totalAttributed: number; items: BrowserSessionRecord[] } {
    const rows = this.queryAll<{
      id: string;
      browser_name: string;
      domain: string;
      parent_activity_session_id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
      end_reason: SessionEndReason | null;
      created_at: string;
    }>(
      'SELECT * FROM browser_sessions WHERE parent_activity_session_id = ? ORDER BY started_at ASC',
      [parentSessionId]
    );

    let remainingBudget = Math.max(0, parentDurationSeconds);
    let totalAttributed = 0;
    const items: BrowserSessionRecord[] = [];

    for (const row of rows) {
      let dur = Math.max(0, Number(row.duration_seconds));
      if (row.ended_at === null) {
        const startMs = Date.parse(row.started_at);
        if (Number.isFinite(startMs)) {
          dur = Math.max(dur, Math.round((nowMs - startMs) / 1000));
        }
      }
      // Strictly clamp domain interval so child browser domains never exceed parent browser interval.
      const clampedDur = Math.min(dur, remainingBudget);
      remainingBudget = Math.max(0, remainingBudget - clampedDur);
      totalAttributed += clampedDur;

      items.push({
        id: row.id,
        browserName: row.browser_name,
        domain: row.domain,
        parentActivitySessionId: row.parent_activity_session_id,
        startedAt: row.started_at,
        endedAt: row.ended_at,
        durationSeconds: clampedDur,
        endReason: row.end_reason,
        createdAt: row.created_at,
      });
    }

    return { totalAttributed, items };
  }

  public getBrowserSessionsByParent(
    parentIds: readonly string[],
    nowIso: string = new Date().toISOString()
  ): Record<string, BrowserSessionRecord[]> {
    const result: Record<string, BrowserSessionRecord[]> = {};
    if (parentIds.length === 0) {
      return result;
    }
    const nowMs = Date.parse(nowIso);
    for (const id of parentIds) {
      const parent = this.queryOne<{
        started_at: string;
        ended_at: string | null;
        duration_seconds: number;
      }>('SELECT started_at, ended_at, duration_seconds FROM activity_sessions WHERE id = ?', [
        id,
      ]);
      if (!parent) continue;
      let parentDur = Math.max(0, Number(parent.duration_seconds));
      if (parent.ended_at === null) {
        const startMs = Date.parse(parent.started_at);
        if (Number.isFinite(startMs)) {
          parentDur = Math.max(parentDur, Math.round((nowMs - startMs) / 1000));
        }
      }
      const { items } = this.computeParentAwareBrowserSeconds(id, parentDur, nowMs);
      if (items.length > 0) {
        result[id] = items;
      }
    }
    return result;
  }

  /**
   * Deterministic window-clipped session duration so midnight-crossing intervals never get dropped
   * or double-counted and Overview/Applications/CategoryBreakdown always reconcile identically.
   */
  private computeClippedSessionSeconds(
    row: { started_at: string; ended_at: string | null; duration_seconds: number },
    windowStartMs: number,
    windowEndMs: number
  ): number {
    const startMs = Date.parse(row.started_at);
    const stored = Math.max(0, Number(row.duration_seconds));
    if (!Number.isFinite(startMs) || !Number.isFinite(windowStartMs) || !Number.isFinite(windowEndMs)) {
      return stored;
    }

    if (row.ended_at === null) {
      const effStart = Math.max(startMs, windowStartMs);
      if (windowEndMs <= effStart) {
        return startMs >= windowStartMs ? stored : 0;
      }
      const wallElapsed = Math.round((windowEndMs - effStart) / 1000);
      return startMs >= windowStartMs ? Math.max(stored, wallElapsed) : Math.min(stored || wallElapsed, wallElapsed);
    }

    const endMs = Date.parse(row.ended_at);
    if (!Number.isFinite(endMs)) {
      return stored;
    }
    if (startMs >= windowStartMs && endMs <= windowEndMs) {
      return stored;
    }
    const clippedStart = Math.max(startMs, windowStartMs);
    const clippedEnd = Math.min(endMs, windowEndMs);
    if (clippedEnd <= clippedStart) {
      return 0;
    }
    const totalSpanMs = endMs - startMs;
    const clippedSpanMs = clippedEnd - clippedStart;
    if (totalSpanMs > 0 && stored > 0) {
      return Math.max(0, Math.round((stored * clippedSpanMs) / totalSpanMs));
    }
    return Math.max(0, Math.round(clippedSpanMs / 1000));
  }

  public getTodaySummary(
    dayStartIso: string,
    nowIso: string = new Date().toISOString()
  ): TodayActivitySummary {
    const rows = this.queryAll<{
      id: string;
      application_id: string;
      session_type: SessionType;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
    }>(
      `SELECT id, application_id, session_type, started_at, ended_at, duration_seconds
       FROM activity_sessions
       WHERE started_at <= ? AND (ended_at IS NULL OR ended_at >= ?)`,
      [nowIso, dayStartIso]
    );

    const summary: TodayActivitySummary = {
      activeSeconds: 0,
      browserActiveSeconds: 0,
      idleSeconds: 0,
      lockedSeconds: 0,
      unknownSeconds: 0,
      sessionsCount: rows.length,
    };

    const windowStartMs = Date.parse(dayStartIso);
    const nowMs = Date.parse(nowIso);
    for (const row of rows) {
      const seconds = this.computeClippedSessionSeconds(row, windowStartMs, nowMs);
      if (row.session_type === 'active') {
        summary.activeSeconds += seconds;
        if (isBrowserApplicationId(row.application_id)) {
          summary.browserActiveSeconds += seconds;
        }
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

  public getCategoryBreakdown(
    dayStartIso: string,
    nowIso: string = new Date().toISOString()
  ): CategoryBreakdownTotals {
    const totals: CategoryBreakdownTotals = {
      productive: 0,
      learning: 0,
      communication: 0,
      entertainment: 0,
      neutral: 0,
      unknown: 0,
    };

    const rows = this.queryAll<{
      id: string;
      application_id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
    }>(
      `SELECT id, application_id, started_at, ended_at, duration_seconds
       FROM activity_sessions
       WHERE session_type = 'active'
         AND started_at <= ? AND (ended_at IS NULL OR ended_at >= ?)`,
      [nowIso, dayStartIso]
    );

    const classifications = this.getClassifications();
    const rules = this.getDomainRules();
    const windowStartMs = Date.parse(dayStartIso);
    const nowMs = Date.parse(nowIso);

    for (const row of rows) {
      const seconds = this.computeClippedSessionSeconds(row, windowStartMs, nowMs);

      if (isBrowserApplicationId(row.application_id)) {
        const { totalAttributed, items } = this.computeParentAwareBrowserSeconds(
          row.id,
          seconds,
          nowMs
        );
        for (const item of items) {
          const resolved = resolveTargetClassification({
            targetType: 'domain',
            targetIdentifier: item.domain,
            classifications,
            domainRules: rules,
          });
          totals[resolved.category] += item.durationSeconds;
        }
        const remainder = Math.max(0, seconds - totalAttributed);
        if (remainder > 0) {
          const fallbackAppCls = resolveTargetClassification({
            targetType: 'application',
            targetIdentifier: row.application_id,
            classifications,
            domainRules: rules,
          });
          totals[fallbackAppCls.category] += remainder;
        }
      } else {
        const resolved = resolveTargetClassification({
          targetType: 'application',
          targetIdentifier: row.application_id,
          classifications,
          domainRules: rules,
        });
        totals[resolved.category] += seconds;
      }
    }

    return totals;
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
           WHERE session_type = 'active' AND started_at <= ? AND (ended_at IS NULL OR ended_at >= ?)`
        : `SELECT application_id, started_at, ended_at, duration_seconds
           FROM activity_sessions
           WHERE session_type = 'active'`,
      dayStartIso ? [nowIso, dayStartIso] : []
    );

    const classifications = this.getClassifications();
    const rules = this.getDomainRules();
    const goalMappings = this.queryAll<{
      goal_id: string;
      title: string;
      target_identifier: string;
    }>(
      `SELECT gm.goal_id, g.title, gm.target_identifier
       FROM goal_mappings gm
       JOIN goals g ON g.id = gm.goal_id
       WHERE gm.target_type = 'application'`
    );
    const goalByApp = new Map<string, { id: string; title: string }>();
    for (const gm of goalMappings) {
      goalByApp.set(gm.target_identifier.toLowerCase(), {
        id: gm.goal_id,
        title: gm.title,
      });
    }

    const windowStartMs = dayStartIso ? Date.parse(dayStartIso) : Number.NEGATIVE_INFINITY;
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
      const dur = dayStartIso
        ? this.computeClippedSessionSeconds(s, windowStartMs, nowMs)
        : Math.max(
            Number(s.duration_seconds),
            s.ended_at === null && Number.isFinite(Date.parse(s.started_at))
              ? Math.round((nowMs - Date.parse(s.started_at)) / 1000)
              : 0
          );
      if (dur <= 0 && s.ended_at !== null && dayStartIso) {
        continue;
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
      const cls = resolveTargetClassification({
        targetType: 'application',
        targetIdentifier: app.id,
        classifications,
        domainRules: rules,
      });
      const goal = goalByApp.get(app.id.toLowerCase());
      result.push({
        id: app.id,
        executableName: app.executable_name,
        displayName: app.display_name,
        category: cls.category,
        classificationSource: cls.source,
        totalActiveSeconds: stats?.totalSeconds ?? 0,
        sessionsCount: stats?.count ?? 0,
        lastUsedAt: stats?.lastUsedAt ?? null,
        associatedGoalId: goal?.id ?? null,
        associatedGoalTitle: goal?.title ?? null,
      });
    }

    return result.sort((a, b) => b.totalActiveSeconds - a.totalActiveSeconds);
  }

  public getWebsitesSummary(
    dayStartIso?: string,
    nowIso: string = new Date().toISOString()
  ): WebsiteSummary[] {
    const parentRows = this.queryAll<{
      id: string;
      started_at: string;
      ended_at: string | null;
      duration_seconds: number;
    }>(
      dayStartIso
        ? `SELECT id, started_at, ended_at, duration_seconds
           FROM activity_sessions
           WHERE session_type = 'active' AND started_at <= ? AND (ended_at IS NULL OR ended_at >= ?)`
        : `SELECT id, started_at, ended_at, duration_seconds
           FROM activity_sessions
           WHERE session_type = 'active'`,
      dayStartIso ? [nowIso, dayStartIso] : []
    );

    const classifications = this.getClassifications();
    const rules = this.getDomainRules();
    const goalRows = this.queryAll<{
      goal_id: string;
      title: string;
      target_identifier: string;
    }>(
      `SELECT gm.goal_id, g.title, gm.target_identifier
       FROM goal_mappings gm
       JOIN goals g ON g.id = gm.goal_id
       WHERE gm.target_type = 'domain'`
    );
    const goalByDomain = new Map<string, { id: string; title: string }>();
    for (const g of goalRows) {
      goalByDomain.set(g.target_identifier.toLowerCase(), {
        id: g.goal_id,
        title: g.title,
      });
    }

    const nowMs = Date.parse(nowIso);
    const agg = new Map<
      string,
      { totalSeconds: number; count: number; lastVisitedAt: string | null }
    >();

    for (const parent of parentRows) {
      let parentDur = Math.max(0, Number(parent.duration_seconds));
      if (parent.ended_at === null) {
        const startMs = Date.parse(parent.started_at);
        if (Number.isFinite(startMs)) {
          parentDur = Math.max(parentDur, Math.round((nowMs - startMs) / 1000));
        }
      }
      const { items } = this.computeParentAwareBrowserSeconds(
        parent.id,
        parentDur,
        nowMs
      );
      for (const item of items) {
        const entry = agg.get(item.domain) ?? {
          totalSeconds: 0,
          count: 0,
          lastVisitedAt: null,
        };
        entry.totalSeconds += item.durationSeconds;
        entry.count += 1;
        const last = item.endedAt ?? item.startedAt;
        if (!entry.lastVisitedAt || last > entry.lastVisitedAt) {
          entry.lastVisitedAt = last;
        }
        agg.set(item.domain, entry);
      }
    }

    const websites: WebsiteSummary[] = [];
    for (const [domain, stats] of agg.entries()) {
      const cls = resolveTargetClassification({
        targetType: 'domain',
        targetIdentifier: domain,
        classifications,
        domainRules: rules,
      });
      const goal = goalByDomain.get(domain.toLowerCase());
      const excluded = rules.some(
        (r) => !r.isEnabled && matchesDomainPattern(domain, r.domainPattern)
      );
      websites.push({
        domain,
        displayName: cls.displayName ?? formatDomainDisplayName(domain),
        category: cls.category,
        classificationSource: cls.source,
        isExcluded: excluded,
        totalSeconds: stats.totalSeconds,
        sessionsCount: stats.count,
        lastVisitedAt: stats.lastVisitedAt,
        associatedGoalId: goal?.id ?? null,
        associatedGoalTitle: goal?.title ?? null,
      });
    }

    return websites.sort((a, b) => b.totalSeconds - a.totalSeconds);
  }

  public getRecentSessions(
    limit = 40,
    nowIso: string = new Date().toISOString(),
    filters?: ActivityFilterOptions
  ): PersistedActivitySession[] {
    const range = filters
      ? resolveDateFilterRange(filters, new Date(nowIso))
      : null;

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
    }>(
      range
        ? `SELECT * FROM activity_sessions
           WHERE started_at <= ? AND (ended_at IS NULL OR ended_at >= ?)
           ORDER BY started_at DESC LIMIT ?`
        : 'SELECT * FROM activity_sessions ORDER BY started_at DESC LIMIT ?',
      range ? [range.endIso, range.startIso, limit] : [limit]
    );

    const nowMs = Date.parse(nowIso);
    let sessions = rows.map((row) => {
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

    if (filters?.applicationId && filters.applicationId !== 'all') {
      sessions = sessions.filter((s) => s.applicationId === filters.applicationId);
    }

    if (filters?.domain && filters.domain !== 'all') {
      const targetDomain = filters.domain.toLowerCase();
      const parentMap = this.getBrowserSessionsByParent(
        sessions.map((s) => s.id),
        nowIso
      );
      sessions = sessions.filter((s) =>
        (parentMap[s.id] ?? []).some((b) => b.domain.toLowerCase() === targetDomain)
      );
    }

    if (filters?.category && filters.category !== 'all') {
      const targetCategory = filters.category;
      const classifications = this.getClassifications();
      const rules = this.getDomainRules();
      const parentMap = this.getBrowserSessionsByParent(
        sessions.map((s) => s.id),
        nowIso
      );
      sessions = sessions.filter((s) => {
        if (isBrowserApplicationId(s.applicationId)) {
          const children = parentMap[s.id] ?? [];
          if (children.length > 0) {
            return children.some(
              (b) =>
                resolveTargetClassification({
                  targetType: 'domain',
                  targetIdentifier: b.domain,
                  classifications,
                  domainRules: rules,
                }).category === targetCategory
            );
          }
        }
        return (
          resolveTargetClassification({
            targetType: 'application',
            targetIdentifier: s.applicationId,
            classifications,
            domainRules: rules,
          }).category === targetCategory
        );
      });
    }

    return sessions;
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

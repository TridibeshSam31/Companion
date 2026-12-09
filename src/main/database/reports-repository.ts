import type {
  AiProviderKind,
  AiSettings,
  AiSettingsUpdateInput,
  AiStructuredInsights,
  DailyGoalProgressSummary,
  DailyReport,
  DailyReportMetrics,
  RecommendationStatus,
  ReportGenerationStatus,
  ReportRecommendation,
  WeeklyMetrics,
  WeeklyReport,
} from '@shared/types';
import { CompanionSqliteDatabase } from './sqlite-database';

let repSeq = 1;
function nextRepId(prefix: string): string {
  repSeq += 1;
  return `${prefix}-${Date.now()}-${repSeq}`;
}

interface DailyReportRow extends Record<string, unknown> {
  id: string;
  report_date: string;
  timezone: string;
  generation_status: ReportGenerationStatus;
  generated_at: string;
  active_minutes: number;
  idle_minutes: number;
  locked_minutes: number;
  productive_minutes: number;
  learning_minutes: number;
  entertainment_minutes: number;
  communication_minutes: number;
  neutral_minutes: number;
  unknown_minutes: number;
  goal_completion_summary_json: string;
  metrics_json: string;
  ai_summary: string | null;
  ai_insights_json: string | null;
  ai_provider: string | null;
  ai_model: string | null;
  ai_error: string | null;
  is_missed_recovery: number;
  created_at: string;
  updated_at: string;
}

interface RecommendationRow extends Record<string, unknown> {
  id: string;
  report_id: string;
  title: string;
  description: string;
  action: string;
  status: RecommendationStatus;
  created_at: string;
  updated_at: string;
}

interface WeeklyReportRow extends Record<string, unknown> {
  id: string;
  week_start_date: string;
  week_end_date: string;
  timezone: string;
  metrics_json: string;
  ai_summary: string | null;
  ai_insights_json: string | null;
  generated_at: string;
}

interface AiSettingsRow extends Record<string, unknown> {
  id: number;
  provider: AiProviderKind;
  model: string;
  enabled: number;
  consent_given: number;
  consent_updated_at: string | null;
  encrypted_api_key_b64: string | null;
  created_at: string;
  updated_at: string;
}

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class ReportsRepository {
  private readonly db: CompanionSqliteDatabase;

  constructor(db: CompanionSqliteDatabase) {
    this.db = db;
  }

  private mapRecommendationRow(row: RecommendationRow): ReportRecommendation {
    return {
      id: row.id,
      reportId: row.report_id,
      title: row.title,
      description: row.description,
      action: row.action,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private getRecommendationsForReport(reportId: string): ReportRecommendation[] {
    const rows = this.db.selectAll<RecommendationRow>(
      'SELECT * FROM report_recommendations WHERE report_id = ? ORDER BY created_at ASC',
      [reportId]
    );
    return rows.map((r) => this.mapRecommendationRow(r));
  }

  private mapDailyReportRow(row: DailyReportRow): DailyReport {
    return {
      id: row.id,
      reportDate: row.report_date,
      timezone: row.timezone,
      generationStatus: row.generation_status,
      generatedAt: row.generated_at,
      activeMinutes: row.active_minutes,
      idleMinutes: row.idle_minutes,
      lockedMinutes: row.locked_minutes,
      productiveMinutes: row.productive_minutes,
      learningMinutes: row.learning_minutes,
      entertainmentMinutes: row.entertainment_minutes,
      communicationMinutes: row.communication_minutes,
      neutralMinutes: row.neutral_minutes,
      unknownMinutes: row.unknown_minutes,
      goalCompletionSummary: safeJsonParse<DailyGoalProgressSummary[]>(
        row.goal_completion_summary_json,
        []
      ),
      metrics: safeJsonParse<DailyReportMetrics>(row.metrics_json, {
        reportDate: row.report_date,
        timezone: row.timezone,
        trackingCompleteness: 'none',
        totalTrackedMinutes: 0,
        activeMinutes: row.active_minutes,
        idleMinutes: row.idle_minutes,
        lockedMinutes: row.locked_minutes,
        browserActiveMinutes: 0,
        categoriesMinutes: {
          productive: row.productive_minutes,
          learning: row.learning_minutes,
          communication: row.communication_minutes,
          entertainment: row.entertainment_minutes,
          neutral: row.neutral_minutes,
          unknown: row.unknown_minutes,
        },
        goals: [],
        topApplications: [],
        topBrowsers: [],
        topDomains: [],
        habits: {
          applicationSwitches: 0,
          longestActiveSessionMinutes: 0,
          idlePeriodsCount: 0,
          browserActiveMinutes: 0,
          learningDistributionByBlock: { morning: 0, afternoon: 0, evening: 0, night: 0 },
          entertainmentDistributionByBlock: {
            morning: 0,
            afternoon: 0,
            evening: 0,
            night: 0,
          },
        },
        comparisonWithPreviousDay: {
          previousReportDate: null,
          activeMinutesDelta: null,
          learningMinutesDelta: null,
          productiveMinutesDelta: null,
          entertainmentMinutesDelta: null,
          idleMinutesDelta: null,
        },
      }),
      aiSummary: row.ai_summary,
      aiInsights: safeJsonParse<AiStructuredInsights | null>(row.ai_insights_json, null),
      aiProvider: row.ai_provider,
      aiModel: row.ai_model,
      aiError: row.ai_error,
      isMissedRecovery: row.is_missed_recovery === 1,
      recommendations: this.getRecommendationsForReport(row.id),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public getDailyReportByDate(reportDate: string): DailyReport | null {
    const row = this.db.selectOne<DailyReportRow>(
      'SELECT * FROM daily_reports WHERE report_date = ?',
      [reportDate]
    );
    return row ? this.mapDailyReportRow(row) : null;
  }

  public listDailyReports(options?: {
    limit?: number;
    startDate?: string;
    endDate?: string;
  }): DailyReport[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (options?.startDate) {
      conditions.push('report_date >= ?');
      params.push(options.startDate);
    }
    if (options?.endDate) {
      conditions.push('report_date <= ?');
      params.push(options.endDate);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.max(1, Math.min(365, options?.limit ?? 30));
    params.push(limit);

    const rows = this.db.selectAll<DailyReportRow>(
      `SELECT * FROM daily_reports ${whereClause} ORDER BY report_date DESC LIMIT ?`,
      params
    );
    return rows.map((row) => this.mapDailyReportRow(row));
  }

  public upsertDailyReport(params: {
    metrics: DailyReportMetrics;
    generationStatus: ReportGenerationStatus;
    generatedAt: string;
    aiSummary: string | null;
    aiInsights: AiStructuredInsights | null;
    aiProvider: string | null;
    aiModel: string | null;
    aiError: string | null;
    isMissedRecovery: boolean;
    recommendations: Array<{ title: string; description: string; action: string }>;
  }): DailyReport {
    return this.db.transaction(() => {
      const now = new Date().toISOString();
      const existing = this.db.selectOne<{ id: string }>(
        'SELECT id FROM daily_reports WHERE report_date = ?',
        [params.metrics.reportDate]
      );
      const reportId = existing?.id ?? nextRepId('drep');
      const m = params.metrics;

      if (existing) {
        this.db.executeSql(
          `UPDATE daily_reports
           SET timezone = ?, generation_status = ?, generated_at = ?,
               active_minutes = ?, idle_minutes = ?, locked_minutes = ?,
               productive_minutes = ?, learning_minutes = ?, entertainment_minutes = ?,
               communication_minutes = ?, neutral_minutes = ?, unknown_minutes = ?,
               goal_completion_summary_json = ?, metrics_json = ?,
               ai_summary = ?, ai_insights_json = ?, ai_provider = ?, ai_model = ?, ai_error = ?,
               is_missed_recovery = ?, updated_at = ?
           WHERE id = ?`,
          [
            m.timezone,
            params.generationStatus,
            params.generatedAt,
            m.activeMinutes,
            m.idleMinutes,
            m.lockedMinutes,
            m.categoriesMinutes.productive,
            m.categoriesMinutes.learning,
            m.categoriesMinutes.entertainment,
            m.categoriesMinutes.communication,
            m.categoriesMinutes.neutral,
            m.categoriesMinutes.unknown,
            JSON.stringify(m.goals),
            JSON.stringify(m),
            params.aiSummary,
            params.aiInsights ? JSON.stringify(params.aiInsights) : null,
            params.aiProvider,
            params.aiModel,
            params.aiError,
            params.isMissedRecovery ? 1 : 0,
            now,
            reportId,
          ]
        );
        this.db.executeSql('DELETE FROM report_recommendations WHERE report_id = ?', [
          reportId,
        ]);
      } else {
        this.db.executeSql(
          `INSERT INTO daily_reports (
            id, report_date, timezone, generation_status, generated_at,
            active_minutes, idle_minutes, locked_minutes,
            productive_minutes, learning_minutes, entertainment_minutes,
            communication_minutes, neutral_minutes, unknown_minutes,
            goal_completion_summary_json, metrics_json,
            ai_summary, ai_insights_json, ai_provider, ai_model, ai_error,
            is_missed_recovery, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            reportId,
            m.reportDate,
            m.timezone,
            params.generationStatus,
            params.generatedAt,
            m.activeMinutes,
            m.idleMinutes,
            m.lockedMinutes,
            m.categoriesMinutes.productive,
            m.categoriesMinutes.learning,
            m.categoriesMinutes.entertainment,
            m.categoriesMinutes.communication,
            m.categoriesMinutes.neutral,
            m.categoriesMinutes.unknown,
            JSON.stringify(m.goals),
            JSON.stringify(m),
            params.aiSummary,
            params.aiInsights ? JSON.stringify(params.aiInsights) : null,
            params.aiProvider,
            params.aiModel,
            params.aiError,
            params.isMissedRecovery ? 1 : 0,
            now,
            now,
          ]
        );
      }

      for (const rec of params.recommendations) {
        this.db.executeSql(
          `INSERT INTO report_recommendations (
            id, report_id, title, description, action, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
          [nextRepId('rec'), reportId, rec.title, rec.description, rec.action, now, now]
        );
      }

      return this.getDailyReportByDate(m.reportDate)!;
    });
  }

  public getRecentRecommendations(limit = 30): ReportRecommendation[] {
    const rows = this.db.selectAll<RecommendationRow>(
      'SELECT * FROM report_recommendations ORDER BY created_at DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => this.mapRecommendationRow(r));
  }

  public updateRecommendationStatus(
    recommendationId: string,
    status: RecommendationStatus
  ): ReportRecommendation {
    const now = new Date().toISOString();
    this.db.executeSql(
      'UPDATE report_recommendations SET status = ?, updated_at = ? WHERE id = ?',
      [status, now, recommendationId]
    );
    const updated = this.db.selectOne<RecommendationRow>(
      'SELECT * FROM report_recommendations WHERE id = ?',
      [recommendationId]
    );
    if (!updated) {
      throw new Error(`Recommendation not found: ${recommendationId}`);
    }
    return this.mapRecommendationRow(updated);
  }

  public upsertWeeklyReport(params: {
    metrics: WeeklyMetrics;
    aiSummary: string | null;
    aiInsights: AiStructuredInsights | null;
    generatedAt: string;
  }): WeeklyReport {
    return this.db.transaction(() => {
      const now = new Date().toISOString();
      const existing = this.db.selectOne<{ id: string }>(
        'SELECT id FROM weekly_reports WHERE week_start_date = ?',
        [params.metrics.weekStartDate]
      );
      const id = existing?.id ?? nextRepId('wrep');

      if (existing) {
        this.db.executeSql(
          `UPDATE weekly_reports
           SET week_end_date = ?, timezone = ?, metrics_json = ?, ai_summary = ?, ai_insights_json = ?, generated_at = ?, updated_at = ?
           WHERE id = ?`,
          [
            params.metrics.weekEndDate,
            params.metrics.timezone,
            JSON.stringify(params.metrics),
            params.aiSummary,
            params.aiInsights ? JSON.stringify(params.aiInsights) : null,
            params.generatedAt,
            now,
            id,
          ]
        );
      } else {
        this.db.executeSql(
          `INSERT INTO weekly_reports (
            id, week_start_date, week_end_date, timezone, metrics_json, ai_summary, ai_insights_json, generated_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            params.metrics.weekStartDate,
            params.metrics.weekEndDate,
            params.metrics.timezone,
            JSON.stringify(params.metrics),
            params.aiSummary,
            params.aiInsights ? JSON.stringify(params.aiInsights) : null,
            params.generatedAt,
            now,
            now,
          ]
        );
      }

      return {
        id,
        weekStartDate: params.metrics.weekStartDate,
        weekEndDate: params.metrics.weekEndDate,
        timezone: params.metrics.timezone,
        metrics: params.metrics,
        aiSummary: params.aiSummary,
        aiInsights: params.aiInsights,
        generatedAt: params.generatedAt,
      };
    });
  }

  public listWeeklyReports(limit = 12): WeeklyReport[] {
    const rows = this.db.selectAll<WeeklyReportRow>(
      'SELECT * FROM weekly_reports ORDER BY week_start_date DESC LIMIT ?',
      [limit]
    );
    return rows.map((row) => ({
      id: row.id,
      weekStartDate: row.week_start_date,
      weekEndDate: row.week_end_date,
      timezone: row.timezone,
      metrics: JSON.parse(row.metrics_json) as WeeklyMetrics,
      aiSummary: row.ai_summary,
      aiInsights: safeJsonParse<AiStructuredInsights | null>(row.ai_insights_json, null),
      generatedAt: row.generated_at,
    }));
  }

  public deleteAiReports(): number {
    const countRow = this.db.selectOne<{ cnt: number }>(
      "SELECT COUNT(*) as cnt FROM daily_reports WHERE ai_summary IS NOT NULL OR ai_insights_json IS NOT NULL OR generation_status = 'ai_enriched'"
    );
    const weeklyCount = this.db.selectOne<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM weekly_reports WHERE ai_summary IS NOT NULL OR ai_insights_json IS NOT NULL'
    );
    const total = (countRow?.cnt ?? 0) + (weeklyCount?.cnt ?? 0);

    this.db.transaction(() => {
      this.db.executeSql(
        `UPDATE daily_reports
         SET ai_summary = NULL,
             ai_insights_json = NULL,
             ai_provider = NULL,
             ai_model = NULL,
             ai_error = NULL,
             generation_status = CASE
               WHEN generation_status = 'ai_enriched' THEN 'deterministic_only'
               ELSE generation_status
             END,
             updated_at = ?`,
        [new Date().toISOString()]
      );
      this.db.executeSql(
        `UPDATE weekly_reports
         SET ai_summary = NULL,
             ai_insights_json = NULL,
             updated_at = ?`,
        [new Date().toISOString()]
      );
    });

    return total;
  }

  public getAiSettings(): AiSettings {
    let row = this.db.selectOne<AiSettingsRow>('SELECT * FROM ai_settings WHERE id = 1');
    if (!row) {
      const now = new Date().toISOString();
      this.db.executeSql(
        `INSERT INTO ai_settings (
          id, provider, model, enabled, consent_given, consent_updated_at, encrypted_api_key_b64, created_at, updated_at
        ) VALUES (1, 'none', 'gpt-4o-mini', 0, 0, NULL, NULL, ?, ?)`,
        [now, now]
      );
      row = this.db.selectOne<AiSettingsRow>('SELECT * FROM ai_settings WHERE id = 1')!;
    }
    return {
      id: row.id,
      provider: row.provider,
      model: row.model,
      enabled: row.enabled === 1,
      consentGiven: row.consent_given === 1,
      consentUpdatedAt: row.consent_updated_at,
      hasApiKey: Boolean(row.encrypted_api_key_b64),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public updateAiSettings(updates: AiSettingsUpdateInput): AiSettings {
    const current = this.getAiSettings();
    const now = new Date().toISOString();
    const nextProvider = updates.provider ?? current.provider;
    const nextModel = updates.model?.trim() || current.model;
    const nextEnabled = updates.enabled ?? current.enabled;
    const nextConsent = updates.consentGiven ?? current.consentGiven;
    const consentUpdatedAt =
      updates.consentGiven !== undefined && updates.consentGiven !== current.consentGiven
        ? now
        : current.consentUpdatedAt;

    this.db.executeSql(
      `UPDATE ai_settings
       SET provider = ?, model = ?, enabled = ?, consent_given = ?, consent_updated_at = ?, updated_at = ?
       WHERE id = 1`,
      [
        nextProvider,
        nextModel,
        nextEnabled ? 1 : 0,
        nextConsent ? 1 : 0,
        consentUpdatedAt,
        now,
      ]
    );
    return this.getAiSettings();
  }

  public setEncryptedApiKey(encryptedBase64: string | null): AiSettings {
    this.getAiSettings();
    this.db.executeSql(
      'UPDATE ai_settings SET encrypted_api_key_b64 = ?, updated_at = ? WHERE id = 1',
      [encryptedBase64, new Date().toISOString()]
    );
    return this.getAiSettings();
  }

  public getEncryptedApiKey(): string | null {
    this.getAiSettings();
    const row = this.db.selectOne<{ encrypted_api_key_b64: string | null }>(
      'SELECT encrypted_api_key_b64 FROM ai_settings WHERE id = 1'
    );
    return row?.encrypted_api_key_b64 ?? null;
  }
}

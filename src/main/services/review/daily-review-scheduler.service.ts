import type { DailyReport } from '@shared/types';
import type { ReportsRepository } from '../../database/reports-repository';
import {
  formatLocalDateKey,
  getLocalDayBounds,
  shiftLocalDateKey,
} from '../analytics/time-normalization.service';
import { InsightGeneratorService } from '../ai/insight-generator.service';

export interface DesktopNotificationAdapter {
  isSupported: () => boolean;
  showReviewReadyNotification: (options: {
    reportDate: string;
    title: string;
    body: string;
    onClick: () => void;
  }) => void;
}

export interface DailyReviewSchedulerOptions {
  reportsRepo: ReportsRepository;
  insightGenerator: InsightGeneratorService;
  hasActivityOnDate: (dateKey: string, startIso: string, endIso: string) => boolean;
  isTrackingEnabled: () => boolean;
  getReviewTimeLocal: () => string;
  getLastDismissedReviewDate: () => string | null;
  onReportGenerated: (report: DailyReport, notifyUser: boolean) => void;
  onReportFailed: (reportDate: string, errorMessage: string) => void;
  onNotificationClick: (reportDate: string) => void;
  desktopNotification?: DesktopNotificationAdapter;
  checkIntervalMs?: number;
  now?: () => Date;
}

function parseMinutesSinceMidnight(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 22 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

export class DailyReviewSchedulerService {
  private readonly options: DailyReviewSchedulerOptions;
  private readonly inFlightDates = new Set<string>();
  private readonly now: () => Date;
  private timer: NodeJS.Timeout | null = null;

  constructor(options: DailyReviewSchedulerOptions) {
    this.options = options;
    this.now = options.now ?? (() => new Date());
  }

  public start(): void {
    if (this.timer) {
      return;
    }
    const intervalMs = this.options.checkIntervalMs ?? 30_000;
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    this.timer.unref?.();
    void this.recoverMissedReportsAndCheckToday();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async recoverMissedReportsAndCheckToday(): Promise<{
    recoveredReport: DailyReport | null;
    todayReport: DailyReport | null;
  }> {
    const nowDate = this.now();
    const todayKey = formatLocalDateKey(nowDate);
    const yesterdayKey = shiftLocalDateKey(todayKey, -1);

    const recoveredReport = await this.generateIfEligible(yesterdayKey, {
      isMissedRecovery: true,
      notifyIfGenerated: false,
    });
    const todayReport = await this.checkScheduledToday(nowDate);
    return { recoveredReport, todayReport };
  }

  public async tick(): Promise<DailyReport | null> {
    return this.checkScheduledToday(this.now());
  }

  private async checkScheduledToday(nowDate: Date): Promise<DailyReport | null> {
    const todayKey = formatLocalDateKey(nowDate);
    const currentMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
    const configuredMinutes = parseMinutesSinceMidnight(
      this.options.getReviewTimeLocal()
    );

    if (currentMinutes < configuredMinutes) {
      return null;
    }

    const alreadyDismissedToday =
      this.options.getLastDismissedReviewDate() === todayKey;

    return this.generateIfEligible(todayKey, {
      isMissedRecovery: false,
      notifyIfGenerated: !alreadyDismissedToday,
    });
  }

  private async generateIfEligible(
    dateKey: string,
    opts: { isMissedRecovery: boolean; notifyIfGenerated: boolean }
  ): Promise<DailyReport | null> {
    if (this.inFlightDates.has(dateKey)) {
      return null;
    }

    // Never duplicate an existing daily report.
    const existing = this.options.reportsRepo.getDailyReportByDate(dateKey);
    if (existing) {
      return null;
    }

    if (!this.options.isTrackingEnabled()) {
      return null;
    }

    const bounds = getLocalDayBounds(dateKey);
    if (!this.options.hasActivityOnDate(dateKey, bounds.startIso, bounds.endIso)) {
      return null;
    }

    this.inFlightDates.add(dateKey);
    try {
      const report = await this.options.insightGenerator.generateDailyReport(dateKey, {
        isMissedRecovery: opts.isMissedRecovery,
        forceRegenerate: false,
      });

      this.options.onReportGenerated(report, opts.notifyIfGenerated);

      if (
        opts.notifyIfGenerated &&
        this.options.desktopNotification?.isSupported()
      ) {
        this.options.desktopNotification.showReviewReadyNotification({
          reportDate: report.reportDate,
          title: 'COMPANION Daily Review Ready',
          body: 'Hey! Your day is ready for a little review. Want to see how things went?',
          onClick: () => this.options.onNotificationClick(report.reportDate),
        });
      }

      return report;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Daily review report generation failed.';
      this.options.onReportFailed(dateKey, msg);
      return null;
    } finally {
      this.inFlightDates.delete(dateKey);
    }
  }
}

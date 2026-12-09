import {
  DEFAULT_CAT_SOUND_SETTINGS,
  type CatNotification,
  type CatNotificationAction,
  type CatNotificationType,
  type CatSoundEffect,
  type CatSoundSettings,
  type PersistedUserSettings,
} from '@shared/types';
import type { CompanionSqliteDatabase } from '../database/sqlite-database';

interface CatNotificationRow extends Record<string, unknown> {
  id: string;
  dedupe_key: string;
  type: CatNotificationType;
  title: string;
  message: string;
  priority: 'low' | 'normal' | 'high';
  created_at: string;
  expires_at: string | null;
  actions_json: string;
  voice_text: string | null;
  sound_effect: CatSoundEffect;
  dismissed_at: string | null;
  sound_played_at: string | null;
}

let notifSeq = 1;
function nextNotifId(): string {
  notifSeq += 1;
  return `catn-${Date.now()}-${notifSeq}`;
}

export function normalizeCatSoundSettings(
  settings?: Partial<PersistedUserSettings> | null
): CatSoundSettings {
  return {
    catVoiceEnabled:
      settings?.catVoiceEnabled ?? DEFAULT_CAT_SOUND_SETTINGS.catVoiceEnabled,
    soundEffectsEnabled:
      settings?.soundEffectsEnabled ?? DEFAULT_CAT_SOUND_SETTINGS.soundEffectsEnabled,
    voiceVolume: settings?.voiceVolume ?? DEFAULT_CAT_SOUND_SETTINGS.voiceVolume,
    soundEffectsVolume:
      settings?.soundEffectsVolume ?? DEFAULT_CAT_SOUND_SETTINGS.soundEffectsVolume,
    voiceId: settings?.voiceId ?? DEFAULT_CAT_SOUND_SETTINGS.voiceId,
    voiceSpeed: settings?.voiceSpeed ?? DEFAULT_CAT_SOUND_SETTINGS.voiceSpeed,
    muteAll: settings?.muteAll ?? DEFAULT_CAT_SOUND_SETTINGS.muteAll,
    startupGreetingEnabled:
      settings?.startupGreetingEnabled ??
      DEFAULT_CAT_SOUND_SETTINGS.startupGreetingEnabled,
    returnGreetingEnabled:
      settings?.returnGreetingEnabled ??
      DEFAULT_CAT_SOUND_SETTINGS.returnGreetingEnabled,
    greetingCooldownMinutes:
      settings?.greetingCooldownMinutes ??
      DEFAULT_CAT_SOUND_SETTINGS.greetingCooldownMinutes,
    responseCooldownSeconds:
      settings?.responseCooldownSeconds ??
      DEFAULT_CAT_SOUND_SETTINGS.responseCooldownSeconds,
    inactivityReturnMinutes:
      settings?.inactivityReturnMinutes ??
      DEFAULT_CAT_SOUND_SETTINGS.inactivityReturnMinutes,
    notificationDurationSeconds:
      settings?.notificationDurationSeconds ??
      DEFAULT_CAT_SOUND_SETTINGS.notificationDurationSeconds,
    quietHoursEnabled:
      settings?.quietHoursEnabled ?? DEFAULT_CAT_SOUND_SETTINGS.quietHoursEnabled,
    quietHoursStart:
      settings?.quietHoursStart ?? DEFAULT_CAT_SOUND_SETTINGS.quietHoursStart,
    quietHoursEnd:
      settings?.quietHoursEnd ?? DEFAULT_CAT_SOUND_SETTINGS.quietHoursEnd,
  };
}

function parseMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function isWithinQuietHours(
  settings: Pick<
    CatSoundSettings,
    'quietHoursEnabled' | 'quietHoursStart' | 'quietHoursEnd'
  >,
  now: Date = new Date()
): boolean {
  if (!settings.quietHoursEnabled) {
    return false;
  }
  const startMin = parseMinutes(settings.quietHoursStart);
  const endMin = parseMinutes(settings.quietHoursEnd);
  if (startMin === null || endMin === null || startMin === endMin) {
    return false;
  }
  const currentMin = now.getHours() * 60 + now.getMinutes();
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight wraparound (e.g. 23:00 to 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

export interface CreateCatNotificationInput {
  dedupeKey: string;
  type: CatNotificationType;
  title: string;
  message: string;
  priority?: 'low' | 'normal' | 'high';
  actions: CatNotificationAction[];
  voiceText?: string | null;
  soundEffect?: CatSoundEffect;
  durationSeconds?: number;
}

export class CatNotificationManager {
  private readonly db: CompanionSqliteDatabase | null;
  private readonly now: () => Date;
  private activeNotification: CatNotification | null = null;
  private readonly memoryByDedupe = new Map<string, CatNotification>();
  private readonly recoveredIds = new Set<string>();

  constructor(
    db: CompanionSqliteDatabase | null,
    options: { now?: () => Date } = {}
  ) {
    this.db = db;
    this.now = options.now ?? (() => new Date());
    if (this.db) {
      this.restoreActiveFromDb();
    }
  }

  private mapRow(row: CatNotificationRow): CatNotification {
    let parsedActions: CatNotificationAction[] = [];
    try {
      parsedActions = JSON.parse(row.actions_json) as CatNotificationAction[];
    } catch {
      parsedActions = [];
    }
    return {
      id: row.id,
      dedupeKey: row.dedupe_key,
      type: row.type,
      title: row.title,
      message: row.message,
      priority: row.priority,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      actions: parsedActions,
      voiceText: row.voice_text,
      soundEffect: row.sound_effect,
      dismissedAt: row.dismissed_at,
      soundPlayedAt: row.sound_played_at,
    };
  }

  private restoreActiveFromDb(): void {
    if (!this.db) return;
    const nowIso = this.now().toISOString();
    const row = this.db.selectOne<CatNotificationRow>(
      `SELECT * FROM cat_notifications
       WHERE dismissed_at IS NULL
         AND (expires_at IS NULL OR expires_at > ?)
       ORDER BY created_at DESC LIMIT 1`,
      [nowIso]
    );
    this.activeNotification = row ? this.mapRow(row) : null;
    if (this.activeNotification) {
      this.recoveredIds.add(this.activeNotification.id);
    }
  }

  public getActiveNotification(): CatNotification | null {
    if (this.activeNotification?.dismissedAt) {
      this.activeNotification = null;
      return null;
    }
    if (this.activeNotification?.expiresAt) {
      const expMs = Date.parse(this.activeNotification.expiresAt);
      if (Number.isFinite(expMs) && this.now().getTime() >= expMs) {
        this.activeNotification = null;
      }
    }
    return this.activeNotification;
  }

  public getByDedupeKey(dedupeKey: string): CatNotification | null {
    if (this.db) {
      const row = this.db.selectOne<CatNotificationRow>(
        'SELECT * FROM cat_notifications WHERE dedupe_key = ?',
        [dedupeKey]
      );
      return row ? this.mapRow(row) : null;
    }
    return this.memoryByDedupe.get(dedupeKey) ?? null;
  }

  /**
   * Dispatches a Cat notification cleanly, enforcing persistence-backed deduplication.
   * Returns `{ notification, isNew }` — callers only trigger entrance animation & sound when `isNew` is true
   * and `notification.soundPlayedAt` is unset.
   */
  public dispatch(input: CreateCatNotificationInput): {
    notification: CatNotification | null;
    isNew: boolean;
    shouldPlayAudio: boolean;
  } {
    const existing = this.getByDedupeKey(input.dedupeKey);
    if (existing) {
      if (existing.dismissedAt) {
        return { notification: null, isNew: false, shouldPlayAudio: false };
      }
      this.activeNotification = existing;
      const recoveredFromPriorSession = this.recoveredIds.has(existing.id);
      return {
        notification: existing,
        isNew: false,
        shouldPlayAudio: !existing.soundPlayedAt && !recoveredFromPriorSession,
      };
    }

    const nowDate = this.now();
    const createdAt = nowDate.toISOString();
    const durationSeconds = input.durationSeconds ?? 15;
    // Daily review and high-priority notifications can stay pinned if durationSeconds <= 0,
    // otherwise calculate expiresAt cleanly.
    const expiresAt =
      durationSeconds > 0
        ? new Date(nowDate.getTime() + durationSeconds * 1000).toISOString()
        : null;

    const record: CatNotification = {
      id: nextNotifId(),
      dedupeKey: input.dedupeKey,
      type: input.type,
      title: input.title,
      message: input.message,
      priority: input.priority ?? 'normal',
      createdAt,
      expiresAt,
      actions: input.actions,
      voiceText: input.voiceText ?? null,
      soundEffect: input.soundEffect ?? 'notification_chime',
      dismissedAt: null,
      soundPlayedAt: null,
    };

    if (this.db) {
      this.db.executeSql(
        `INSERT INTO cat_notifications (
          id, dedupe_key, type, title, message, priority, created_at, expires_at,
          actions_json, voice_text, sound_effect, dismissed_at, sound_played_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
        [
          record.id,
          record.dedupeKey,
          record.type,
          record.title,
          record.message,
          record.priority,
          record.createdAt,
          record.expiresAt,
          JSON.stringify(record.actions),
          record.voiceText,
          record.soundEffect,
        ]
      );
    } else {
      this.memoryByDedupe.set(record.dedupeKey, record);
    }

    this.activeNotification = record;
    return { notification: record, isNew: true, shouldPlayAudio: true };
  }

  public markSoundPlayed(notificationId: string): void {
    const playedIso = this.now().toISOString();
    if (this.activeNotification?.id === notificationId) {
      this.activeNotification = {
        ...this.activeNotification,
        soundPlayedAt: playedIso,
      };
    }
    if (this.db) {
      this.db.executeSql(
        'UPDATE cat_notifications SET sound_played_at = ? WHERE id = ? AND sound_played_at IS NULL',
        [playedIso, notificationId]
      );
    }
  }

  public dismiss(notificationId: string): CatNotification | null {
    const dismissedIso = this.now().toISOString();
    if (this.db) {
      this.db.executeSql(
        'UPDATE cat_notifications SET dismissed_at = ? WHERE id = ?',
        [dismissedIso, notificationId]
      );
    } else {
      for (const [key, item] of this.memoryByDedupe.entries()) {
        if (item.id === notificationId) {
          this.memoryByDedupe.set(key, { ...item, dismissedAt: dismissedIso });
        }
      }
    }

    const current = this.activeNotification;
    if (current?.id === notificationId) {
      this.activeNotification = null;
      return { ...current, dismissedAt: dismissedIso };
    }
    return null;
  }

  public buildDailyReviewNotification(
    reportDate: string,
    durationSeconds = 0
  ): CreateCatNotificationInput {
    return {
      dedupeKey: `daily_review:${reportDate}`,
      type: 'daily_review',
      title: 'Daily Review Ready',
      message: "Your daily review is ready! Want to see how you spent your day?",
      priority: 'high',
      durationSeconds,
      soundEffect: 'notification_chime',
      voiceText: "Your daily review is ready! Want to see how you spent your day?",
      actions: [
        {
          id: 'show_my_activity',
          label: 'Show my activity',
          kind: 'primary',
          targetSection: 'review',
        },
        {
          id: 'later',
          label: 'Later',
          kind: 'dismiss',
        },
      ],
    };
  }

  public shouldTriggerStartupGreeting(
    settings: Pick<
      PersistedUserSettings,
      | 'startupGreetingEnabled'
      | 'greetingCooldownMinutes'
      | 'lastGreetingAt'
      | 'quietHoursEnabled'
      | 'quietHoursStart'
      | 'quietHoursEnd'
    >,
    now: Date = this.now()
  ): boolean {
    if (settings.startupGreetingEnabled === false) {
      return false;
    }
    if (isWithinQuietHours(normalizeCatSoundSettings(settings), now)) {
      return false;
    }
    const cooldownMin =
      settings.greetingCooldownMinutes ??
      DEFAULT_CAT_SOUND_SETTINGS.greetingCooldownMinutes;
    if (cooldownMin > 0 && settings.lastGreetingAt) {
      const lastMs = Date.parse(settings.lastGreetingAt);
      if (Number.isFinite(lastMs) && now.getTime() - lastMs < cooldownMin * 60_000) {
        return false;
      }
    }
    return true;
  }

  public buildStartupGreetingNotification(options: {
    isFirstLaunch: boolean;
    lastAppLaunchAt?: string | null;
    durationSeconds?: number;
    now?: Date;
    dedupeKey?: string;
  }): {
    kind: 'first_launch' | 'long_break' | 'regular';
    input: CreateCatNotificationInput;
  } {
    const nowDate = options.now ?? this.now();
    let kind: 'first_launch' | 'long_break' | 'regular' = 'regular';
    let message =
      "Hey! Welcome back. Ready to make today count? I hope you achieve everything you're working towards!";

    if (options.isFirstLaunch) {
      kind = 'first_launch';
      message =
        "Hey there! I'm so happy you're here. Let's make today a great one. I hope you achieve all your goals!";
    } else if (options.lastAppLaunchAt) {
      const prevMs = Date.parse(options.lastAppLaunchAt);
      const longBreakMs = 48 * 60 * 60_000;
      if (Number.isFinite(prevMs) && nowDate.getTime() - prevMs >= longBreakMs) {
        kind = 'long_break';
        message =
          "Hey, you're back! I've missed having you around. Let's get back on track, one step at a time.";
      }
    }

    return {
      kind,
      input: {
        dedupeKey:
          options.dedupeKey ?? `startup_greeting:${nowDate.getTime()}`,
        type: 'startup_greeting',
        title:
          kind === 'first_launch'
            ? 'Nice to Meet You!'
            : kind === 'long_break'
              ? 'Welcome Back!'
              : 'Good to See You!',
        message,
        priority: 'normal',
        durationSeconds: options.durationSeconds ?? 15,
        soundEffect: 'soft_idle',
        voiceText: message,
        actions: [{ id: 'later', label: 'Thanks!', kind: 'dismiss' }],
      },
    };
  }
}

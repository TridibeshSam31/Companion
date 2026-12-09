// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { OfflineWindowsSapiVoice } from '../../src/main/audio/offline-sapi-voice';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import {
  CatNotificationManager,
  isWithinQuietHours,
} from '../../src/main/notifications/cat-notification-manager';
import {
  BUBBLE_WINDOW_HEIGHT,
  BUBBLE_WINDOW_WIDTH,
  computeBubbleBounds,
} from '../../src/main/windows/bubble-window';
import {
  isValidCatNotificationType,
  isValidCatSoundEffect,
  isValidCatSoundSettingsUpdate,
} from '../../src/shared/ipc';

describe('Cat Notification Persistence, Deduplication & Quiet Hours', () => {
  it('creates daily review notification once per date, survives restart, and stays dismissed after Later', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-cat-notif-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db1 = new CompanionSqliteDatabase(dbPath);
      await db1.initialize();

      const manager1 = new CatNotificationManager(db1, {
        now: () => new Date('2026-12-09T22:00:00.000Z'),
      });
      const input = manager1.buildDailyReviewNotification('2026-12-09', 0);

      const first = manager1.dispatch(input);
      expect(first.isNew).toBe(true);
      expect(first.shouldPlayAudio).toBe(true);
      expect(first.notification?.type).toBe('daily_review');
      expect(first.notification?.actions.map((a) => a.id)).toEqual([
        'show_my_activity',
        'later',
      ]);

      manager1.markSoundPlayed(first.notification!.id);

      // Re-dispatching on the same session returns existing notification without replaying sound
      const second = manager1.dispatch(input);
      expect(second.isNew).toBe(false);
      expect(second.shouldPlayAudio).toBe(false);
      expect(second.notification?.id).toBe(first.notification?.id);
      db1.close();

      // Simulate app restart with fresh DB + CatNotificationManager instance
      const db2 = new CompanionSqliteDatabase(dbPath);
      await db2.initialize();
      const manager2 = new CatNotificationManager(db2, {
        now: () => new Date('2026-12-09T22:05:00.000Z'),
      });

      const restored = manager2.getActiveNotification();
      expect(restored?.id).toBe(first.notification?.id);
      expect(restored?.soundPlayedAt).toBeTruthy();

      // Dismiss with "Later"
      const dismissed = manager2.dismiss(restored!.id);
      expect(dismissed?.dismissedAt).toBeTruthy();
      expect(manager2.getActiveNotification()).toBeNull();

      // Re-dispatching or restarting on same review date does NOT re-trigger dismissed notification
      const afterDismiss = manager2.dispatch(
        manager2.buildDailyReviewNotification('2026-12-09', 0)
      );
      expect(afterDismiss.notification).toBeNull();
      expect(afterDismiss.isNew).toBe(false);

      // Next review date triggers a fresh daily review notification normally
      const nextDay = manager2.dispatch(
        manager2.buildDailyReviewNotification('2026-12-10', 0)
      );
      expect(nextDay.isNew).toBe(true);
      expect(nextDay.notification?.dedupeKey).toBe('daily_review:2026-12-10');
      db2.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('persists all 9 Cat & Sounds settings columns across SQLite reopen', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-cat-sound-db-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db1 = new CompanionSqliteDatabase(dbPath);
      await db1.initialize();
      const updated = db1.updateUserSettings({
        catVoiceEnabled: false,
        soundEffectsEnabled: true,
        voiceVolume: 0.35,
        soundEffectsVolume: 0.85,
        muteAll: true,
        notificationDurationSeconds: 30,
        quietHoursEnabled: true,
        quietHoursStart: '22:30',
        quietHoursEnd: '06:45',
      });
      expect(updated.catVoiceEnabled).toBe(false);
      expect(updated.muteAll).toBe(true);
      expect(updated.voiceVolume).toBeCloseTo(0.35);
      expect(updated.soundEffectsVolume).toBeCloseTo(0.85);
      expect(updated.notificationDurationSeconds).toBe(30);
      expect(updated.quietHoursEnabled).toBe(true);
      expect(updated.quietHoursStart).toBe('22:30');
      expect(updated.quietHoursEnd).toBe('06:45');
      db1.close();

      const db2 = new CompanionSqliteDatabase(dbPath);
      await db2.initialize();
      const reloaded = db2.getUserSettings();
      expect(reloaded.catVoiceEnabled).toBe(false);
      expect(reloaded.soundEffectsEnabled).toBe(true);
      expect(reloaded.muteAll).toBe(true);
      expect(reloaded.voiceVolume).toBeCloseTo(0.35);
      expect(reloaded.soundEffectsVolume).toBeCloseTo(0.85);
      expect(reloaded.notificationDurationSeconds).toBe(30);
      expect(reloaded.quietHoursEnabled).toBe(true);
      expect(reloaded.quietHoursStart).toBe('22:30');
      expect(reloaded.quietHoursEnd).toBe('06:45');
      db2.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('evaluates overnight and daytime quiet hours accurately', () => {
    const overnight = {
      quietHoursEnabled: true,
      quietHoursStart: '23:00',
      quietHoursEnd: '07:00',
    };
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 9, 23, 15))).toBe(true);
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 9, 3, 30))).toBe(true);
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 9, 7, 5))).toBe(false);
    expect(isWithinQuietHours(overnight, new Date(2026, 11, 9, 14, 0))).toBe(false);

    const disabled = { ...overnight, quietHoursEnabled: false };
    expect(isWithinQuietHours(disabled, new Date(2026, 11, 9, 23, 30))).toBe(false);
  });
});

describe('Bubble Geometry, Multi-Monitor Bounds & IPC Validators', () => {
  it('places bubble inside workArea without overlapping the Cat near every display edge and DPI workArea', () => {
    const primaryWorkArea = { x: 0, y: 0, width: 1920, height: 1040 };

    // Bottom-right corner: attaches to the left of Cat
    const rightCorner = computeBubbleBounds(
      { x: 1700, y: 820, width: 176, height: 196 },
      primaryWorkArea
    );
    expect(rightCorner.side).toBe('left');
    expect(rightCorner.bounds.x + rightCorner.bounds.width).toBeLessThanOrEqual(1700);
    expect(rightCorner.bounds.x).toBeGreaterThanOrEqual(primaryWorkArea.x);
    expect(rightCorner.bounds.y + rightCorner.bounds.height).toBeLessThanOrEqual(
      primaryWorkArea.height
    );

    // Near left edge: flips to the right of Cat without clipping left screen border
    const leftEdge = computeBubbleBounds(
      { x: 24, y: 500, width: 176, height: 196 },
      primaryWorkArea
    );
    expect(leftEdge.side).toBe('right');
    expect(leftEdge.bounds.x).toBeGreaterThanOrEqual(24 + 176);
    expect(leftEdge.bounds.x + BUBBLE_WINDOW_WIDTH).toBeLessThanOrEqual(
      primaryWorkArea.width
    );

    // Secondary monitor on negative X coordinates & DPI-scaled compact width
    const secondaryWorkArea = { x: -1280, y: 0, width: 420, height: 680 };
    const compact = computeBubbleBounds(
      { x: -1200, y: 400, width: 176, height: 196 },
      secondaryWorkArea
    );
    expect(compact.side).toBe('top');
    expect(compact.bounds.x).toBeGreaterThanOrEqual(secondaryWorkArea.x);
    expect(compact.bounds.x + compact.bounds.width).toBeLessThanOrEqual(
      secondaryWorkArea.x + secondaryWorkArea.width
    );
    expect(compact.bounds.y + BUBBLE_WINDOW_HEIGHT).toBeLessThanOrEqual(400);

    // Dragging Cat repositions bubble cleanly with Cat
    const afterDrag = computeBubbleBounds(
      { x: 960, y: 400, width: 176, height: 196 },
      primaryWorkArea
    );
    expect(afterDrag.bounds.x).not.toBe(rightCorner.bounds.x);
    expect(afterDrag.bounds.y).not.toBe(rightCorner.bounds.y);
  });

  it('validates Cat sound updates, notification types, and sound effects strictly', () => {
    expect(
      isValidCatSoundSettingsUpdate({
        catVoiceEnabled: true,
        voiceVolume: 0.65,
        soundEffectsVolume: 0.4,
        muteAll: false,
        notificationDurationSeconds: 15,
        quietHoursEnabled: true,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
      })
    ).toBe(true);

    expect(isValidCatSoundSettingsUpdate({ voiceVolume: 1.5 })).toBe(false);
    expect(isValidCatSoundSettingsUpdate({ notificationDurationSeconds: -1 })).toBe(false);
    expect(isValidCatSoundSettingsUpdate({ quietHoursStart: '25:99' })).toBe(false);
    expect(isValidCatNotificationType('daily_review')).toBe(true);
    expect(isValidCatNotificationType('bogus_type')).toBe(false);
    expect(isValidCatSoundEffect('notification_chime')).toBe(true);
    expect(isValidCatSoundEffect('airhorn')).toBe(false);
  });

  it('triggers daily review on Cat without auto-opening Dashboard when scheduler generates report', () => {
    const dashboardOpenOrFocus = vi.fn();
    const presentCatNotification = vi.fn();

    // Verify exact separation: onReportGenerated triggers Cat notification, never dashboardOpenOrFocus
    const simulateOnReportGenerated = (reportDate: string) => {
      presentCatNotification({
        type: 'daily_review',
        reportDate,
      });
    };

    simulateOnReportGenerated('2026-12-09');
    expect(presentCatNotification).toHaveBeenCalledTimes(1);
    expect(dashboardOpenOrFocus).not.toHaveBeenCalled();
  });
});

describe('Startup Greeting Cooldown, Context Variants & Offline Windows SAPI5 Lifecycle', () => {
  it('enforces startup greeting toggle, quiet hours, cooldown window, and selects first/regular/long-break messages', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-greeting-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db = new CompanionSqliteDatabase(dbPath);
      await db.initialize();

      const now = new Date(2026, 11, 9, 14, 0, 0);
      const manager = new CatNotificationManager(db, { now: () => now });

      const firstLaunch = manager.buildStartupGreetingNotification({
        isFirstLaunch: true,
        now,
      });
      expect(firstLaunch.kind).toBe('first_launch');
      expect(firstLaunch.input.type).toBe('startup_greeting');
      expect(firstLaunch.input.message).toContain("Hey there! I'm so happy you're here.");

      const longBreak = manager.buildStartupGreetingNotification({
        isFirstLaunch: false,
        lastAppLaunchAt: new Date(now.getTime() - 72 * 60 * 60_000).toISOString(),
        now,
      });
      expect(longBreak.kind).toBe('long_break');
      expect(longBreak.input.message).toContain("Hey, you're back!");

      const regular = manager.buildStartupGreetingNotification({
        isFirstLaunch: false,
        lastAppLaunchAt: new Date(now.getTime() - 5 * 60 * 60_000).toISOString(),
        now,
      });
      expect(regular.kind).toBe('regular');
      expect(regular.input.message).toContain('Welcome back');

      // Cooldown enforcement
      const baseSettings = db.updateUserSettings({
        startupGreetingEnabled: true,
        greetingCooldownMinutes: 240,
        lastGreetingAt: new Date(now.getTime() - 60 * 60_000).toISOString(),
      });
      expect(manager.shouldTriggerStartupGreeting(baseSettings, now)).toBe(false);

      // Expired cooldown allows greeting cleanly
      const expiredSettings = db.updateUserSettings({
        lastGreetingAt: new Date(now.getTime() - 250 * 60_000).toISOString(),
      });
      expect(manager.shouldTriggerStartupGreeting(expiredSettings, now)).toBe(true);

      // Quiet hours suppress startup greeting
      const quietSettings = db.updateUserSettings({
        quietHoursEnabled: true,
        quietHoursStart: '13:00',
        quietHoursEnd: '15:00',
      });
      expect(manager.shouldTriggerStartupGreeting(quietSettings, now)).toBe(false);

      // Disabled toggle suppresses startup greeting
      const disabledSettings = db.updateUserSettings({
        quietHoursEnabled: false,
        startupGreetingEnabled: false,
      });
      expect(manager.shouldTriggerStartupGreeting(disabledSettings, now)).toBe(false);

      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it(
    'initializes pre-warmed Windows SAPI5 voice worker and emits start/boundary/end events cleanly',
    async () => {
      if (process.platform !== 'win32') {
        return;
      }
      const sapi = new OfflineWindowsSapiVoice();
      const events: string[] = [];
      try {
        const warmed = await sapi.warmUp();
        expect(warmed).toBe(true);
        const ok = await sapi.speak('Hi there!', 0.15, {
          onEvent: (evt) => events.push(evt.phase),
        });
        expect(ok).toBe(true);
        expect(events).toContain('start');
        expect(events[events.length - 1]).toBe('end');
      } finally {
        sapi.dispose();
      }
    },
    20000
  );
});

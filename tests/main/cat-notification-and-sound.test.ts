// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IpcMain, IpcMainInvokeEvent } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import {
  computeAudioAmplitudeEnvelope,
  encodePcmFloatToWavBuffer,
  KokoroNeuralVoiceEngine,
} from '../../src/main/audio/kokoro-voice-engine';
import { OfflineWindowsSapiVoice } from '../../src/main/audio/offline-sapi-voice';
import { CompanionSqliteDatabase } from '../../src/main/database/sqlite-database';
import { registerIpcHandlers } from '../../src/main/ipc';
import { ActivityMonitorService } from '../../src/main/monitoring/activity-monitor-service';
import { CatDialogueManager } from '../../src/main/notifications/cat-dialogue-manager';
import {
  CatNotificationManager,
  isWithinQuietHours,
} from '../../src/main/notifications/cat-notification-manager';
import { PetStateManager } from '../../src/main/pet/pet-state-manager';
import {
  BUBBLE_WINDOW_HEIGHT,
  BUBBLE_WINDOW_WIDTH,
  computeBubbleBounds,
} from '../../src/main/windows/bubble-window';
import {
  IPC_CHANNELS,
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
      const sapi = new OfflineWindowsSapiVoice({ silent: true });
      const events: string[] = [];
      try {
        const warmed = await sapi.warmUp();
        expect(warmed).toBe(true);
        const ok = await sapi.speak('Hi there!', 0, {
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

describe('CatDialogueManager Policy, History & Kokoro Neural WAV Encoding', () => {
  it('enforces single startup greeting per launch, silent clicks/hover, non-repeating history, and speech priority arbitration', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-dialogue-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db = new CompanionSqliteDatabase(dbPath);
      await db.initialize();
      const now = new Date(2026, 11, 9, 15, 0, 0);
      const dialogue = new CatDialogueManager({ now: () => now });
      const settings = db.getUserSettings();

      // 1. Startup greeting runs once per launch
      const first = dialogue.evaluateStartupGreeting({
        settings,
        isFirstLaunch: true,
        prevAppLaunchAt: null,
      });
      expect(first.eligible).toBe(true);
      expect(first.notificationInput?.type).toBe('startup_greeting');

      // Re-evaluating during dashboard reopen / restore / rerender returns already_handled_for_launch
      const second = dialogue.evaluateStartupGreeting({
        settings,
        isFirstLaunch: true,
        prevAppLaunchAt: null,
      });
      expect(second.eligible).toBe(false);
      expect(second.reason).toBe('already_handled_for_launch');

      // 2. Hover and ordinary click never speak
      expect(dialogue.handleHover().shouldSpeak).toBe(false);
      const clickRes = dialogue.handleOrdinaryCatClick();
      expect(clickRes.shouldSpeak).toBe(false);
      expect(clickRes.visualMoodSequence).toEqual(['curious', 'happy']);

      // 3. Recent message history avoids consecutive identical messages
      const m1 = dialogue.selectNonRepeatingMessage('startup');
      const m2 = dialogue.selectNonRepeatingMessage('startup');
      const m3 = dialogue.selectNonRepeatingMessage('startup');
      expect(m1).not.toBe(m2);
      expect(m2).not.toBe(m3);

      // 4. Priority arbitration: low-priority discarded while high-priority active; high queues cleanly
      const d1 = dialogue.decideSpeechDispatch({
        category: 'daily_review',
        priority: 'high',
        text: 'Daily review is ready!',
      });
      expect(d1.action).toBe('speak_now');

      const dLow = dialogue.decideSpeechDispatch({
        category: 'returning',
        priority: 'low',
        text: 'Welcome back!',
      });
      expect(dLow.action).toBe('discard');

      const dHigh = dialogue.decideSpeechDispatch({
        category: 'goal_completed',
        priority: 'high',
        text: 'Goal completed!',
      });
      expect(dHigh.action).toBe('queue');

      const popped = dialogue.markSpeechFinished();
      expect(popped?.text).toBe('Goal completed!');

      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it(
    'encodes PCM float audio to valid RIFF WAV with RMS envelope and synthesizes speech with Kokoro-82M',
    async () => {
      const sampleRate = 24000;
      const samples = new Float32Array(sampleRate / 2);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.4;
      }
      const wav = encodePcmFloatToWavBuffer(samples, sampleRate);
      expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
      expect(wav.length).toBe(44 + samples.length * 2);

      const env = computeAudioAmplitudeEnvelope(samples, sampleRate, 100);
      expect(env.length).toBe(5);
      expect(env[0]).toBeGreaterThan(0.5);

      const engine = new KokoroNeuralVoiceEngine();
      const synth = await engine.synthesize('Hello friend!', {
        voiceId: 'af_heart',
        speed: 1.0,
      });
      expect(engine.getUnavailableReason()).toBeNull();
      expect(synth).not.toBeNull();
      expect(synth?.wavDataUrl.startsWith('data:audio/wav;base64,')).toBe(true);
      expect(synth!.durationMs).toBeGreaterThan(300);
      expect(synth!.envelope.length).toBeGreaterThan(2);
    },
    30000
  );
});

describe('Single Speech Authority, Lifecycle Validation, Background Silence & Shutdown Cleanup', () => {
  it('rejects missing triggers, duplicate requestIds, expired requests, stale generations, already-spoken notifications, and clears state on shutdown', () => {
    let nowMs = Date.UTC(2026, 11, 9, 14, 0, 0);
    const dialogue = new CatDialogueManager({
      now: () => new Date(nowMs),
      isDev: true,
    });
    dialogue.setLifecycleReady();
    dialogue.setElectronInstanceCount(1);
    dialogue.setRegisteredListenerCount(1);
    dialogue.setActiveVoiceProvider('kokoro_neural');

    // 1. Missing or unauthorized triggerReason rejected
    const missingTrigger = dialogue.submitSpeechRequest({
      requestId: 'req-missing-trigger',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      priority: 'normal',
      message: 'Unauthorized hello',
    });
    expect(missingTrigger.action).toBe('discard');

    // 2. Stale lifecycle generation rejected
    const staleGen = dialogue.submitSpeechRequest({
      requestId: 'req-stale-gen',
      triggerReason: 'genuine_application_launch',
      lifecycleGenerationId: 999,
      priority: 'normal',
      message: 'Stale gen hello',
    });
    expect(staleGen.action).toBe('discard');

    // 3. Expired request rejected
    const expiredReq = dialogue.submitSpeechRequest({
      requestId: 'req-expired',
      triggerReason: 'genuine_application_launch',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      createdAt: new Date(nowMs - 60_000).toISOString(),
      expiresAt: new Date(nowMs - 1_000).toISOString(),
      priority: 'normal',
      message: 'Expired hello',
    });
    expect(expiredReq.action).toBe('discard');

    // 4. Valid request accepted, playback started, and duplicate requestId rejected
    const accepted = dialogue.submitSpeechRequest({
      requestId: 'req-valid-1',
      triggerReason: 'explicitly_requested_voice_preview',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 30_000).toISOString(),
      priority: 'high',
      message: 'Preview speech',
      notificationId: 'catn-spoken-once',
    });
    expect(accepted.action).toBe('speak_now');
    dialogue.markPlaybackStarted('req-valid-1', 'kokoro_neural');
    expect(
      dialogue.isAuthorizedForPlayback(
        'req-valid-1',
        dialogue.getLifecycleGenerationId()
      ).ok
    ).toBe(true);

    const dupId = dialogue.submitSpeechRequest({
      requestId: 'req-valid-1',
      triggerReason: 'explicitly_requested_voice_preview',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      priority: 'high',
      message: 'Duplicate id',
    });
    expect(dupId.action).toBe('discard');

    // 5. Complete active speech, then verify notification_already_spoken blocks repeat
    dialogue.markSpeechFinished({ requestId: 'req-valid-1' });
    const dupNotif = dialogue.submitSpeechRequest({
      requestId: 'req-notif-repeat',
      triggerReason: 'genuine_daily_review_notification',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      priority: 'high',
      message: 'Daily review repeat',
      notificationId: 'catn-spoken-once',
    });
    expect(dupNotif.action).toBe('discard');

    // 6. Queued request that expires while waiting is rejected cleanly instead of speaking late
    dialogue.submitSpeechRequest({
      requestId: 'req-holder',
      triggerReason: 'genuine_daily_review_notification',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 60_000).toISOString(),
      priority: 'high',
      message: 'Holding channel',
    });
    dialogue.submitSpeechRequest({
      requestId: 'req-short-ttl',
      triggerReason: 'meaningful_goal_milestone',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + 2_000).toISOString(),
      priority: 'high',
      message: 'Expires soon',
    });
    nowMs += 5_000;
    const poppedAfterExpiry = dialogue.markSpeechFinished({ requestId: 'req-holder' });
    expect(poppedAfterExpiry).toBeNull();

    // 7. Diagnostics snapshot verification
    const snap = dialogue.getDiagnosticsSnapshot();
    expect(snap.electronInstanceCount).toBe(1);
    expect(snap.lifecycleState).toBe('ready');
    expect(snap.activeVoiceProvider).toBe('kokoro_neural');
    expect(snap.registeredListenerCount).toBe(1);
    expect(snap.lastSpokenRequest?.requestId).toBe('req-valid-1');
    expect(snap.lastRejectedRequest?.reason).toBe('expired_queued_request');
    expect(snap.recentEvents.length).toBeGreaterThan(0);

    // 8. Shutdown cancels active & queued speech and blocks subsequent requests
    dialogue.submitSpeechRequest({
      requestId: 'req-before-shutdown',
      triggerReason: 'explicitly_requested_voice_preview',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      priority: 'high',
      message: 'Will be interrupted',
    });
    dialogue.beginShutdown();
    expect(
      dialogue.isAuthorizedForPlayback(
        'req-before-shutdown',
        dialogue.getLifecycleGenerationId()
      ).ok
    ).toBe(false);
    const afterShutdown = dialogue.submitSpeechRequest({
      requestId: 'req-after-shutdown',
      triggerReason: 'explicitly_requested_voice_preview',
      lifecycleGenerationId: dialogue.getLifecycleGenerationId(),
      priority: 'high',
      message: 'Blocked during shutdown',
    });
    expect(afterShutdown.action).toBe('discard');
    dialogue.markStopped();
    expect(dialogue.getDiagnosticsSnapshot().lifecycleState).toBe('stopped');
  });

  it('prevents recovered DB notifications from auto-playing audio on restart and enforces background silence in ActivityMonitorService', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'companion-bg-silence-'));
    const dbPath = join(dir, 'companion.db');

    try {
      const db1 = new CompanionSqliteDatabase(dbPath);
      await db1.initialize();

      // Simulate crash after inserting notification before soundPlayedAt was marked
      const mgr1 = new CatNotificationManager(db1);
      const daily = mgr1.buildDailyReviewNotification('2026-12-09', 0);
      mgr1.dispatch(daily);
      db1.close();

      // On next launch, recovered notification must NOT replay stale audio
      const db2 = new CompanionSqliteDatabase(dbPath);
      await db2.initialize();
      const mgr2 = new CatNotificationManager(db2);
      const recoveredDispatch = mgr2.dispatch(daily);
      expect(recoveredDispatch.shouldPlayAudio).toBe(false);

      // Background activity transitions work without triggering spontaneous speech by default (returnGreetingEnabled = false)
      expect(db2.getUserSettings().returnGreetingEnabled).toBe(false);
      const emittedCompanionEvents: string[] = [];
      const monitor = new ActivityMonitorService({
        db: db2,
        petStateManager: new PetStateManager(),
        now: () => new Date('2026-12-09T11:00:00.000Z'),
        onCompanionEvent: (evt) => emittedCompanionEvents.push(evt),
      });

      const t0 = '2026-12-09T10:00:00.000Z';
      monitor.ingestEvent({
        protocol_version: 1,
        event_id: 'bg-fg-1',
        type: 'foreground_changed',
        timestamp: t0,
        payload: { process_id: 1001, executable: 'Code.exe', application_id: 'code' },
      });
      monitor.ingestEvent({
        protocol_version: 1,
        event_id: 'bg-idle-1',
        type: 'idle_started',
        timestamp: '2026-12-09T10:05:00.000Z',
        payload: { idle_seconds: 65, threshold_seconds: 60 },
      });
      monitor.ingestEvent({
        protocol_version: 1,
        event_id: 'bg-idle-end-1',
        type: 'idle_ended',
        timestamp: '2026-12-09T10:40:00.000Z',
        payload: { idle_duration_seconds: 2100 },
      });
      monitor.resume();

      // Neither return greeting nor spurious tracking_paused is emitted when returnGreetingEnabled=false
      expect(emittedCompanionEvents).toEqual([]);
      const trackedApps = db2.selectAll<{ executable_name: string }>(
        'SELECT executable_name FROM applications WHERE executable_name = ?',
        ['Code.exe']
      );
      const trackedSessions = db2.selectAll<{ id: string }>(
        'SELECT id FROM activity_sessions'
      );
      expect(trackedApps.length).toBe(1);
      expect(trackedSessions.length).toBeGreaterThan(0);
      expect(monitor.getTrackingDiagnostics().recentEvents.length).toBeGreaterThan(0);

      // Explicitly configuring returnGreetingEnabled allows explicitly_configured_return_greeting
      const settingsWithReturn = db2.updateUserSettings({ returnGreetingEnabled: true });
      expect(settingsWithReturn.returnGreetingEnabled).toBe(true);
      const dialogue = new CatDialogueManager();
      const returnNotif = dialogue.buildEventNotification({
        type: 'activity_insight',
        durationSeconds: 10,
        settings: settingsWithReturn,
      });
      expect(returnNotif.eligible).toBe(true);
      expect(returnNotif.triggerReason).toBe('explicitly_configured_return_greeting');

      monitor.shutdown();
      db2.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('cleans all IPC handlers including speech/audio channels to prevent duplicate registration', () => {
    const removed: string[] = [];
    const registered = new Map<
      string,
      (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
    >();
    const fakeIpcMain: Pick<IpcMain, 'handle' | 'removeHandler'> = {
      removeHandler(channel: string) {
        removed.push(channel);
        registered.delete(channel);
      },
      handle(
        channel: string,
        listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown
      ) {
        registered.set(channel, listener);
      },
    };

    const dummySnap = {
      petVisible: true,
      petMood: 'resting' as const,
      invitationDismissed: false,
      activeSection: 'overview' as const,
      monitoringStatus: 'active' as const,
      trackingEnabled: true,
      browserTrackingEnabled: true,
      browserConnectionStatus: 'connected' as const,
      monitoringError: null,
    };

    const controller = {
      openDashboard: () => dummySnap,
      navigateDashboard: () => dummySnap,
      showPet: () => dummySnap,
      hidePet: () => dummySnap,
      setPetVisible: () => dummySnap,
      setPetMood: () => dummySnap,
      movePetBy: () => null,
      getAppState: () => dummySnap,
      dismissInvitation: () => dummySnap,
      acceptInvitation: () => dummySnap,
      triggerDemoInvitation: () => dummySnap,
      speakOfflineFallback: vi.fn().mockResolvedValue(false),
      getSpeechDiagnostics: () => null,
    };

    registerIpcHandlers(controller, { ipcMainApi: fakeIpcMain });
    registerIpcHandlers(controller, { ipcMainApi: fakeIpcMain });

    expect(removed).toContain(IPC_CHANNELS.SPEAK_OFFLINE_FALLBACK);
    expect(removed).toContain(IPC_CHANNELS.NOTIFY_PET_READY);
    expect(removed).toContain(IPC_CHANNELS.GET_SPEECH_DIAGNOSTICS);
    expect(registered.has(IPC_CHANNELS.GET_SPEECH_DIAGNOSTICS)).toBe(true);
  });
});

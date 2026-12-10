import type {
  CatNotificationAction,
  CatNotificationType,
  CatSoundEffect,
  PersistedUserSettings,
  SpeechDiagnosticLogEntry,
  SpeechDiagnosticsSnapshot,
  SpeechPriority,
  SpeechRejectedRecord,
  SpeechRequest,
  SpeechSpokenRecord,
  SpeechTriggerReason,
} from '@shared/types';
import {
  DEFAULT_CAT_SOUND_SETTINGS,
  VOICE_AUDITION_SENTENCE,
} from '@shared/types';
import {
  isWithinQuietHours,
  normalizeCatSoundSettings,
  type CreateCatNotificationInput,
} from './cat-notification-manager';

export type DialogueCategory =
  | 'first_launch'
  | 'long_break'
  | 'startup'
  | 'returning'
  | 'daily_review'
  | 'goal_completed'
  | 'tracking_paused'
  | 'explicit_test'
  | 'audition';

export type DialoguePriorityLevel = SpeechPriority;

export type ManagedVoiceProvider =
  | 'kokoro_neural'
  | 'sapi_fallback'
  | 'browser_fallback'
  | 'warming';

export const ALLOWED_SPEECH_TRIGGER_REASONS: readonly SpeechTriggerReason[] = [
  'genuine_application_launch',
  'explicitly_requested_voice_preview',
  'user_initiated_interaction',
  'genuine_daily_review_notification',
  'meaningful_goal_milestone',
  'explicitly_configured_return_greeting',
] as const;

const PRIORITY_RANK: Record<SpeechPriority, number> = {
  low: 1,
  normal: 2,
  high: 3,
  critical: 4,
};

const DIALOGUE_POOLS: Record<
  Exclude<DialogueCategory, 'explicit_test' | 'audition'>,
  readonly string[]
> = {
  first_launch: [
    "Hey there! I'm so happy you're here. Let's make today a great one.",
    "Welcome! I'm Milo, your desktop companion. Wishing you calm focus on your goals.",
  ],
  long_break: [
    "Hey, you're back! It's good to see you again. One steady step at a time.",
    'Welcome back! Missed having you around. Ready when you are.',
  ],
  startup: [
    'Hey! Good to see you. Hope today brings you closer to your goals.',
    "Good to have you here. Let's have a calm, focused day.",
    'Welcome back! Wishing you steady progress on what matters today.',
  ],
  returning: [
    'Welcome back! Ready to continue?',
    'Good to see you again. Take your time settling back in.',
  ],
  daily_review: [
    "Your daily review is ready. Let's take a look!",
    'Your activity summary for today is ready whenever you want to review it.',
  ],
  goal_completed: [
    'Yay! You did it! Another goal completed!',
    'Nice work! You reached your goal target today.',
  ],
  tracking_paused: ['Just a heads-up, tracking is currently paused.'],
};

export interface QueuedSpeechRequest extends SpeechRequest {
  id: string;
  category: DialogueCategory;
  text: string;
  soundEffect: CatSoundEffect;
}

export type SpeechDispatchDecision =
  | { action: 'speak_now'; request: QueuedSpeechRequest }
  | { action: 'queue'; request: QueuedSpeechRequest }
  | { action: 'discard'; reason: string };

const MAX_RECENT_HISTORY = 10;
const MAX_DIAGNOSTIC_EVENTS = 60;
const MAX_TRACKED_IDS = 500;
const DEFAULT_SPEECH_TTL_MS = 30_000;

function rememberBoundedId(set: Set<string>, id: string): void {
  if (!id) return;
  if (set.has(id)) {
    set.delete(id);
  }
  set.add(id);
  if (set.size > MAX_TRACKED_IDS) {
    const oldest = set.values().next().value;
    if (typeof oldest === 'string') {
      set.delete(oldest);
    }
  }
}

export function mapCategoryToTriggerReason(
  category: DialogueCategory,
  explicitUserAction?: boolean
): SpeechTriggerReason {
  if (explicitUserAction && (category === 'explicit_test' || category === 'audition')) {
    return 'explicitly_requested_voice_preview';
  }
  switch (category) {
    case 'first_launch':
    case 'long_break':
    case 'startup':
      return explicitUserAction
        ? 'explicitly_requested_voice_preview'
        : 'genuine_application_launch';
    case 'daily_review':
      return explicitUserAction
        ? 'explicitly_requested_voice_preview'
        : 'genuine_daily_review_notification';
    case 'goal_completed':
      return explicitUserAction
        ? 'explicitly_requested_voice_preview'
        : 'meaningful_goal_milestone';
    case 'returning':
      return 'explicitly_configured_return_greeting';
    case 'explicit_test':
    case 'audition':
      return 'explicitly_requested_voice_preview';
    case 'tracking_paused':
      return 'user_initiated_interaction';
  }
}

/**
 * Single authoritative dialogue, speech-request validation, and lifecycle controller.
 * All Cat speech requests must pass through this manager before any provider executes playback.
 */
export class CatDialogueManager {
  private readonly now: () => Date;
  private readonly isDev: boolean;
  private readonly recentMessages: string[] = [];
  private readonly seenRequestIds = new Set<string>();
  private readonly spokenNotificationIds = new Set<string>();
  private readonly recentEvents: SpeechDiagnosticLogEntry[] = [];

  private startupHandled = false;
  private lastReturnSpokenAtMs = 0;
  private lifecycleState: SpeechDiagnosticsSnapshot['lifecycleState'] = 'initializing';
  private lifecycleGenerationId = 1;
  private electronInstanceCount = 1;
  private activeVoiceProvider: ManagedVoiceProvider = 'warming';
  private registeredListenerCount = 0;

  private activeRequest: QueuedSpeechRequest | null = null;
  private queuedHighPriority: QueuedSpeechRequest | null = null;
  private lastSpokenRequest: SpeechSpokenRecord | null = null;
  private lastRejectedRequest: SpeechRejectedRecord | null = null;
  private seq = 1;
  private logSeq = 1;

  constructor(options: { now?: () => Date; isDev?: boolean } = {}) {
    this.now = options.now ?? (() => new Date());
    this.isDev = options.isDev ?? process.env.NODE_ENV !== 'production';
  }

  public getLifecycleGenerationId(): number {
    return this.lifecycleGenerationId;
  }

  public getLifecycleState(): SpeechDiagnosticsSnapshot['lifecycleState'] {
    return this.lifecycleState;
  }

  public setLifecycleReady(): void {
    if (this.lifecycleState === 'shutting_down' || this.lifecycleState === 'stopped') {
      return;
    }
    this.lifecycleState = 'ready';
  }

  public beginNewLaunchGeneration(): number {
    this.lifecycleGenerationId += 1;
    this.lifecycleState = 'ready';
    this.startupHandled = false;
    this.activeRequest = null;
    this.queuedHighPriority = null;
    return this.lifecycleGenerationId;
  }

  public setElectronInstanceCount(count: number): void {
    this.electronInstanceCount = Math.max(1, Math.round(count));
  }

  public setActiveVoiceProvider(provider: ManagedVoiceProvider): void {
    this.activeVoiceProvider = provider;
  }

  public setRegisteredListenerCount(count: number): void {
    const clamped = Math.max(0, Math.round(count));
    if (clamped !== this.registeredListenerCount) {
      this.registeredListenerCount = clamped;
      this.recordEvent({
        event: 'listener_changed',
        reason: `registered_listeners=${clamped}`,
      });
    }
  }

  public markNotificationSpoken(notificationId: string): void {
    if (notificationId.trim()) {
      rememberBoundedId(this.spokenNotificationIds, notificationId.trim());
    }
  }

  public isNotificationSpoken(notificationId: string): boolean {
    return this.spokenNotificationIds.has(notificationId);
  }

  public getRecentMessages(): readonly string[] {
    return [...this.recentMessages];
  }

  public hasHandledStartup(): boolean {
    return this.startupHandled;
  }

  public isAuthorizedForPlayback(
    requestId: string,
    lifecycleGenerationId?: number
  ): { ok: boolean; reason?: string } {
    if (this.lifecycleState === 'shutting_down' || this.lifecycleState === 'stopped') {
      return { ok: false, reason: 'app_shutting_down' };
    }
    if (
      typeof lifecycleGenerationId === 'number' &&
      lifecycleGenerationId !== this.lifecycleGenerationId
    ) {
      return { ok: false, reason: 'stale_lifecycle_generation' };
    }
    if (!this.activeRequest || this.activeRequest.requestId !== requestId) {
      return { ok: false, reason: 'not_active_speech_request' };
    }
    const expMs = Date.parse(this.activeRequest.expiresAt);
    if (!Number.isFinite(expMs) || this.now().getTime() >= expMs) {
      return { ok: false, reason: 'expired_request' };
    }
    return { ok: true };
  }

  public markSpeechStarted(priority: SpeechPriority): void {
    if (this.activeRequest) {
      this.activeRequest.priority = priority;
      this.recordEvent({
        event: 'playback_started',
        requestId: this.activeRequest.requestId,
        triggerReason: this.activeRequest.triggerReason,
        provider: this.activeVoiceProvider,
      });
      this.lastSpokenRequest = {
        requestId: this.activeRequest.requestId,
        triggerReason: this.activeRequest.triggerReason,
        messagePreview: this.activeRequest.message.slice(0, 72),
        provider:
          this.activeVoiceProvider === 'warming' ? 'none' : this.activeVoiceProvider,
        lifecycleGenerationId: this.activeRequest.lifecycleGenerationId,
        startedAt: this.now().toISOString(),
        completedAt: null,
      };
    }
  }

  public markPlaybackStarted(
    requestId: string,
    provider: 'kokoro_neural' | 'sapi_fallback' | 'browser_fallback'
  ): void {
    this.activeVoiceProvider = provider;
    if (this.activeRequest && this.activeRequest.requestId === requestId) {
      this.recordEvent({
        event: 'playback_started',
        requestId,
        triggerReason: this.activeRequest.triggerReason,
        provider,
      });
      this.lastSpokenRequest = {
        requestId,
        triggerReason: this.activeRequest.triggerReason,
        messagePreview: this.activeRequest.message.slice(0, 72),
        provider,
        lifecycleGenerationId: this.activeRequest.lifecycleGenerationId,
        startedAt: this.now().toISOString(),
        completedAt: null,
      };
    }
  }

  public markSpeechFinished(options: {
    cancelled?: boolean;
    failed?: boolean;
    reason?: string;
    requestId?: string;
  } = {}): QueuedSpeechRequest | null {
    const active = this.activeRequest;
    if (options.requestId && active && active.requestId !== options.requestId) {
      return null;
    }

    if (active) {
      if (options.cancelled) {
        this.recordEvent({
          event: 'playback_cancelled',
          requestId: active.requestId,
          triggerReason: active.triggerReason,
          reason: options.reason ?? 'cancelled',
        });
      } else if (options.failed) {
        this.recordEvent({
          event: 'playback_failed',
          requestId: active.requestId,
          triggerReason: active.triggerReason,
          reason: options.reason ?? 'provider_failed',
        });
      } else {
        this.recordEvent({
          event: 'playback_completed',
          requestId: active.requestId,
          triggerReason: active.triggerReason,
          provider: this.activeVoiceProvider,
        });
        if (this.lastSpokenRequest?.requestId === active.requestId) {
          this.lastSpokenRequest = {
            ...this.lastSpokenRequest,
            completedAt: this.now().toISOString(),
          };
        }
      }
    }

    this.activeRequest = null;

    if (this.lifecycleState === 'shutting_down' || this.lifecycleState === 'stopped') {
      this.queuedHighPriority = null;
      return null;
    }

    const next = this.queuedHighPriority;
    this.queuedHighPriority = null;
    if (!next) {
      return null;
    }

    const nowMs = this.now().getTime();
    const expMs = Date.parse(next.expiresAt);
    if (
      next.lifecycleGenerationId !== this.lifecycleGenerationId ||
      !Number.isFinite(expMs) ||
      nowMs >= expMs
    ) {
      this.rejectRequest(
        next,
        next.lifecycleGenerationId !== this.lifecycleGenerationId
          ? 'stale_lifecycle_generation'
          : 'expired_queued_request'
      );
      return null;
    }

    this.activeRequest = next;
    return next;
  }

  public clearSpeechQueue(reason = 'queue_cleared'): void {
    if (this.activeRequest) {
      this.recordEvent({
        event: 'playback_cancelled',
        requestId: this.activeRequest.requestId,
        triggerReason: this.activeRequest.triggerReason,
        reason,
      });
    }
    this.activeRequest = null;
    this.queuedHighPriority = null;
  }

  public beginShutdown(): void {
    this.lifecycleState = 'shutting_down';
    this.clearSpeechQueue('application_shutdown');
    this.recordEvent({
      event: 'shutdown_cleanup',
      reason: 'cleared_active_and_pending_speech_on_shutdown',
    });
  }

  public markStopped(): void {
    this.lifecycleState = 'stopped';
    this.activeRequest = null;
    this.queuedHighPriority = null;
  }

  public createSpeechRequest(params: {
    triggerReason: SpeechTriggerReason;
    priority: SpeechPriority;
    message: string;
    category?: DialogueCategory;
    soundEffect?: CatSoundEffect;
    notificationId?: string;
    ttlMs?: number;
    requestId?: string;
    lifecycleGenerationId?: number;
  }): QueuedSpeechRequest {
    this.seq += 1;
    const nowDate = this.now();
    const ttlMs = Math.max(1000, params.ttlMs ?? DEFAULT_SPEECH_TTL_MS);
    const id = params.requestId ?? `dlg-${nowDate.getTime()}-${this.seq}`;
    return {
      id,
      requestId: id,
      triggerReason: params.triggerReason,
      createdAt: nowDate.toISOString(),
      expiresAt: new Date(nowDate.getTime() + ttlMs).toISOString(),
      priority: params.priority,
      lifecycleGenerationId:
        params.lifecycleGenerationId ?? this.lifecycleGenerationId,
      message: params.message,
      text: params.message,
      category: params.category ?? 'explicit_test',
      soundEffect: params.soundEffect ?? 'none',
      notificationId: params.notificationId,
    };
  }

  public selectNonRepeatingMessage(
    category: Exclude<DialogueCategory, 'explicit_test' | 'audition'>,
    customOverride?: string
  ): string {
    if (customOverride?.trim()) {
      this.pushHistory(customOverride.trim());
      return customOverride.trim();
    }

    const pool = DIALOGUE_POOLS[category];
    const lastMessage = this.recentMessages[0];
    const fresh = pool.filter((msg) => !this.recentMessages.includes(msg));
    const candidates =
      fresh.length > 0 ? fresh : pool.filter((msg) => msg !== lastMessage);
    const chosen = candidates[0] ?? pool[0]!;
    this.pushHistory(chosen);
    return chosen;
  }

  private pushHistory(message: string): void {
    this.recentMessages.unshift(message);
    if (this.recentMessages.length > MAX_RECENT_HISTORY) {
      this.recentMessages.length = MAX_RECENT_HISTORY;
    }
  }

  /**
   * Ordinary Cat click: visual-only reaction by design (never repeats "Need something?").
   */
  public handleOrdinaryCatClick(): {
    shouldSpeak: false;
    visualMoodSequence: ['curious', 'happy'];
    playSubtleChime: boolean;
  } {
    return {
      shouldSpeak: false,
      visualMoodSequence: ['curious', 'happy'],
      playSubtleChime: true,
    };
  }

  /**
   * Hover interaction: subtle visual reaction only; never triggers spoken voice.
   */
  public handleHover(): { shouldSpeak: false } {
    return { shouldSpeak: false };
  }

  /**
   * Evaluates whether a startup greeting is eligible for this app launch (idempotent per launch).
   */
  public evaluateStartupGreeting(params: {
    settings: PersistedUserSettings;
    isFirstLaunch: boolean;
    prevAppLaunchAt: string | null;
    isPreview?: boolean;
  }): {
    eligible: boolean;
    reason:
      | 'eligible'
      | 'already_handled_for_launch'
      | 'disabled'
      | 'quiet_hours'
      | 'cooldown';
    notificationInput?: CreateCatNotificationInput;
    category?: 'first_launch' | 'long_break' | 'startup';
  } {
    const nowDate = this.now();

    if (!params.isPreview && this.startupHandled) {
      return { eligible: false, reason: 'already_handled_for_launch' };
    }

    if (!params.isPreview && params.settings.startupGreetingEnabled === false) {
      this.startupHandled = true;
      return { eligible: false, reason: 'disabled' };
    }

    const soundSettings = normalizeCatSoundSettings(params.settings);
    if (!params.isPreview && isWithinQuietHours(soundSettings, nowDate)) {
      this.startupHandled = true;
      return { eligible: false, reason: 'quiet_hours' };
    }

    const cooldownMin =
      params.settings.greetingCooldownMinutes ??
      DEFAULT_CAT_SOUND_SETTINGS.greetingCooldownMinutes;
    if (!params.isPreview && cooldownMin > 0 && params.settings.lastGreetingAt) {
      const lastMs = Date.parse(params.settings.lastGreetingAt);
      if (Number.isFinite(lastMs) && nowDate.getTime() - lastMs < cooldownMin * 60_000) {
        this.startupHandled = true;
        return { eligible: false, reason: 'cooldown' };
      }
    }

    if (!params.isPreview) {
      this.startupHandled = true;
    }

    let category: 'first_launch' | 'long_break' | 'startup' = 'startup';
    if (params.isFirstLaunch) {
      category = 'first_launch';
    } else if (params.prevAppLaunchAt) {
      const prevMs = Date.parse(params.prevAppLaunchAt);
      if (Number.isFinite(prevMs) && nowDate.getTime() - prevMs >= 48 * 60 * 60_000) {
        category = 'long_break';
      }
    }

    const message = this.selectNonRepeatingMessage(category);
    const title =
      category === 'first_launch'
        ? 'Nice to Meet You!'
        : category === 'long_break'
          ? 'Welcome Back!'
          : 'Good to See You!';

    const notificationInput: CreateCatNotificationInput = {
      dedupeKey: params.isPreview
        ? `startup_greeting_preview:${nowDate.getTime()}`
        : `startup_greeting:${nowDate.toISOString()}`,
      type: 'startup_greeting',
      title,
      message,
      priority: 'normal',
      durationSeconds: soundSettings.notificationDurationSeconds,
      soundEffect: 'soft_idle',
      voiceText: message,
      actions: [{ id: 'later', label: 'Thanks!', kind: 'dismiss' }],
    };

    return {
      eligible: true,
      reason: 'eligible',
      notificationInput,
      category,
    };
  }

  /**
   * Builds controlled notification inputs for all non-startup events.
   */
  public buildEventNotification(params: {
    type: Exclude<CatNotificationType, 'startup_greeting'>;
    reportDate?: string;
    goalTitle?: string;
    durationSeconds: number;
    settings?: PersistedUserSettings;
  }): {
    eligible: boolean;
    notificationInput: CreateCatNotificationInput;
    speakAllowed: boolean;
    triggerReason?: SpeechTriggerReason;
  } {
    const nowDate = this.now();
    const soundSettings = normalizeCatSoundSettings(params.settings);

    if (params.type === 'daily_review') {
      const dateKey = params.reportDate ?? nowDate.toISOString().slice(0, 10);
      const message = this.selectNonRepeatingMessage('daily_review');
      return {
        eligible: true,
        speakAllowed: true,
        triggerReason: 'genuine_daily_review_notification',
        notificationInput: {
          dedupeKey: `daily_review:${dateKey}`,
          type: 'daily_review',
          title: 'Daily Review Ready',
          message,
          priority: 'high',
          durationSeconds: 0,
          soundEffect: 'notification_chime',
          voiceText: message,
          actions: [
            {
              id: 'show_my_activity',
              label: 'Show my activity',
              kind: 'primary',
              targetSection: 'review',
            },
            { id: 'later', label: 'Later', kind: 'dismiss' },
          ],
        },
      };
    }

    if (params.type === 'goal_completed') {
      const base = this.selectNonRepeatingMessage('goal_completed');
      const message = params.goalTitle ? `${base} ("${params.goalTitle}")` : base;
      const cooldownSec = soundSettings.responseCooldownSeconds ?? 45;
      const canSpeak = this.canSpeakWithCooldown(params.settings, cooldownSec, nowDate);
      return {
        eligible: true,
        speakAllowed: canSpeak,
        triggerReason: 'meaningful_goal_milestone',
        notificationInput: {
          dedupeKey: params.reportDate
            ? `goal_completed:${params.reportDate}`
            : `goal_completed:${nowDate.getTime()}`,
          type: 'goal_completed',
          title: 'Goal Completed!',
          message,
          priority: 'normal',
          durationSeconds: params.durationSeconds,
          soundEffect: 'celebration',
          voiceText: canSpeak ? base : null,
          actions: [
            {
              id: 'view_goals',
              label: 'View Goals',
              kind: 'primary',
              targetSection: 'goals',
            },
            { id: 'later', label: 'Dismiss', kind: 'dismiss' },
          ] as CatNotificationAction[],
        },
      };
    }

    if (params.type === 'tracking_paused') {
      const message = this.selectNonRepeatingMessage('tracking_paused');
      return {
        eligible: true,
        speakAllowed: false,
        notificationInput: {
          dedupeKey: `tracking_paused:${nowDate.getTime()}`,
          type: 'tracking_paused',
          title: 'Tracking Paused',
          message,
          priority: 'low',
          durationSeconds: Math.min(8, params.durationSeconds || 8),
          soundEffect: 'none',
          voiceText: null,
          actions: [{ id: 'later', label: 'Okay', kind: 'dismiss' }],
        },
      };
    }

    if (params.type === 'activity_insight') {
      const nowMs = nowDate.getTime();
      // Background Silence Policy: return greetings ONLY fire when explicitly configured.
      if (!soundSettings.returnGreetingEnabled) {
        return {
          eligible: false,
          speakAllowed: false,
          notificationInput: {
            dedupeKey: `user_returned_disabled:${nowMs}`,
            type: 'activity_insight',
            title: 'Welcome Back',
            message: '',
            priority: 'low',
            durationSeconds: 0,
            soundEffect: 'none',
            voiceText: null,
            actions: [],
          },
        };
      }
      const cooldownSec = Math.max(soundSettings.responseCooldownSeconds ?? 45, 120);
      if (nowMs - this.lastReturnSpokenAtMs < cooldownSec * 1000) {
        return {
          eligible: false,
          speakAllowed: false,
          notificationInput: {
            dedupeKey: `user_returned_suppressed:${nowMs}`,
            type: 'activity_insight',
            title: 'Welcome Back',
            message: '',
            priority: 'low',
            durationSeconds: 0,
            soundEffect: 'none',
            voiceText: null,
            actions: [],
          },
        };
      }
      this.lastReturnSpokenAtMs = nowMs;
      const message = this.selectNonRepeatingMessage('returning');
      return {
        eligible: true,
        speakAllowed: true,
        triggerReason: 'explicitly_configured_return_greeting',
        notificationInput: {
          dedupeKey: `user_returned:${nowMs}`,
          type: 'activity_insight',
          title: 'Welcome Back',
          message,
          priority: 'low',
          durationSeconds: Math.min(10, params.durationSeconds || 10),
          soundEffect: 'soft_idle',
          voiceText: message,
          actions: [{ id: 'later', label: 'Thanks!', kind: 'dismiss' }],
        },
      };
    }

    const fallbackMsg =
      params.type === 'weekly_review'
        ? 'Your weekly activity trends are ready to explore.'
        : 'You reached a new daily focus milestone!';
    return {
      eligible: true,
      speakAllowed: false,
      notificationInput: {
        dedupeKey: `cat_${params.type}:${nowDate.getTime()}`,
        type: params.type,
        title:
          params.type === 'weekly_review'
            ? 'Weekly Summary Ready'
            : 'Milestone Reached',
        message: fallbackMsg,
        priority: 'normal',
        durationSeconds: params.durationSeconds,
        soundEffect: params.type === 'milestone' ? 'celebration' : 'soft_idle',
        voiceText: null,
        actions:
          params.type === 'weekly_review'
            ? [
                {
                  id: 'view_insights',
                  label: 'Open Insights',
                  kind: 'primary',
                  targetSection: 'insights',
                },
                { id: 'later', label: 'Later', kind: 'dismiss' },
              ]
            : [{ id: 'later', label: 'Okay', kind: 'dismiss' }],
      },
    };
  }

  public canSpeakWithCooldown(
    settings: PersistedUserSettings | undefined,
    cooldownSeconds: number,
    now: Date = this.now()
  ): boolean {
    if (!settings?.lastSpokenResponseAt || cooldownSeconds <= 0) {
      return true;
    }
    const prevMs = Date.parse(settings.lastSpokenResponseAt);
    if (!Number.isFinite(prevMs)) {
      return true;
    }
    return now.getTime() - prevMs >= cooldownSeconds * 1000;
  }

  /**
   * Validates and arbitrates a structured SpeechRequest.
   * Rejects missing/unauthorized triggerReason, duplicate requestIds, expired TTLs,
   * stale lifecycle generations, and notifications already spoken.
   */
  public submitSpeechRequest(
    candidate: Partial<SpeechRequest> & {
      category?: DialogueCategory;
      soundEffect?: CatSoundEffect;
      settings?: PersistedUserSettings;
      explicitUserAction?: boolean;
    }
  ): SpeechDispatchDecision {
    const nowDate = this.now();
    const nowMs = nowDate.getTime();
    const requestId =
      typeof candidate.requestId === 'string' ? candidate.requestId.trim() : '';
    const rawTrigger = candidate.triggerReason;
    const rawGeneration =
      typeof candidate.lifecycleGenerationId === 'number'
        ? candidate.lifecycleGenerationId
        : -1;
    const message =
      typeof candidate.message === 'string' ? candidate.message.trim() : '';
    const priority: SpeechPriority = candidate.priority ?? 'normal';
    const createdAt = candidate.createdAt ?? nowDate.toISOString();
    const expiresAt =
      candidate.expiresAt ??
      new Date(nowMs + DEFAULT_SPEECH_TTL_MS).toISOString();

    this.recordEvent({
      event: 'request_created',
      requestId: requestId || 'missing',
      triggerReason: String(rawTrigger ?? 'missing'),
    });

    const rejectWith = (reason: string, isDuplicate = false): SpeechDispatchDecision => {
      this.lastRejectedRequest = {
        requestId: requestId || 'missing',
        triggerReason: String(rawTrigger ?? 'missing'),
        reason,
        lifecycleGenerationId: rawGeneration,
        timestamp: nowDate.toISOString(),
      };
      this.recordEvent({
        event: isDuplicate ? 'duplicate_detected' : 'request_rejected',
        requestId: requestId || 'missing',
        triggerReason: String(rawTrigger ?? 'missing'),
        reason,
      });
      return { action: 'discard', reason };
    };

    if (this.lifecycleState === 'shutting_down' || this.lifecycleState === 'stopped') {
      return rejectWith('app_shutting_down');
    }

    if (!requestId) {
      return rejectWith('missing_request_id');
    }

    if (
      typeof rawTrigger !== 'string' ||
      !ALLOWED_SPEECH_TRIGGER_REASONS.includes(rawTrigger as SpeechTriggerReason)
    ) {
      return rejectWith('missing_or_unauthorized_trigger_reason');
    }

    if (this.seenRequestIds.has(requestId)) {
      return rejectWith('duplicate_request_id', true);
    }

    if (rawGeneration !== this.lifecycleGenerationId) {
      return rejectWith('stale_lifecycle_generation');
    }

    const expMs = Date.parse(expiresAt);
    if (!Number.isFinite(expMs) || nowMs >= expMs) {
      return rejectWith('expired_request');
    }

    if (!message) {
      return rejectWith('empty_message');
    }

    if (
      candidate.notificationId &&
      this.spokenNotificationIds.has(candidate.notificationId)
    ) {
      return rejectWith('notification_already_spoken', true);
    }

    const soundSettings = normalizeCatSoundSettings(candidate.settings);
    if (soundSettings.muteAll) {
      return rejectWith('muted');
    }
    if (!soundSettings.catVoiceEnabled) {
      return rejectWith('voice_disabled');
    }
    if (
      !candidate.explicitUserAction &&
      rawTrigger !== 'explicitly_requested_voice_preview' &&
      isWithinQuietHours(soundSettings, nowDate)
    ) {
      return rejectWith('quiet_hours');
    }

    if (
      rawTrigger === 'explicitly_configured_return_greeting' &&
      !soundSettings.returnGreetingEnabled &&
      !candidate.explicitUserAction
    ) {
      return rejectWith('return_greeting_not_configured');
    }

    rememberBoundedId(this.seenRequestIds, requestId);
    const request: QueuedSpeechRequest = {
      id: requestId,
      requestId,
      triggerReason: rawTrigger as SpeechTriggerReason,
      createdAt,
      expiresAt,
      priority,
      lifecycleGenerationId: rawGeneration,
      message,
      text: message,
      category: candidate.category ?? 'explicit_test',
      soundEffect: candidate.soundEffect ?? 'none',
      notificationId: candidate.notificationId,
    };

    if (
      candidate.explicitUserAction ||
      rawTrigger === 'explicitly_requested_voice_preview'
    ) {
      this.queuedHighPriority = null;
      this.activeRequest = request;
      if (request.notificationId) {
        rememberBoundedId(this.spokenNotificationIds, request.notificationId);
      }
      this.recordEvent({
        event: 'request_accepted',
        requestId: request.requestId,
        triggerReason: request.triggerReason,
        reason: 'explicit_user_action',
      });
      return { action: 'speak_now', request };
    }

    if (!this.activeRequest) {
      this.activeRequest = request;
      if (request.notificationId) {
        rememberBoundedId(this.spokenNotificationIds, request.notificationId);
      }
      this.recordEvent({
        event: 'request_accepted',
        requestId: request.requestId,
        triggerReason: request.triggerReason,
      });
      return { action: 'speak_now', request };
    }

    const incomingRank = PRIORITY_RANK[request.priority];
    const currentRank = PRIORITY_RANK[this.activeRequest.priority];

    if (incomingRank < currentRank || request.priority === 'low') {
      return rejectWith(
        `Discarded ${request.priority} speech while ${this.activeRequest.priority} speech is active`
      );
    }

    if (request.priority === 'critical' && currentRank < PRIORITY_RANK.critical) {
      this.activeRequest = request;
      if (request.notificationId) {
        rememberBoundedId(this.spokenNotificationIds, request.notificationId);
      }
      this.recordEvent({
        event: 'request_accepted',
        requestId: request.requestId,
        triggerReason: request.triggerReason,
        reason: 'critical_override',
      });
      return { action: 'speak_now', request };
    }

    this.queuedHighPriority = request;
    if (request.notificationId) {
      this.spokenNotificationIds.add(request.notificationId);
    }
    this.recordEvent({
      event: 'request_accepted',
      requestId: request.requestId,
      triggerReason: request.triggerReason,
      reason: 'queued_behind_active',
    });
    return { action: 'queue', request };
  }

  /**
   * Backward-compatible convenience wrapper that creates a structured SpeechRequest
   * using the current lifecycleGenerationId and validates it through submitSpeechRequest().
   */
  public decideSpeechDispatch(input: {
    category: DialogueCategory;
    priority: SpeechPriority;
    text: string;
    soundEffect?: CatSoundEffect;
    notificationId?: string;
    explicitUserAction?: boolean;
    triggerReason?: SpeechTriggerReason;
    requestId?: string;
    ttlMs?: number;
    lifecycleGenerationId?: number;
    settings?: PersistedUserSettings;
  }): SpeechDispatchDecision {
    const triggerReason =
      input.triggerReason ??
      mapCategoryToTriggerReason(input.category, input.explicitUserAction);
    const created = this.createSpeechRequest({
      triggerReason,
      priority: input.priority,
      message: input.text,
      category: input.category,
      soundEffect: input.soundEffect,
      notificationId: input.notificationId,
      ttlMs: input.ttlMs,
      requestId: input.requestId,
      lifecycleGenerationId: input.lifecycleGenerationId,
    });
    return this.submitSpeechRequest({
      ...created,
      settings: input.settings,
      explicitUserAction: input.explicitUserAction,
    });
  }

  public getDiagnosticsSnapshot(): SpeechDiagnosticsSnapshot {
    return {
      isDev: this.isDev,
      electronInstanceCount: this.electronInstanceCount,
      lifecycleState: this.lifecycleState,
      lifecycleGenerationId: this.lifecycleGenerationId,
      activeVoiceProvider: this.activeVoiceProvider,
      activeRequestId: this.activeRequest?.requestId ?? null,
      activeTriggerReason: this.activeRequest?.triggerReason ?? null,
      pendingQueueCount: this.queuedHighPriority ? 1 : 0,
      registeredListenerCount: this.registeredListenerCount,
      lastSpokenRequest: this.lastSpokenRequest ? { ...this.lastSpokenRequest } : null,
      lastRejectedRequest: this.lastRejectedRequest
        ? { ...this.lastRejectedRequest }
        : null,
      recentEvents: this.isDev ? [...this.recentEvents] : [],
    };
  }

  /** Kept main-process-only so a renderer failure can retry the exact authorized request. */
  public getActiveSpeechText(): string | null {
    return this.activeRequest?.message ?? null;
  }

  public getAuditionSentence(): string {
    return VOICE_AUDITION_SENTENCE;
  }

  private rejectRequest(request: SpeechRequest, reason: string): void {
    this.lastRejectedRequest = {
      requestId: request.requestId,
      triggerReason: request.triggerReason,
      reason,
      lifecycleGenerationId: request.lifecycleGenerationId,
      timestamp: this.now().toISOString(),
    };
    this.recordEvent({
      event: 'request_rejected',
      requestId: request.requestId,
      triggerReason: request.triggerReason,
      reason,
    });
  }

  private recordEvent(
    entry: Omit<SpeechDiagnosticLogEntry, 'id' | 'timestamp' | 'lifecycleGenerationId'>
  ): void {
    if (!this.isDev) {
      return;
    }
    this.logSeq += 1;
    const item: SpeechDiagnosticLogEntry = {
      id: `spd-${this.logSeq}`,
      timestamp: this.now().toISOString(),
      lifecycleGenerationId: this.lifecycleGenerationId,
      ...entry,
    };
    this.recentEvents.unshift(item);
    if (this.recentEvents.length > MAX_DIAGNOSTIC_EVENTS) {
      this.recentEvents.length = MAX_DIAGNOSTIC_EVENTS;
    }
  }
}

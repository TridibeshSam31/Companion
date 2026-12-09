import React, { useEffect, useState } from 'react';
import { Bell, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_CAT_SOUND_SETTINGS,
  type CatBubbleSide,
  type CatNotification,
  type CatSoundSettings,
} from '@shared/types';
import { SoundService } from '@renderer/services/sound-service';

export interface CatSpeechBubbleProps {
  notification: CatNotification | null;
  side?: CatBubbleSide;
  onAction: (notificationId: string, actionId: string) => void;
  onDismiss: (notificationId: string) => void;
  isClosing?: boolean;
}

export const CatSpeechBubble: React.FC<CatSpeechBubbleProps> = ({
  notification,
  side = 'left',
  onAction,
  onDismiss,
  isClosing = false,
}) => {
  const fullMessage = notification?.message ?? '';
  const notifId = notification?.id ?? null;
  const isStartupGreeting = notification?.type === 'startup_greeting';
  const [revealedCount, setRevealedCount] = useState(fullMessage.length);

  useEffect(() => {
    if (!notifId || !fullMessage) {
      setRevealedCount(0);
      return;
    }
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !isStartupGreeting) {
      setRevealedCount(fullMessage.length);
      return;
    }

    // Smooth typing reveal for startup greeting without delaying action buttons.
    setRevealedCount(Math.min(8, fullMessage.length));
    const interval = setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= fullMessage.length) {
          clearInterval(interval);
          return prev;
        }
        return Math.min(fullMessage.length, prev + 4);
      });
    }, 28);
    return () => clearInterval(interval);
  }, [notifId, fullMessage, isStartupGreeting]);

  if (!notification) {
    return null;
  }

  const visibleMessage = fullMessage.slice(0, revealedCount);

  return (
    <div className="relative flex h-full w-full items-center justify-center p-3">
      <div
        role="dialog"
        aria-label={notification.title}
        className={`relative w-full rounded-2xl border border-orange-500/40 bg-surface-900/95 p-3.5 text-slate-100 shadow-2xl backdrop-blur-md transition-all duration-200 motion-reduce:transition-none ${
          isClosing
            ? 'scale-95 opacity-0'
            : 'animate-bubble-in scale-100 opacity-100'
        }`}
      >
        {/* Pointer tail facing toward the floating Cat */}
        {side === 'left' && (
          <span
            aria-hidden="true"
            className="absolute -right-2 bottom-7 h-3.5 w-3.5 rotate-45 border-r border-t border-orange-500/40 bg-surface-900/95"
          />
        )}
        {side === 'right' && (
          <span
            aria-hidden="true"
            className="absolute -left-2 bottom-7 h-3.5 w-3.5 rotate-45 border-b border-l border-orange-500/40 bg-surface-900/95"
          />
        )}
        {side === 'top' && (
          <span
            aria-hidden="true"
            className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-b border-r border-orange-500/40 bg-surface-900/95"
          />
        )}

        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-orange-300">
            <Bell className="h-3 w-3" aria-hidden="true" />
            {notification.title}
          </span>
          <button
            type="button"
            onClick={() => onDismiss(notification.id)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-surface-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400/60"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-100">
          {visibleMessage}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          {notification.actions.map((action) => {
            const isPrimary = action.kind === 'primary';
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => {
                  if (action.kind === 'dismiss') {
                    onDismiss(notification.id);
                  } else {
                    onAction(notification.id, action.id);
                  }
                }}
                className={
                  isPrimary
                    ? 'inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 shadow-sm transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-orange-300'
                    : 'rounded-xl border border-white/10 bg-surface-800/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400/60'
                }
              >
                {isPrimary && <Sparkles className="h-3 w-3" aria-hidden="true" />}
                {action.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const BubbleWindowApp: React.FC = () => {
  const [notification, setNotification] = useState<CatNotification | null>(null);
  const [side, setSide] = useState<CatBubbleSide>('left');
  const [isClosing, setIsClosing] = useState(false);
  const [soundService] = useState(() => new SoundService());

  useEffect(() => {
    const api = window.companionApi;
    if (!api) return;

    let active = true;
    const applyState = (
      notif: CatNotification | null | undefined,
      nextSide: CatBubbleSide | undefined,
      soundSettings: CatSoundSettings | undefined,
      suppressLoudAudio: boolean | undefined
    ) => {
      if (!active) return;
      setNotification(notif ?? null);
      setSide(nextSide ?? 'left');
      setIsClosing(false);
      soundService.updateSettings(
        soundSettings ?? DEFAULT_CAT_SOUND_SETTINGS,
        Boolean(suppressLoudAudio)
      );
    };

    void api.getAppState().then((snapshot) => {
      applyState(
        snapshot.activeNotification,
        snapshot.bubbleSide,
        snapshot.soundSettings,
        snapshot.suppressLoudAudio
      );
    });

    const unsub = api.onAppStateChanged((snapshot) => {
      applyState(
        snapshot.activeNotification,
        snapshot.bubbleSide,
        snapshot.soundSettings,
        snapshot.suppressLoudAudio
      );
    });

    return () => {
      active = false;
      unsub();
    };
  }, [soundService]);

  const handleAction = (notificationId: string, actionId: string) => {
    void soundService.playSoundEffect('button_click');
    setIsClosing(true);
    setTimeout(() => {
      void window.companionApi?.actOnNotification(notificationId, actionId);
    }, 140);
  };

  const handleDismiss = (notificationId: string) => {
    void soundService.playSoundEffect('button_click');
    setIsClosing(true);
    setTimeout(() => {
      void window.companionApi?.dismissCatNotification(notificationId);
    }, 160);
  };

  return (
    <CatSpeechBubble
      notification={notification}
      side={side}
      isClosing={isClosing}
      onAction={handleAction}
      onDismiss={handleDismiss}
    />
  );
};

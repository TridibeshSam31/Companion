import React, { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CAT_SOUND_SETTINGS,
  type CatBubbleSide,
  type CatNotification,
  type MonitoringStatus,
  type PetMood,
} from '@shared/types';
import { SoundService } from '@renderer/services/sound-service';
import { resolveCatAnimationState } from './cat-animation-machine';
import { OrangeCatSvg } from './OrangeCatSvg';

const DRAG_THRESHOLD_PX = 5;

export const FloatingPetView: React.FC = () => {
  const [mood, setMood] = useState<PetMood>('resting');
  const [petMessage, setPetMessage] = useState<string | null>(null);
  const [monitoringStatus, setMonitoringStatus] =
    useState<MonitoringStatus>('starting');
  const [hovered, setHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [activeNotification, setActiveNotification] =
    useState<CatNotification | null>(null);
  const [bubbleSide, setBubbleSide] = useState<CatBubbleSide>('left');
  const [isEnteringNotification, setIsEnteringNotification] = useState(false);
  const [localPhase, setLocalPhase] = useState<'none' | 'greeting' | 'curious'>('none');
  const [isTalking, setIsTalking] = useState(false);
  const [speechPulse, setSpeechPulse] = useState(0);

  const [soundService] = useState(
    () =>
      new SoundService({
        onTalkingChange: (talking) => {
          setIsTalking(talking);
          if (!talking) {
            setSpeechPulse(0);
          }
          void window.companionApi?.reportCatTalkingState?.(talking);
        },
        onBoundaryPulse: () => {
          setSpeechPulse((prev) => prev + 1);
        },
      })
  );

  const prevNotificationIdRef = useRef<string | null>(null);
  const entranceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dragOriginRef = useRef<{
    pointerId: number;
    lastScreenX: number;
    lastScreenY: number;
    totalDistance: number;
  } | null>(null);

  useEffect(() => {
    const api = window.companionApi;
    if (!api) {
      return;
    }

    let cancelled = false;
    const syncSnapshot = (snapshot: Awaited<ReturnType<typeof api.getAppState>>) => {
      if (cancelled) return;
      setMood(snapshot.petMood);
      setPetMessage(snapshot.petMessage ?? null);
      setMonitoringStatus(snapshot.monitoringStatus);
      setBubbleSide(snapshot.bubbleSide ?? 'left');

      if (typeof snapshot.speechPulse === 'number') {
        setSpeechPulse(snapshot.speechPulse);
      }

      soundService.updateSettings(
        snapshot.soundSettings ?? DEFAULT_CAT_SOUND_SETTINGS,
        Boolean(snapshot.suppressLoudAudio)
      );

      const nextNotif = snapshot.activeNotification ?? null;
      setActiveNotification(nextNotif);

      if (nextNotif && prevNotificationIdRef.current !== nextNotif.id) {
        prevNotificationIdRef.current = nextNotif.id;
        setIsEnteringNotification(true);
        if (entranceTimerRef.current) {
          clearTimeout(entranceTimerRef.current);
        }
        if (phaseTimerRef.current) {
          clearTimeout(phaseTimerRef.current);
          phaseTimerRef.current = null;
        }
        entranceTimerRef.current = setTimeout(() => {
          setIsEnteringNotification(false);
          if (nextNotif.type === 'startup_greeting') {
            setLocalPhase('greeting');
            phaseTimerRef.current = setTimeout(() => {
              setLocalPhase('none');
            }, 600);
          }
        }, 380);
      } else if (!nextNotif) {
        prevNotificationIdRef.current = null;
        setIsEnteringNotification(false);
      }
    };

    void api.getAppState().then(syncSnapshot);

    const unsubState = api.onAppStateChanged(syncSnapshot);
    const unsubAudio = api.onCatAudioCommand?.((cmd) => {
      if (cmd.command === 'stop') {
        soundService.stopAll();
        return;
      }
      if (cmd.speechRequest) {
        const expMs = Date.parse(cmd.speechRequest.expiresAt);
        if (!Number.isFinite(expMs) || Date.now() >= expMs) {
          return;
        }
      }
      const speechMeta = cmd.speechRequest
        ? {
            requestId: cmd.speechRequest.requestId,
            lifecycleGenerationId: cmd.speechRequest.lifecycleGenerationId,
          }
        : undefined;
      const reportWavPlayback = (phase: 'started' | 'completed' | 'failed') => {
        if (!speechMeta) return;
        void api.reportCatSpeechPlayback?.({
          requestId: speechMeta.requestId,
          lifecycleGenerationId: speechMeta.lifecycleGenerationId,
          phase,
          ...(phase === 'failed' ? { reason: 'renderer_wav_playback_failed' } : {}),
        });
      };

      if (cmd.command === 'play_sfx' && cmd.soundEffect) {
        void soundService.playSoundEffect(cmd.soundEffect);
        return;
      }
      if (cmd.command === 'play_wav_speech' && cmd.wavDataUrl) {
        void soundService
          .playWavSpeech({
            wavDataUrl: cmd.wavDataUrl,
            durationMs: cmd.durationMs,
            envelope: cmd.envelope,
            speechId: cmd.speechId ?? cmd.speechRequest?.requestId,
            onPlaybackStarted: () => reportWavPlayback('started'),
          })
          .then((ok) => reportWavPlayback(ok ? 'completed' : 'failed'));
        return;
      }
      if (cmd.command === 'speak_text' && cmd.voiceText) {
        void soundService.speak(cmd.voiceText, speechMeta);
        return;
      }
      if (cmd.command === 'play_notification') {
        void soundService
          .playNotificationCue({
            notificationId: cmd.notificationId,
            speechId: cmd.speechId ?? cmd.speechRequest?.requestId,
            speechMeta,
            soundEffect: cmd.soundEffect,
            voiceText: cmd.voiceText,
            wavDataUrl: cmd.wavDataUrl,
            durationMs: cmd.durationMs,
            envelope: cmd.envelope,
            onSpeechPlaybackStarted: () => reportWavPlayback('started'),
          })
          .then((ok) => {
            if (cmd.wavDataUrl) reportWavPlayback(ok ? 'completed' : 'failed');
          });
      }
    });

    // Signal Main process AFTER audio and state IPC listeners are registered so startup cues never drop.
    void api.notifyPetReady?.();

    return () => {
      cancelled = true;
      if (entranceTimerRef.current) {
        clearTimeout(entranceTimerRef.current);
      }
      if (phaseTimerRef.current) {
        clearTimeout(phaseTimerRef.current);
      }
      unsubState();
      unsubAudio?.();
      soundService.stopAll();
    };
  }, [soundService]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragOriginRef.current = {
      pointerId: event.pointerId,
      lastScreenX: event.screenX,
      lastScreenY: event.screenY,
      totalDistance: 0,
    };
    setIsDragging(false);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragOriginRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.screenX - drag.lastScreenX;
    const deltaY = event.screenY - drag.lastScreenY;

    if (deltaX === 0 && deltaY === 0) {
      return;
    }

    drag.totalDistance += Math.hypot(deltaX, deltaY);
    drag.lastScreenX = event.screenX;
    drag.lastScreenY = event.screenY;

    if (drag.totalDistance >= DRAG_THRESHOLD_PX) {
      setIsDragging(true);
      void window.companionApi?.movePetBy({ deltaX, deltaY });
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragOriginRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }

    const wasClick = drag.totalDistance < DRAG_THRESHOLD_PX;
    dragOriginRef.current = null;
    setIsDragging(false);

    if (wasClick) {
      if (window.companionApi?.catInteracted) {
        setLocalPhase('curious');
        void window.companionApi.catInteracted();
        if (phaseTimerRef.current) {
          clearTimeout(phaseTimerRef.current);
        }
        phaseTimerRef.current = setTimeout(() => setLocalPhase('none'), 380);
      } else {
        void soundService.playSoundEffect('soft_idle');
        setMood('happy');
        void window.companionApi?.setPetMood('happy');
        void window.companionApi?.openDashboard();
      }
    }
  };

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    void window.companionApi?.openPetContextMenu();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (window.companionApi?.catInteracted) {
        void window.companionApi.catInteracted();
      } else {
        void soundService.playSoundEffect('soft_idle');
        void window.companionApi?.openDashboard();
      }
    }
  };

  const baseAnimationState = resolveCatAnimationState({
    petMood: mood,
    hasActiveNotification: Boolean(activeNotification),
    isEnteringNotification,
    isTalking,
    isHovered: hovered,
  });
  const animationState =
    !isTalking && !isEnteringNotification && localPhase !== 'none'
      ? localPhase
      : baseAnimationState;

  const statusText =
    monitoringStatus === 'active'
      ? 'Tracking active'
      : monitoringStatus === 'paused'
        ? 'Paused'
        : monitoringStatus === 'error' || monitoringStatus === 'unavailable'
          ? 'Monitor attention'
          : 'Starting...';

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-end pb-2"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={handleContextMenu}
    >
      {/* Subtle unobtrusive hover / context message (hidden when attached speech bubble is open) */}
      <div
        className={`pointer-events-none mb-1 max-w-[190px] truncate rounded-full border border-orange-500/35 bg-surface-900/95 px-2.5 py-0.5 text-[10px] font-medium text-orange-200 shadow-lg transition-all duration-200 ${
          !activeNotification && (hovered || Boolean(petMessage)) && !isDragging
            ? 'translate-y-0 opacity-100'
            : 'translate-y-1 opacity-0'
        }`}
      >
        {petMessage ?? `${statusText} · Click · Right-click`}
      </div>

      {/* Interactive pet hitbox */}
      <div
        role="button"
        tabIndex={0}
        aria-label="COMPANION desktop pet. Click to open dashboard, drag to move, or right-click for quick actions."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className={`group flex items-center justify-center rounded-full p-1 outline-none transition-transform duration-150 ${
          isDragging ? 'cursor-grabbing scale-105' : 'cursor-pointer hover:scale-[1.03]'
        }`}
      >
        <OrangeCatSvg
          mood={mood}
          animationState={animationState}
          lookDirection={activeNotification ? bubbleSide : null}
          speechPulse={speechPulse}
          hovered={hovered}
          size={136}
        />
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import type { MonitoringStatus, PetMood } from '@shared/types';
import { OrangeCatSvg } from './OrangeCatSvg';

const DRAG_THRESHOLD_PX = 5;

export const FloatingPetView: React.FC = () => {
  const [mood, setMood] = useState<PetMood>('resting');
  const [petMessage, setPetMessage] = useState<string | null>(null);
  const [monitoringStatus, setMonitoringStatus] =
    useState<MonitoringStatus>('starting');
  const [hovered, setHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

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
    void api.getAppState().then((snapshot) => {
      if (!cancelled) {
        setMood(snapshot.petMood);
        setPetMessage(snapshot.petMessage ?? null);
        setMonitoringStatus(snapshot.monitoringStatus);
      }
    });

    const unsub = api.onAppStateChanged((snapshot) => {
      setMood(snapshot.petMood);
      setPetMessage(snapshot.petMessage ?? null);
      setMonitoringStatus(snapshot.monitoringStatus);
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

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
      setMood('happy');
      void window.companionApi?.setPetMood('happy');
      void window.companionApi?.openDashboard();
    }
  };

  const handleContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    void window.companionApi?.openPetContextMenu();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      void window.companionApi?.openDashboard();
    }
  };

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
      {/* Subtle unobtrusive hover / context message */}
      <div
        className={`pointer-events-none mb-1 max-w-[190px] truncate rounded-full border border-orange-500/35 bg-surface-900/95 px-2.5 py-0.5 text-[10px] font-medium text-orange-200 shadow-lg transition-all duration-200 ${
          (hovered || Boolean(petMessage)) && !isDragging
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
        <OrangeCatSvg mood={mood} hovered={hovered} size={136} />
      </div>
    </div>
  );
};

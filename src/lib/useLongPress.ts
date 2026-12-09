import { useCallback, useRef, useState } from 'react';
import type React from 'react';

export interface LongPressOptions {
  delayMs?: number;
  onLongPress: (event: { clientX: number; clientY: number }) => void;
}

export function useLongPress({ delayMs = 420, onLongPress }: LongPressOptions) {
  const [isPressing, setIsPressing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPressing(false);
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button === 2) return;
      triggeredRef.current = false;
      startPosRef.current = { x: e.clientX, y: e.clientY };
      setIsPressing(true);
      timerRef.current = window.setTimeout(() => {
        triggeredRef.current = true;
        setIsPressing(false);
        onLongPress({ clientX: e.clientX, clientY: e.clientY });
      }, delayMs);
    },
    [delayMs, onLongPress]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!startPosRef.current || timerRef.current === null) return;
      const dx = Math.abs(e.clientX - startPosRef.current.x);
      const dy = Math.abs(e.clientY - startPosRef.current.y);
      if (dx > 10 || dy > 10) {
        clearTimer();
      }
    },
    [clearTimer]
  );

  const onContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      clearTimer();
      triggeredRef.current = true;
      onLongPress({ clientX: e.clientX, clientY: e.clientY });
    },
    [clearTimer, onLongPress]
  );

  const consumeSuppressedClick = useCallback(() => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    isPressing,
    consumeSuppressedClick,
    bind: {
      onPointerDown,
      onPointerMove,
      onPointerUp: clearTimer,
      onPointerCancel: clearTimer,
      onPointerLeave: clearTimer,
      onContextMenu,
    },
  };
}

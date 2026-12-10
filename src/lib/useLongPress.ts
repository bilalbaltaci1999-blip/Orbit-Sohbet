import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export interface LongPressOptions {
  delayMs?: number;
  onLongPress: (event: { clientX: number; clientY: number }) => void;
}

export function useLongPress({ delayMs = 400, onLongPress }: LongPressOptions) {
  const [isPressing, setIsPressing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const resetSuppressedTimerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPressing(false);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (resetSuppressedTimerRef.current !== null) {
        window.clearTimeout(resetSuppressedTimerRef.current);
      }
    };
  }, []);

  const armSuppressReset = useCallback(() => {
    if (resetSuppressedTimerRef.current !== null) {
      window.clearTimeout(resetSuppressedTimerRef.current);
    }
    resetSuppressedTimerRef.current = window.setTimeout(() => {
      triggeredRef.current = false;
      resetSuppressedTimerRef.current = null;
    }, 650);
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button === 2) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('input, textarea, select')) return;

      triggeredRef.current = false;
      startPosRef.current = { x: e.clientX, y: e.clientY };
      setIsPressing(true);
      const clientX = e.clientX;
      const clientY = e.clientY;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        triggeredRef.current = true;
        setIsPressing(false);
        armSuppressReset();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(12);
          } catch {
            // ignore unsupported vibration API
          }
        }
        onLongPress({ clientX, clientY });
      }, delayMs);
    },
    [armSuppressReset, delayMs, onLongPress]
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
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('input, textarea, select')) return;

      e.preventDefault();
      e.stopPropagation();
      clearTimer();
      if (triggeredRef.current) {
        return;
      }
      triggeredRef.current = true;
      armSuppressReset();
      onLongPress({ clientX: e.clientX, clientY: e.clientY });
    },
    [armSuppressReset, clearTimer, onLongPress]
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

'use client';

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

export interface PointerCssVarsOptions {
  enabled: boolean;
  /** Max magnetic pixel translation when `mode` includes `'magnetic'`. */
  maxOffset?: number;
  mode?: 'spotlight' | 'magnetic' | 'both';
}

function canTrackFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  const fine = window.matchMedia('(pointer: fine)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return fine && !reduced;
}

/**
 * Shared requestAnimationFrame CSS custom property tracker for spotlight and magnetic effects.
 * Never updates React state on pointer move and automatically disables on coarse/touch pointers.
 */
export function usePointerCssVars<T extends HTMLElement>(
  ref: RefObject<T | null>,
  { enabled, maxOffset = 4, mode = 'spotlight' }: PointerCssVarsOptions,
) {
  const rafRef = useRef<number | null>(null);
  const latestCoords = useRef<{ clientX: number; clientY: number } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const flush = useCallback(() => {
    rafRef.current = null;
    const el = ref.current;
    const coords = latestCoords.current;
    if (!el || !coords) return;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const relX = coords.clientX - rect.left;
    const relY = coords.clientY - rect.top;

    if (mode === 'spotlight' || mode === 'both') {
      el.style.setProperty('--spot-x', `${Math.round(relX)}px`);
      el.style.setProperty('--spot-y', `${Math.round(relY)}px`);
      el.style.setProperty('--spot-opacity', '1');
    }

    if (mode === 'magnetic' || mode === 'both') {
      const normX = (relX / rect.width - 0.5) * 2;
      const normY = (relY / rect.height - 0.5) * 2;
      el.style.setProperty('--mag-x', `${(normX * maxOffset).toFixed(2)}px`);
      el.style.setProperty('--mag-y', `${(normY * maxOffset).toFixed(2)}px`);
    }
  }, [maxOffset, mode, ref]);

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (!enabled || event.pointerType === 'touch' || !canTrackFinePointer()) {
        return;
      }
      latestCoords.current = { clientX: event.clientX, clientY: event.clientY };
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(flush);
      }
    },
    [enabled, flush],
  );

  const onPointerLeave = useCallback(() => {
    if (!enabled) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const el = ref.current;
    if (!el) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (mode === 'spotlight' || mode === 'both') {
        el.style.setProperty('--spot-opacity', '0');
      }
      if (mode === 'magnetic' || mode === 'both') {
        el.style.setProperty('--mag-x', '0px');
        el.style.setProperty('--mag-y', '0px');
      }
    });
  }, [enabled, mode, ref]);

  return { onPointerMove, onPointerLeave };
}

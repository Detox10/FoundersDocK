'use client';

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

export interface SurfacePointerOptions {
  /** Maximum 3D tilt angle in degrees (clamped <= 5deg per design spec). */
  maxTiltDeg?: number;
  enableTilt?: boolean;
  enableSpotlight?: boolean;
}

function canUseFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return (
    window.matchMedia('(pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Shared requestAnimationFrame CSS custom-property tracker for spotlight & subtle 3D tilt.
 * Never invokes React setState on pointermove and stays inert on coarse/touch pointers.
 */
export function useSurfacePointerEffects<T extends HTMLElement>({
  maxTiltDeg = 4.5,
  enableTilt = true,
  enableSpotlight = true,
}: SurfacePointerOptions = {}) {
  const ref = useRef<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const coordsRef = useRef<{ x: number; y: number } | null>(null);
  const clampedMaxTilt = Math.min(5, Math.max(0, maxTiltDeg));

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
    const coords = coordsRef.current;
    if (!el || !coords) return;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const relX = coords.x - rect.left;
    const relY = coords.y - rect.top;
    const px = Math.min(1, Math.max(0, relX / rect.width));
    const py = Math.min(1, Math.max(0, relY / rect.height));

    if (enableSpotlight) {
      el.style.setProperty('--spot-x', `${Math.round(relX)}px`);
      el.style.setProperty('--spot-y', `${Math.round(relY)}px`);
      el.style.setProperty('--spot-opacity', '1');
    }

    if (enableTilt) {
      const ry = (px - 0.5) * 2 * clampedMaxTilt;
      const rx = (0.5 - py) * 2 * clampedMaxTilt;
      el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    }
  }, [clampedMaxTilt, enableSpotlight, enableTilt]);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<T>) => {
      if (e.pointerType === 'touch' || !canUseFinePointer()) return;
      coordsRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(flush);
      }
    },
    [flush],
  );

  const onPointerLeave = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const el = ref.current;
    if (!el) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (enableSpotlight) {
        el.style.setProperty('--spot-opacity', '0');
      }
      if (enableTilt) {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      }
    });
  }, [enableSpotlight, enableTilt]);

  return { ref, onPointerMove, onPointerLeave };
}

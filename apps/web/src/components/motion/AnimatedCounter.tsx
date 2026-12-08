'use client';

import { useEffect, useRef, useState } from 'react';

export interface AnimatedCounterProps {
  value: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * Lightweight requestAnimationFrame numeric count-up (ease-out cubic).
 * Immediately displays the final value when prefers-reduced-motion is active.
 */
export function AnimatedCounter({
  value,
  duration = 650,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const prevValueRef = useRef<number>(value);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      prevValueRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startValue = mountedRef.current ? prevValueRef.current : 0;
    mountedRef.current = true;
    prevValueRef.current = value;

    if (startValue === value) {
      setDisplayValue(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startValue + (value - startValue) * eased;
      setDisplayValue(t < 1 ? current : value);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  const factor = Math.pow(10, decimals);
  const rounded = Math.round(displayValue * factor) / factor;
  const formatted = decimals > 0 ? rounded.toFixed(decimals) : Math.round(rounded).toString();

  return (
    <span className={`tabular-nums ${className}`.trim()}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

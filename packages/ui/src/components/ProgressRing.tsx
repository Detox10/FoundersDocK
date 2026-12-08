'use client';

import { motion, useInView, useReducedMotion } from 'framer-motion';
import { useRef } from 'react';
import { MOTION_CURVE, MOTION_DURATIONS } from '../motion';

export type ProgressRingTone = 'accent' | 'proof';

export interface ProgressRingProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  tone?: ProgressRingTone;
  label?: string;
  sublabel?: string;
  showValue?: boolean;
  className?: string;
}

/**
 * Animated SVG ProgressRing filling smoothly on scroll-into-view (`once: true`)
 * with instant fill under `prefers-reduced-motion` and accessible progressbar semantics.
 */
export function ProgressRing({
  value,
  max = 100,
  size = 76,
  strokeWidth = 6,
  tone = 'accent',
  label = 'Progress',
  sublabel,
  showValue = true,
  className = '',
}: ProgressRingProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { once: true, amount: 0.25 });
  const prefersReduced = useReducedMotion();

  const safeMax = max > 0 ? max : 100;
  const clampedValue = Math.max(0, Math.min(safeMax, value));
  const ratio = clampedValue / safeMax;

  const radius = Math.max(4, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - ratio);

  const strokeColor = tone === 'proof' ? 'var(--color-proof)' : 'var(--color-accent)';
  const valueTextClass = tone === 'proof' ? 'text-proofText' : 'text-ink';

  return (
    <div
      ref={containerRef}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={Math.round(clampedValue)}
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`.trim()}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-border-strong)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={prefersReduced ? { strokeDashoffset: targetOffset } : { strokeDashoffset: circumference }}
          animate={inView || prefersReduced ? { strokeDashoffset: targetOffset } : { strokeDashoffset: circumference }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: MOTION_DURATIONS.hero, ease: MOTION_CURVE }
          }
        />
      </svg>

      {showValue ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
          <span className={`font-mono text-sm font-semibold tabular-nums ${valueTextClass}`}>
            {Math.round(clampedValue)}
          </span>
          {sublabel ? (
            <span className="mt-0.5 text-[10px] font-medium text-inkMuted">{sublabel}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

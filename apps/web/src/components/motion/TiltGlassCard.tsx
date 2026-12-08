'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

export interface TiltGlassCardProps {
  children: ReactNode;
  variant?: 'obsidian' | 'light';
  maxTilt?: number;
  className?: string;
}

/**
 * Pure CSS 3D pointer-tracked glass card.
 * Updates CSS custom properties (--rx, --ry, --gx, --gy) via requestAnimationFrame
 * with zero React state re-renders on mousemove, and stays inert on touch/reduced-motion.
 */
export function TiltGlassCard({
  children,
  variant = 'obsidian',
  maxTilt = 7,
  className = '',
}: TiltGlassCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const finePointerRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fine = window.matchMedia('(pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    finePointerRef.current = fine && !reduced;
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  function applyVars(rx: number, ry: number, gx: string, gy: string, tz = 0) {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--gx', gx);
    el.style.setProperty('--gy', gy);
    el.style.setProperty('--tz', `${tz}px`);
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!finePointerRef.current || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const ry = (px - 0.5) * 2 * maxTilt;
    const rx = (0.5 - py) * 2 * maxTilt;
    const gx = `${(px * 100).toFixed(1)}%`;
    const gy = `${(py * 100).toFixed(1)}%`;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => applyVars(rx, ry, gx, gy, 4));
  }

  function handleMouseLeave() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => applyVars(0, 0, '50%', '50%', 0));
  }

  const glassClass = variant === 'obsidian' ? 'fdk-glass-obsidian text-white' : 'fdk-glass-light text-[#111318]';
  const glareStyle: CSSProperties = {
    background:
      variant === 'obsidian'
        ? 'radial-gradient(circle at var(--gx, 50%) var(--gy, 50%), rgba(200, 243, 82, 0.18), transparent 55%)'
        : 'radial-gradient(circle at var(--gx, 50%) var(--gy, 50%), rgba(255, 255, 255, 0.55), transparent 55%)',
  };

  return (
    <div className="fdk-3d-stage print:transform-none">
      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={`fdk-tilt-surface relative overflow-hidden rounded-[24px] print:!transform-none ${glassClass} ${className}`.trim()}
      >
        <div
          aria-hidden="true"
          style={glareStyle}
          className="pointer-events-none absolute inset-0 z-10 print:hidden"
        />
        <div className="relative z-20">{children}</div>
      </div>
    </div>
  );
}

'use client';

import { useRef, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { usePointerCssVars } from '../hooks/usePointerCssVars';

export type CardTone =
  | 'default'
  | 'raised'
  | 'subtle'
  | 'accent'
  | 'glass'
  | 'obsidian'
  | 'lime'
  | 'lavender'
  | 'sky'
  | 'blush'
  | 'sand';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  interactive?: boolean;
  spotlight?: boolean;
  children: ReactNode;
}

const TONE_CLASSES: Record<CardTone, string> = {
  default: 'border border-border bg-surface text-ink shadow-tokenCard',
  raised: 'border border-border bg-surfaceRaised text-ink shadow-tokenCard',
  subtle: 'border border-border bg-surfaceRaised text-ink',
  accent: 'border border-accent/35 bg-surfaceRaised text-ink shadow-tokenCard',
  glass:
    'border border-border bg-surfaceGlass text-ink shadow-tokenGlass backdrop-blur-xl',
  obsidian:
    'border border-[var(--color-obsidian-border)] bg-[var(--color-obsidian-surface)] text-accentFg shadow-tokenGlass',
  lime: 'border border-proof/35 bg-proofSoft text-ink shadow-tokenCard',
  lavender: 'border border-accent/25 bg-accentSoft text-ink',
  sky: 'border border-accent/20 bg-surfaceRaised text-ink',
  blush: 'border border-danger/25 bg-surfaceRaised text-ink',
  sand: 'border border-warning/25 bg-surfaceRaised text-ink',
};

/**
 * Crisp architectural Card container with 1px token border depth, optional hover lift,
 * and zero-re-render rAF cursor spotlight border highlight.
 */
export function Card({
  tone = 'default',
  interactive = false,
  spotlight = false,
  className = '',
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}: CardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const pointerHandlers = usePointerCssVars(cardRef, {
    enabled: spotlight,
    mode: 'spotlight',
  });

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    pointerHandlers.onPointerMove(e);
    onPointerMove?.(e);
  };

  const handlePointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    pointerHandlers.onPointerLeave();
    onPointerLeave?.(e);
  };

  const interactiveClass = interactive
    ? 'transition-all duration-base ease-expo hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-tokenLift motion-reduce:transition-none motion-reduce:hover:translate-y-0'
    : '';

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative overflow-hidden rounded-tokenLg p-5 ${TONE_CLASSES[tone]} ${interactiveClass} ${className}`.trim()}
      {...props}
    >
      {spotlight ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-base ease-expo motion-reduce:hidden"
          style={{
            opacity: 'var(--spot-opacity, 0)',
            background:
              'radial-gradient(280px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--color-accent-soft), transparent 72%)',
          }}
        />
      ) : null}
      {spotlight ? <div className="relative z-[1]">{children}</div> : children}
    </div>
  );
}

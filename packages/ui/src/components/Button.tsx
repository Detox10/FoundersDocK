'use client';

import { useRef, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { usePointerCssVars } from '../hooks/usePointerCssVars';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'accent' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  magnetic?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'border border-transparent bg-accentSolid text-accentFg shadow-tokenCard hover:bg-accent focus-visible:ring-accent',
  accent:
    'border border-transparent bg-accentSolid text-accentFg font-semibold shadow-tokenCard hover:bg-accent focus-visible:ring-accent',
  secondary:
    'border border-border bg-surface text-ink shadow-tokenCard hover:bg-surfaceRaised hover:border-borderStrong focus-visible:ring-accent',
  outline:
    'border border-border bg-transparent text-ink hover:bg-surfaceRaised hover:border-borderStrong focus-visible:ring-accent',
  ghost:
    'border border-transparent bg-transparent text-inkMuted hover:bg-surfaceRaised hover:text-ink focus-visible:ring-accent',
  danger:
    'border border-transparent bg-danger text-accentFg shadow-tokenCard hover:opacity-90 focus-visible:ring-danger',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] min-w-[38px] px-3.5 py-1.5 text-xs',
  md: 'min-h-[40px] min-w-[38px] px-4 py-2 text-sm',
  lg: 'min-h-[44px] min-w-[44px] px-6 py-2.5 text-sm',
};

/**
 * Token-driven tactile Button primitive with optional rAF CSS-var magnetic hover on fine pointers.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  magnetic = false,
  className = '',
  type = 'button',
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}: ButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pointerHandlers = usePointerCssVars(buttonRef, {
    enabled: magnetic && !props.disabled,
    mode: 'magnetic',
    maxOffset: 4,
  });

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    pointerHandlers.onPointerMove(e);
    onPointerMove?.(e);
  };

  const handlePointerLeave = (e: PointerEvent<HTMLButtonElement>) => {
    pointerHandlers.onPointerLeave();
    onPointerLeave?.(e);
  };

  const magneticClass = magnetic
    ? '[transform:translate3d(var(--mag-x,0px),var(--mag-y,0px),0)]'
    : '';

  return (
    <button
      ref={buttonRef}
      type={type}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`inline-flex items-center justify-center gap-2 rounded-tokenFull font-medium tracking-[-0.01em] transition-all duration-fast ease-expo active:scale-[0.98] motion-reduce:transform-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${magneticClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

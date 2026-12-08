import type { ReactNode } from 'react';

export type BadgeTone =
  | 'default'
  | 'accent'
  | 'proof'
  | 'warning'
  | 'danger'
  | 'muted'
  // Legacy compatibility aliases
  | 'neutral'
  | 'blue'
  | 'lavender'
  | 'cyan'
  | 'success'
  | 'error'
  | 'obsidian'
  | 'lime';

export interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  default: 'border-border bg-surfaceRaised text-ink',
  muted: 'border-border bg-surface text-inkMuted',
  accent: 'border-accent/30 bg-accentSoft text-accentText',
  proof: 'border-proof/30 bg-proofSoft text-proofText',
  warning: 'border-warning/30 bg-[var(--color-warning-soft)] text-warning',
  danger: 'border-danger/30 bg-[var(--color-danger-soft)] text-dangerText',
  neutral: 'border-border bg-surfaceRaised text-ink',
  blue: 'border-accent/30 bg-accentSoft text-accentText',
  lavender: 'border-accent/30 bg-accentSoft text-accentText',
  cyan: 'border-accent/30 bg-accentSoft text-accentText',
  success: 'border-proof/30 bg-proofSoft text-proofText',
  error: 'border-danger/30 bg-[var(--color-danger-soft)] text-dangerText',
  obsidian: 'border-borderStrong bg-surfaceRaised text-ink',
  lime: 'border-accent/30 bg-accentSoft text-accentText',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  default: 'bg-inkMuted',
  muted: 'bg-inkMuted',
  accent: 'bg-accent',
  proof: 'bg-proof',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-inkMuted',
  blue: 'bg-accent',
  lavender: 'bg-accent',
  cyan: 'bg-accent',
  success: 'bg-proof',
  error: 'bg-danger',
  obsidian: 'bg-accent',
  lime: 'bg-accent',
};

/**
 * Semantic Badge pill reserving `--color-proof` strictly for verified/proof states.
 */
export function Badge({ tone = 'default', dot = false, children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-tokenFull border px-2.5 py-0.5 text-xs font-medium tracking-[-0.01em] tabular-nums ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {dot ? (
        <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} aria-hidden="true" />
      ) : null}
      {children}
    </span>
  );
}

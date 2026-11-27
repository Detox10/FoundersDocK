import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'blue' | 'lavender' | 'cyan' | 'success' | 'warning' | 'error';

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100/90 text-slate-700 border-slate-200/80',
  blue: 'bg-sky-50 text-sky-800 border-sky-200/80',
  lavender: 'bg-violet-50 text-violet-700 border-violet-200/80',
  cyan: 'bg-cyan-50 text-cyan-800 border-cyan-200/80',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  warning: 'bg-amber-50 text-amber-800 border-amber-200/80',
  error: 'bg-red-50 text-red-800 border-red-200/80',
};

/**
 * Accessible semantic pill Badge with crisp hairline border.
 */
export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-[-0.01em] tabular-nums backdrop-blur-sm ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

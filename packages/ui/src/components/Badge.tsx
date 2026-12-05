import type { ReactNode } from 'react';

export type BadgeTone =
  | 'neutral'
  | 'blue'
  | 'lavender'
  | 'cyan'
  | 'success'
  | 'warning'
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
  neutral: 'bg-[#EEF0F4] text-[#111318] border-[#E2E5EB]',
  blue: 'bg-[#DFF2FF] text-[#111318] border-[#BBE0FA]',
  lavender: 'bg-[#EAE4FF] text-[#111318] border-[#D4C7FA]',
  cyan: 'bg-cyan-50 text-[#111318] border-cyan-200/80',
  success: 'bg-emerald-50 text-emerald-900 border-emerald-200/80',
  warning: 'bg-[#FEF0D7] text-[#111318] border-[#F4D9A6]',
  error: 'bg-red-50 text-red-900 border-red-200/80',
  obsidian: 'bg-[#111318] text-white border-[#1B1F27]',
  lime: 'bg-[#C8F352] text-[#111318] border-[#B6E13D]',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[#4B5563]',
  blue: 'bg-sky-600',
  lavender: 'bg-violet-600',
  cyan: 'bg-cyan-600',
  success: 'bg-emerald-600',
  warning: 'bg-amber-600',
  error: 'bg-red-600',
  obsidian: 'bg-[#C8F352]',
  lime: 'bg-[#111318]',
};

/**
 * High-contrast Bento pill Badge with optional status indicator dot.
 */
export function Badge({ tone = 'neutral', dot = false, children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-[-0.01em] tabular-nums ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {dot ? (
        <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} aria-hidden="true" />
      ) : null}
      {children}
    </span>
  );
}

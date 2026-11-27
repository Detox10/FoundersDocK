import type { HTMLAttributes, ReactNode } from 'react';

export type CardTone = 'default' | 'subtle' | 'accent' | 'glass';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  children: ReactNode;
}

const TONE_CLASSES: Record<CardTone, string> = {
  default:
    'border border-slate-200/75 bg-white/90 backdrop-blur-sm shadow-[0_1px_3px_rgba(15,23,42,0.04)]',
  subtle:
    'border border-slate-200/70 bg-slate-50/75 backdrop-blur-sm',
  accent:
    'border border-sky-200/70 bg-gradient-to-br from-white/95 via-sky-50/50 to-violet-50/40 backdrop-blur-md shadow-[0_6px_24px_rgba(2,132,199,0.07)]',
  glass:
    'border border-white/75 bg-white/80 ring-1 ring-slate-900/[0.05] backdrop-blur-xl shadow-[0_8px_30px_rgba(15,23,42,0.06)]',
};

/**
 * Clean architectural Card container with Apple-inspired glassmorphic depth.
 */
export function Card({ tone = 'default', className = '', children, ...props }: CardProps) {
  return (
    <div
      className={`rounded-2xl p-5 ${TONE_CLASSES[tone]} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

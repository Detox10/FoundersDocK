import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-sky-600 to-blue-600 text-white shadow-sm shadow-blue-600/15 hover:from-sky-500 hover:to-blue-600 focus-visible:ring-sky-600',
  secondary:
    'bg-slate-100/90 text-slate-900 hover:bg-slate-200/80 focus-visible:ring-slate-500',
  outline:
    'border border-slate-200/90 bg-white text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-slate-50 hover:border-slate-300 focus-visible:ring-sky-600',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 focus-visible:ring-slate-500',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] min-w-[36px] px-3 py-1.5 text-xs',
  md: 'min-h-[38px] min-w-[36px] px-4 py-2 text-sm',
  lg: 'min-h-[44px] min-w-[44px] px-5 py-2.5 text-sm',
};

/**
 * Accessible shared Button primitive with calibrated tactile feedback.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium tracking-[-0.01em] transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

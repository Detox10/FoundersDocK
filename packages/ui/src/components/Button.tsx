import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'accent' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#111318] text-white shadow-sm shadow-black/10 hover:bg-[#232732] focus-visible:ring-[#111318]',
  secondary:
    'border border-[#E2E5EB] bg-white text-[#111318] shadow-[0_1px_2px_rgba(17,19,24,0.04)] hover:bg-[#F5F6F8] focus-visible:ring-[#111318]',
  outline:
    'border border-[#E2E5EB] bg-white text-[#111318] shadow-[0_1px_2px_rgba(17,19,24,0.04)] hover:bg-[#F5F6F8] hover:border-[#CFD4DC] focus-visible:ring-[#111318]',
  ghost:
    'bg-transparent text-[#4B5563] hover:bg-[#ECEFF4] hover:text-[#111318] focus-visible:ring-[#111318]',
  accent:
    'bg-[#C8F352] text-[#111318] font-semibold shadow-sm hover:bg-[#B8E63E] focus-visible:ring-[#111318]',
  danger:
    'bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:ring-red-600',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] min-w-[38px] px-3.5 py-1.5 text-xs',
  md: 'min-h-[40px] min-w-[38px] px-4 py-2 text-sm',
  lg: 'min-h-[44px] min-w-[44px] px-6 py-2.5 text-sm',
};

/**
 * Accessible Modern Bento pill Button primitive with tactile press feedback.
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
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[-0.01em] transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

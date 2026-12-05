import type { HTMLAttributes, ReactNode } from 'react';

export type CardTone =
  | 'default'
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
  children: ReactNode;
}

const TONE_CLASSES: Record<CardTone, string> = {
  default:
    'border border-[#E6E8EC] bg-white text-[#111318] shadow-[0_2px_12px_rgba(17,19,24,0.03)]',
  subtle:
    'border border-[#E5E7EB] bg-[#EEF0F4]/80 text-[#111318]',
  accent:
    'border border-[#DCE4B8] bg-gradient-to-br from-white via-[#F9FCEB] to-[#EEF2FF]/60 text-[#111318] shadow-[0_6px_24px_rgba(17,19,24,0.05)]',
  glass:
    'border border-white/80 bg-white/85 text-[#111318] ring-1 ring-[#111318]/[0.05] backdrop-blur-xl shadow-[0_8px_30px_rgba(17,19,24,0.06)]',
  obsidian:
    'border border-[#1B1F27] bg-[#111318] text-white shadow-[0_12px_32px_rgba(17,19,24,0.18)]',
  lime:
    'border border-[#B6E13D] bg-[#C8F352] text-[#111318] shadow-[0_4px_16px_rgba(17,19,24,0.05)]',
  lavender:
    'border border-[#D8CEFA] bg-[#EAE4FF] text-[#111318]',
  sky:
    'border border-[#C5E4FA] bg-[#DFF2FF] text-[#111318]',
  blush:
    'border border-[#F9D0DE] bg-[#FDE7EF] text-[#111318]',
  sand:
    'border border-[#F5DFB5] bg-[#FEF0D7] text-[#111318]',
};

/**
 * Modern Bento Card container supporting pure-white, dark obsidian, lime, and pastel surface tints.
 */
export function Card({ tone = 'default', className = '', children, ...props }: CardProps) {
  return (
    <div
      className={`rounded-[24px] p-5 ${TONE_CLASSES[tone]} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

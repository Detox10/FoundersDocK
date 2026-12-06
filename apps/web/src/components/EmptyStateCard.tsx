import type { ReactNode } from 'react';
import { Card } from '@innovanta/ui';

export interface EmptyStateCardProps {
  title: string;
  description: string;
  action: ReactNode;
  variant?: 'sprint' | 'discover' | 'workspace' | 'ranks';
}

function GeometricEmptyMark({ variant }: { variant: EmptyStateCardProps['variant'] }) {
  return (
    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#111318] shadow-sm">
      <svg
        viewBox="0 0 32 32"
        width="26"
        height="26"
        fill="none"
        aria-hidden="true"
        shapeRendering="geometricPrecision"
      >
        {variant === 'ranks' ? (
          <>
            <rect x="4" y="18" width="6" height="10" rx="2" fill="#FFFFFF" fillOpacity="0.85" />
            <rect x="13" y="8" width="6" height="20" rx="2" fill="#C8F352" />
            <rect x="22" y="13" width="6" height="15" rx="2" fill="#FFFFFF" fillOpacity="0.6" />
          </>
        ) : variant === 'workspace' ? (
          <>
            <rect x="5" y="6" width="10" height="10" rx="2.5" fill="#C8F352" />
            <rect x="17" y="6" width="10" height="10" rx="2.5" stroke="#FFFFFF" strokeWidth="2" />
            <rect x="5" y="18" width="22" height="8" rx="2.5" fill="#FFFFFF" fillOpacity="0.9" />
          </>
        ) : variant === 'discover' ? (
          <>
            <circle cx="15" cy="15" r="8" stroke="#C8F352" strokeWidth="2.5" />
            <circle cx="15" cy="15" r="3" fill="#FFFFFF" />
            <path d="M21 21L26 26" stroke="#C8F352" strokeWidth="2.5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path
              d="M12 6H20M14 6V12L7.5 23.5C6.8 24.8 7.7 26.5 9.2 26.5H22.8C24.3 26.5 25.2 24.8 24.5 23.5L18 12V6"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M9.5 20.5H22.5" stroke="#C8F352" strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
      </svg>
    </span>
  );
}

/**
 * Clean single-accent empty state card with geometric SVG mark, 1-sentence guidance, and 1 CTA.
 */
export function EmptyStateCard({
  title,
  description,
  action,
  variant = 'discover',
}: EmptyStateCardProps) {
  return (
    <Card
      role="status"
      aria-live="polite"
      className="flex flex-col items-start justify-between gap-4 border border-[#E5E7EB] bg-white p-6 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-4">
        <GeometricEmptyMark variant={variant} />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#111318]">{title}</h2>
          <p className="max-w-xl text-sm leading-relaxed text-[#525866]">{description}</p>
        </div>
      </div>
      <div className="shrink-0">{action}</div>
    </Card>
  );
}

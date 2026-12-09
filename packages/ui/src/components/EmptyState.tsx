import type { ReactNode } from 'react';
import { Card } from './Card';

export type EmptyStateVariant =
  | 'default'
  | 'sprint'
  | 'discover'
  | 'workspace'
  | 'ranks'
  | 'messages';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
  variant?: EmptyStateVariant;
  className?: string;
}

function DefaultGeometricMark({ variant }: { variant: EmptyStateVariant }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="24"
      height="24"
      fill="none"
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {variant === 'ranks' ? (
        <>
          <rect x="4" y="18" width="6" height="10" rx="2" fill="currentColor" fillOpacity="0.45" />
          <rect x="13" y="8" width="6" height="20" rx="2" fill="var(--color-accent)" />
          <rect x="22" y="13" width="6" height="15" rx="2" fill="currentColor" fillOpacity="0.28" />
        </>
      ) : variant === 'workspace' ? (
        <>
          <rect x="5" y="6" width="10" height="10" rx="2.5" fill="var(--color-accent)" />
          <rect
            x="17"
            y="6"
            width="10"
            height="10"
            rx="2.5"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="2"
          />
          <rect x="5" y="18" width="22" height="8" rx="2.5" fill="currentColor" fillOpacity="0.25" />
        </>
      ) : variant === 'discover' ? (
        <>
          <circle cx="15" cy="15" r="8" stroke="var(--color-accent)" strokeWidth="2.5" />
          <circle cx="15" cy="15" r="3" fill="currentColor" fillOpacity="0.75" />
          <path d="M21 21L26 26" stroke="var(--color-accent)" strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path
            d="M12 6H20M14 6V12L7.5 23.5C6.8 24.8 7.7 26.5 9.2 26.5H22.8C24.3 26.5 25.2 24.8 24.5 23.5L18 12V6"
            stroke="currentColor"
            strokeOpacity="0.75"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 20.5H22.5"
            stroke="var(--color-accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

/**
 * Designed EmptyState with geometric token-styled icon container, clear title,
 * 1-sentence guidance, and a single optional CTA slot.
 */
export function EmptyState({
  title,
  description,
  action,
  icon,
  variant = 'default',
  className = '',
}: EmptyStateProps) {
  return (
    <Card
      role="status"
      aria-live="polite"
      className={`flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center ${className}`.trim()}
    >
      <div className="flex items-start gap-4">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-tokenLg border border-border bg-surfaceRaised text-ink">
          {icon ?? <DefaultGeometricMark variant={variant} />}
        </span>
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>
          <p className="max-w-xl text-sm leading-relaxed text-inkMuted">{description}</p>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </Card>
  );
}

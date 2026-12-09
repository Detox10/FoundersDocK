import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description: string;
  badge?: ReactNode;
  actions?: ReactNode;
}

/**
 * Architectural PageHeader with clear hierarchy, inline subtitle, and token-bordered actions.
 */
export function PageHeader({ title, description, badge, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px] sm:leading-tight">
          {title}
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-inkMuted">{description}</p>
      </div>
      {badge || actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
          {badge}
        </div>
      ) : null}
    </div>
  );
}

export interface FilterToolbarProps {
  children: ReactNode;
  className?: string;
}

/**
 * Token-styled toolbar container for segmented pills, filters, and search inputs.
 */
export function FilterToolbar({ children, className = '' }: FilterToolbarProps) {
  return (
    <div
      className={`flex flex-col gap-3 rounded-tokenLg border border-border bg-surface p-3 shadow-tokenCard sm:flex-row sm:items-center sm:justify-between ${className}`.trim()}
    >
      {children}
    </div>
  );
}

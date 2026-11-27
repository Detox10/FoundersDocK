import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description: string;
  badge?: ReactNode;
  actions?: ReactNode;
}

/**
 * Consistent architectural page header with balanced title, subtitle, and right-aligned controls.
 */
export function PageHeader({ title, description, badge, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 border-b border-slate-200/75 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      </div>
      {(badge || actions) ? (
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
 * Frosted glass toolbar container for symmetric filter pills, tabs, and search controls.
 */
export function FilterToolbar({ children, className = '' }: FilterToolbarProps) {
  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-slate-200/75 bg-white/75 p-3 backdrop-blur-md shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between ${className}`.trim()}
    >
      {children}
    </div>
  );
}

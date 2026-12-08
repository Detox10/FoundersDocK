import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  description: string;
  badge?: ReactNode;
  actions?: ReactNode;
}

/**
 * Editorial Bento page header with crisp bold title, inline subtitle, and pill actions.
 */
export function PageHeader({ title, description, badge, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 border-b border-zinc-200/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-[#111318] sm:text-[28px] sm:leading-tight">
          {title}
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-[#4B5563]">{description}</p>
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
 * Crisp Bento toolbar container for segmented pills, filters, and search inputs.
 */
export function FilterToolbar({ children, className = '' }: FilterToolbarProps) {
  return (
    <div
      className={`flex flex-col gap-3 rounded-[20px] border border-[#E6E8EC] bg-white/95 p-3 backdrop-blur-md shadow-[0_2px_10px_rgba(17,19,24,0.03)] sm:flex-row sm:items-center sm:justify-between ${className}`.trim()}
    >
      {children}
    </div>
  );
}

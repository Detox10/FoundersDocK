import { AlertCircle, CheckCircle2, Inbox, Info, Loader2, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from './Card';

export type ViewStateKind = 'loading' | 'empty' | 'error' | 'success' | 'permission-denied' | 'info';

export interface StateNoticeProps {
  kind: ViewStateKind;
  title: string;
  description: string;
  action?: ReactNode;
}

const STATE_CONFIG: Record<ViewStateKind, { icon: typeof Inbox; iconClass: string; role: 'status' | 'alert' }> = {
  loading: { icon: Loader2, iconClass: 'text-accentText animate-spin motion-reduce:animate-none', role: 'status' },
  empty: { icon: Inbox, iconClass: 'text-inkMuted', role: 'status' },
  error: { icon: AlertCircle, iconClass: 'text-dangerText', role: 'alert' },
  success: { icon: CheckCircle2, iconClass: 'text-proofText', role: 'status' },
  'permission-denied': { icon: ShieldAlert, iconClass: 'text-warning', role: 'alert' },
  info: { icon: Info, iconClass: 'text-accentText', role: 'status' },
};

/**
 * Standardized loading, empty, error, success, and permission-denied state component.
 */
export function StateNotice({ kind, title, description, action }: StateNoticeProps) {
  const { icon: Icon, iconClass, role } = STATE_CONFIG[kind];
  return (
    <Card tone="subtle" role={role} aria-live={role === 'alert' ? 'assertive' : 'polite'}>
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconClass}`} aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-ink">{title}</h2>
            <p className="mt-1 text-sm text-inkMuted">{description}</p>
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </Card>
  );
}

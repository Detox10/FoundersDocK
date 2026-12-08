import type { ReactNode } from 'react';
import { EmptyState, type EmptyStateVariant } from '@innovanta/ui';

export interface EmptyStateCardProps {
  title: string;
  description: string;
  action: ReactNode;
  variant?: Extract<EmptyStateVariant, 'sprint' | 'discover' | 'workspace' | 'ranks'>;
}

/**
 * App-level EmptyStateCard delegating to the single `@innovanta/ui` EmptyState primitive.
 */
export function EmptyStateCard({
  title,
  description,
  action,
  variant = 'discover',
}: EmptyStateCardProps) {
  return (
    <EmptyState
      title={title}
      description={description}
      action={action}
      variant={variant}
    />
  );
}

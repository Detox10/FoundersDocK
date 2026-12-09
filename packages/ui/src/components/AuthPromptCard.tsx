import { LockKeyhole } from 'lucide-react';
import { Button } from './Button';
import { Card } from './Card';

export interface AuthPromptCardProps {
  title?: string;
  description?: string;
  ctaHref?: string;
  ctaLabel?: string;
}

/**
 * Frosted token card shown when a protected view requires authentication.
 */
export function AuthPromptCard({
  title = 'Sign in to continue',
  description = 'Create an account or sign in to access this workspace and your live data.',
  ctaHref = '/auth',
  ctaLabel = 'Go to Sign In',
}: AuthPromptCardProps) {
  return (
    <Card tone="glass" role="status" aria-live="polite" className="mx-auto max-w-xl p-6 sm:p-8">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-tokenLg border border-accent/25 bg-accentSoft text-accentText">
            <LockKeyhole className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>
            <p className="mt-1 text-sm text-inkMuted">{description}</p>
          </div>
        </div>
        <a href={ctaHref} className="shrink-0">
          <Button size="md">{ctaLabel}</Button>
        </a>
      </div>
    </Card>
  );
}

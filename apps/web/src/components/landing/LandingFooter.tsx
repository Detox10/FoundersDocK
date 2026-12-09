'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Button, Card } from '@innovanta/ui';

/**
 * Closing high-impact CTA card and clean tokenized footer links.
 */
export function LandingFooter() {
  return (
    <div className="space-y-6 pt-2">
      <Card
        tone="default"
        className="relative overflow-hidden border-borderStrong p-6 shadow-tokenGlass sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(520px circle at 85% 0%, var(--color-accent-glow), transparent 65%)',
          }}
        />
        <div className="relative z-10 flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <h2 className="font-serif text-3xl leading-tight tracking-tight text-ink sm:text-[40px]">
              Ready to turn user testing into verifiable proof?
            </h2>
            <p className="text-sm leading-relaxed text-inkMuted sm:text-base">
              Launch a sprint for your product in minutes or invite your entire hackathon batch to
              validate together.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link href="/validate">
              <Button size="lg" variant="primary" magnetic>
                <span>Start Validating</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <Link
              href="/cohorts"
              className="inline-flex min-h-[44px] items-center rounded-tokenFull border border-border bg-surfaceRaised px-4 text-sm font-medium text-ink transition-colors duration-fast ease-expo hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Launch a Cohort
            </Link>
          </div>
        </div>
      </Card>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-inkMuted">
        <span className="font-medium text-ink">FoundersDocK · Build. Validate. Prove.</span>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
          <Link href="/validate" className="transition-colors hover:text-ink hover:underline">
            Validation Lab
          </Link>
          <Link href="/discover" className="transition-colors hover:text-ink hover:underline">
            Discover
          </Link>
          <Link href="/leaderboard" className="transition-colors hover:text-ink hover:underline">
            Leaderboard
          </Link>
          <Link href="/cohorts" className="font-medium text-ink transition-colors hover:underline">
            Cohorts &amp; Hackathons
          </Link>
          <Link href="/auth" className="transition-colors hover:text-ink hover:underline">
            Account
          </Link>
        </nav>
      </footer>
    </div>
  );
}

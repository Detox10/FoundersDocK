'use client';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Badge, Button } from '@innovanta/ui';
import { HeroProofPreview } from './HeroProofPreview';
import { useSurfacePointerEffects } from './useSurfacePointerEffects';

/**
 * Hero section featuring soft radial indigo wash, rAF cursor-illuminated dotted grid,
 * Instrument Serif display heading, and above-the-fold magnetic CTA paired with
 * interactive proof preview. Zero hydration opacity gating ensures instant LCP.
 */
export function LandingHero() {
  const { ref, onPointerMove, onPointerLeave } = useSurfacePointerEffects<HTMLElement>({
    enableTilt: false,
    enableSpotlight: true,
  });

  return (
    <section
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      aria-label="Hero overview"
      className="relative overflow-hidden rounded-tokenLg border border-border bg-surface p-5 shadow-tokenGlass sm:p-8 lg:p-10"
    >
      {/* Subtle radial indigo glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(640px circle at 22% -10%, var(--color-accent-glow), transparent 62%)',
        }}
      />

      {/* Base muted dotted grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage: 'radial-gradient(var(--color-border-strong) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      />

      {/* rAF cursor-following spotlight illuminating dotted grid beneath pointer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-base ease-expo motion-reduce:hidden"
        style={{
          opacity: 'var(--spot-opacity, 0)',
          backgroundImage: 'radial-gradient(var(--color-accent) 1.35px, transparent 1.35px)',
          backgroundSize: '22px 22px',
          WebkitMaskImage:
            'radial-gradient(240px circle at var(--spot-x, 50%) var(--spot-y, 50%), black 0%, transparent 74%)',
          maskImage:
            'radial-gradient(240px circle at var(--spot-x, 50%) var(--spot-y, 50%), black 0%, transparent 74%)',
        }}
      />

      {/* Subtle secondary depth wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(420px circle at 88% 92%, var(--color-accent-soft), transparent 65%)',
        }}
      />

      <div className="relative z-10 grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-8">
        <div className="flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone="accent" dot>
                Build · Validate · Prove
              </Badge>
              <span className="font-mono text-xs text-inkMuted">
                Launch → Get Tested → Build Proof
              </span>
            </div>

            <h1 className="font-serif text-[40px] leading-[1.04] tracking-tight text-ink sm:text-[54px] lg:text-[62px]">
              Build something that matters.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-inkMuted sm:text-lg">
              Get real people to test your idea, fix what&apos;s broken, and share verified proof —
              no coding jargon required.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/validate">
              <Button size="lg" variant="primary" magnetic>
                <span>Start Validating</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
            <Link href="/discover">
              <Button size="lg" variant="secondary">
                Explore Builders
              </Button>
            </Link>
          </div>
        </div>

        <div>
          <HeroProofPreview />
        </div>
      </div>
    </section>
  );
}

'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Badge, Button, MOTION_CURVE, MOTION_DURATIONS, MOTION_STAGGER } from '@innovanta/ui';
import { HeroProofPreview } from './HeroProofPreview';
import { useSurfacePointerEffects } from './useSurfacePointerEffects';

const GRAIN_SVG_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

/**
 * Hero section featuring soft radial indigo wash, inline grain texture,
 * rAF cursor-illuminated dotted grid, Instrument Serif display heading,
 * and above-the-fold magnetic CTA paired with interactive proof preview.
 */
export function LandingHero() {
  const prefersReduced = useReducedMotion();
  const { ref, onPointerMove, onPointerLeave } = useSurfacePointerEffects<HTMLElement>({
    enableTilt: false,
    enableSpotlight: true,
  });

  const revealVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: prefersReduced ? 0 : MOTION_STAGGER,
      },
    },
  };

  const itemVariants = prefersReduced
    ? undefined
    : {
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: MOTION_DURATIONS.hero, ease: MOTION_CURVE },
        },
      };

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

      {/* Lightweight inline SVG grain texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.035]"
        style={{ backgroundImage: GRAIN_SVG_DATA_URI }}
      />

      <div className="relative z-10 grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-8">
        <motion.div
          initial={prefersReduced ? false : 'hidden'}
          animate="visible"
          variants={revealVariants}
          className="flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <motion.div variants={itemVariants} className="flex flex-wrap items-center gap-2.5">
              <Badge tone="accent" dot>
                Build · Validate · Prove
              </Badge>
              <span className="font-mono text-xs text-inkMuted">
                Launch → Get Tested → Build Proof
              </span>
            </motion.div>

            <motion.h1
              variants={itemVariants}
              className="font-serif text-[40px] leading-[1.04] tracking-tight text-ink sm:text-[54px] lg:text-[62px]"
            >
              Build something that matters.
            </motion.h1>

            <motion.p
              variants={itemVariants}
              className="max-w-xl text-base leading-relaxed text-inkMuted sm:text-lg"
            >
              Get real people to test your idea, fix what&apos;s broken, and share verified proof —
              no coding jargon required.
            </motion.p>
          </div>

          <motion.div variants={itemVariants} className="flex flex-wrap items-center gap-3 pt-1">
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
          </motion.div>
        </motion.div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: MOTION_DURATIONS.slow, ease: MOTION_CURVE, delay: 0.12 }
          }
        >
          <HeroProofPreview />
        </motion.div>
      </div>
    </section>
  );
}

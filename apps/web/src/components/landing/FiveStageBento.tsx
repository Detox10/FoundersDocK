'use client';

import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowUpRight,
  Compass,
  FlaskConical,
  FolderKanban,
  Lightbulb,
  Rocket,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import type { JourneyStage } from '@innovanta/types';
import { useSurfacePointerEffects } from './useSurfacePointerEffects';

interface StageItem {
  stage: JourneyStage;
  title: string;
  summary: string;
  href: string;
  icon: typeof Lightbulb;
  isGrow?: boolean;
}

const STAGES: ReadonlyArray<StageItem> = [
  {
    stage: 'IDEA',
    title: 'Capture Ideas',
    summary: 'Publish problem statements and spark candid peer critique.',
    href: '/feed',
    icon: Lightbulb,
  },
  {
    stage: 'CONNECT',
    title: 'Find Builders',
    summary: 'Discover teammates matched by real skills and location.',
    href: '/discover',
    icon: Users,
  },
  {
    stage: 'BUILD',
    title: 'Ship in Workspaces',
    summary: 'Track structured tasks, milestones, and team momentum.',
    href: '/workspace',
    icon: FolderKanban,
  },
  {
    stage: 'LAUNCH',
    title: 'Show Impact',
    summary: 'Publish shipped outcomes with verifiable repository links.',
    href: '/showcase',
    icon: Rocket,
  },
  {
    stage: 'GROW',
    title: 'Prove Reputation',
    summary: 'Build a public Proof-of-Impact profile backed by tested fixes.',
    href: '/profile',
    icon: Compass,
    isGrow: true,
  },
];

function StageBentoCard({ item }: { item: StageItem }) {
  const Icon = item.icon;
  const { ref, onPointerMove, onPointerLeave } = useSurfacePointerEffects<HTMLAnchorElement>({
    maxTiltDeg: 4.5,
    enableTilt: true,
    enableSpotlight: true,
  });

  return (
    <Link
      ref={ref}
      href={item.href}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="group relative flex h-full flex-col justify-between gap-4 overflow-hidden rounded-tokenLg border border-border bg-surface p-5 text-ink shadow-tokenCard transition-all duration-base ease-expo hover:border-accent/50 hover:shadow-tokenLift [transform:perspective(850px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-base ease-expo motion-reduce:hidden"
        style={{
          opacity: 'var(--spot-opacity, 0)',
          background:
            'radial-gradient(220px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--color-accent-soft), transparent 72%)',
        }}
      />

      <div className="relative z-10 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex h-9 w-9 items-center justify-center rounded-tokenMd border ${
              item.isGrow
                ? 'border-proof/35 bg-proofSoft text-proofText'
                : 'border-border bg-surfaceRaised text-accentText'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-tokenFull border border-border bg-surfaceRaised text-inkMuted transition-transform duration-fast ease-expo group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:border-accent/40 group-hover:text-ink motion-reduce:transform-none">
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>

        <div>
          <p className="font-mono text-[11px] font-semibold tracking-wider text-accentText uppercase">
            {item.stage}
          </p>
          <h3 className="mt-1 text-base font-semibold tracking-tight text-ink">{item.title}</h3>
        </div>
      </div>

      <p className="relative z-10 text-sm leading-relaxed text-inkMuted">{item.summary}</p>
    </Link>
  );
}

/**
 * Five-Stage Ecosystem Bento Grid with scroll-linked progress track & glowing dot
 * and per-card rAF spotlight + subtle <= 4.5deg 3D tilt.
 */
export function FiveStageBento() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 85%', 'end 40%'],
  });

  const trackWidth = useTransform(scrollYProgress, [0, 1], ['8%', '100%']);
  const dotLeft = useTransform(scrollYProgress, [0, 1], ['4%', '98%']);

  return (
    <section
      ref={sectionRef}
      aria-label="Product journey"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-accentText" aria-hidden="true" />
          <h2 className="text-xl font-semibold tracking-tight text-ink">
            Five-Stage Ecosystem
          </h2>
        </div>
        <span className="font-mono text-xs font-medium text-inkMuted">
          IDEA → CONNECT → BUILD → LAUNCH → GROW
        </span>
      </div>

      {/* Scroll-Linked Stage Progress Track with Glowing Dot */}
      <div
        aria-hidden="true"
        className="rounded-tokenLg border border-border bg-surface px-4 py-3 shadow-tokenCard"
      >
        <div className="relative flex items-center justify-between gap-2 pb-3">
          {STAGES.map((s) => (
            <span
              key={s.stage}
              className="font-mono text-[10px] font-semibold tracking-wider text-inkMuted uppercase sm:text-[11px]"
            >
              {s.stage}
            </span>
          ))}
        </div>

        <div className="relative h-1.5 w-full rounded-tokenFull bg-surfaceRaised">
          <motion.div
            className="absolute inset-y-0 left-0 rounded-tokenFull bg-accent"
            style={{ width: prefersReduced ? '100%' : trackWidth }}
          />
          <motion.span
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-tokenFull bg-accent ring-4 ring-accent/25 shadow-tokenLift"
            style={{ left: prefersReduced ? '98%' : dotLeft }}
          />
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {STAGES.map((item) => (
          <StageBentoCard key={item.stage} item={item} />
        ))}
      </div>
    </section>
  );
}

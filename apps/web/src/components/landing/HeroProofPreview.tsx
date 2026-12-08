'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, ShieldCheck, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Badge, Card, MOTION_SPRING, ProgressRing, Tabs } from '@innovanta/ui';
import { useSurfacePointerEffects } from './useSurfacePointerEffects';

type PreviewStageId = 'found' | 'fixed' | 'verified';

interface PreviewStage {
  id: PreviewStageId;
  tabLabel: string;
  stepNum: string;
  score: number;
  bandLabel: string;
  headline: string;
  detail: string;
  rewardText: string;
  progressPercent: number;
}

const PREVIEW_STAGES: ReadonlyArray<PreviewStage> = [
  {
    id: 'found',
    tabLabel: '1. Found',
    stepNum: 'Step 1 / 3',
    score: 42,
    bandLabel: 'Needs Testing',
    headline: 'Checkout button clipped on 360px mobile',
    detail: 'Independent tester logged reproducible steps with viewport evidence.',
    rewardText: '+10 Rep queued for helpful finding',
    progressPercent: 33,
  },
  {
    id: 'fixed',
    tabLabel: '2. Fixed',
    stepNum: 'Step 2 / 3',
    score: 68,
    bandLabel: 'Improving',
    headline: 'Founder shipped responsive layout fix v1.2',
    detail: 'Fix linked directly to the finding; awaiting independent retest confirmation.',
    rewardText: 'Retest prompt sent to verifier',
    progressPercent: 66,
  },
  {
    id: 'verified',
    tabLabel: '3. Verified',
    stepNum: 'Step 3 / 3',
    score: 91,
    bandLabel: 'Launch Ready',
    headline: 'Outside tester confirmed fix · Proof Seal active',
    detail: 'Server-enforced Proof-of-Impact verified with cryptographic fingerprint.',
    rewardText: 'FDK-9A4C-E17B-30F2 · Verified Proof',
    progressPercent: 100,
  },
];

/**
 * Interactive 3-step Proof Preview widget beside the Hero using CSS variable tokens only.
 */
export function HeroProofPreview() {
  const [activeId, setActiveId] = useState<PreviewStageId>('found');
  const prefersReduced = useReducedMotion();
  const { ref, onPointerMove, onPointerLeave } = useSurfacePointerEffects<HTMLDivElement>({
    maxTiltDeg: 4,
    enableTilt: true,
    enableSpotlight: true,
  });

  const active = PREVIEW_STAGES.find((s) => s.id === activeId) ?? PREVIEW_STAGES[0]!;
  const isVerified = active.id === 'verified';
  const StageIcon = isVerified ? CheckCircle2 : active.id === 'fixed' ? Wrench : AlertCircle;

  return (
    <div
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="transition-transform duration-base ease-expo [transform:perspective(950px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] motion-reduce:transform-none"
    >
      <Card
        tone="glass"
        className="relative overflow-hidden border-borderStrong p-4 shadow-tokenGlass sm:p-5"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-base ease-expo motion-reduce:hidden"
          style={{
            opacity: 'var(--spot-opacity, 0)',
            background:
              'radial-gradient(260px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--color-accent-soft), transparent 72%)',
          }}
        />

        <div className="relative z-10 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={`h-4 w-4 ${isVerified ? 'text-proofText' : 'text-accentText'}`}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold tracking-wide text-ink uppercase">
                Interactive Proof Preview
              </span>
            </div>
            <Badge tone={isVerified ? 'proof' : 'accent'} dot>
              {active.bandLabel}
            </Badge>
          </div>

          <Tabs
            tabs={PREVIEW_STAGES.map((s) => ({ id: s.id, label: s.tabLabel }))}
            activeId={active.id}
            onChange={setActiveId}
            layoutId="hero-proof-preview-tabs"
            ariaLabel="Validation workflow preview stages"
            className="grid w-full grid-cols-3 [&>button]:justify-center [&>button]:px-2 [&>button]:text-[11px] sm:[&>button]:px-3 sm:[&>button]:text-xs"
          />

          <div className="flex items-center gap-4 rounded-tokenLg border border-border bg-surface p-3.5">
            <ProgressRing
              value={active.score}
              max={100}
              size={78}
              strokeWidth={7}
              tone={isVerified ? 'proof' : 'accent'}
              label="Readiness Score"
              sublabel="/ 100"
            />

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <StageIcon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isVerified ? 'text-proofText' : 'text-accentText'
                  }`}
                  aria-hidden="true"
                />
                <span className={isVerified ? 'text-proofText' : 'text-accentText'}>
                  {active.stepNum}
                </span>
              </div>
              <h2 className="text-sm font-semibold leading-snug text-ink">{active.headline}</h2>
              <p className="text-xs leading-relaxed text-inkMuted">{active.detail}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-tokenFull bg-surfaceRaised">
              <motion.div
                initial={false}
                animate={{ width: `${active.progressPercent}%` }}
                transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
                className={`h-full rounded-tokenFull ${
                  isVerified ? 'bg-proof' : 'bg-accent'
                }`}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span
                className={`font-mono font-medium ${
                  isVerified ? 'text-proofText' : 'text-inkMuted'
                }`}
              >
                {active.rewardText}
              </span>
              <span className="text-inkMuted">Click steps above to preview</span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

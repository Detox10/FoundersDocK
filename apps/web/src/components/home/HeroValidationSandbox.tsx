'use client';

import { useState } from 'react';
import { CheckCircle2, ShieldCheck, Wrench, AlertCircle } from 'lucide-react';
import { Badge } from '@innovanta/ui';
import { AnimatedCounter } from '../motion/AnimatedCounter';
import { LimeBurst } from '../motion/LimeBurst';
import { TiltGlassCard } from '../motion/TiltGlassCard';

type SandboxStageId = 'found' | 'fixed' | 'verified';

interface SandboxStage {
  id: SandboxStageId;
  tabLabel: string;
  stepNum: string;
  score: number;
  bandLabel: string;
  headline: string;
  detail: string;
  rewardText: string;
  ringColor: string;
  progressWidth: string;
}

const SANDBOX_STAGES: ReadonlyArray<SandboxStage> = [
  {
    id: 'found',
    tabLabel: '1. Found',
    stepNum: 'Step 1 / 3',
    score: 42,
    bandLabel: 'Needs Testing',
    headline: 'UPI button clipped on 360px Android',
    detail: 'Independent tester logged reproducible steps with device viewport screenshot.',
    rewardText: '+10 Rep queued for helpful report',
    ringColor: '#FBBF24',
    progressWidth: '33%',
  },
  {
    id: 'fixed',
    tabLabel: '2. Fixed',
    stepNum: 'Step 2 / 3',
    score: 68,
    bandLabel: 'Improving',
    headline: 'Founder shipped responsive fix v1.2',
    detail: 'Fix linked directly to the original finding; awaiting independent retest confirmation.',
    rewardText: 'Retest prompt sent to verifier',
    ringColor: '#FFFFFF',
    progressWidth: '66%',
  },
  {
    id: 'verified',
    tabLabel: '3. Verified',
    stepNum: 'Step 3 / 3',
    score: 91,
    bandLabel: 'Launch Ready',
    headline: 'Outside tester confirmed fix · +5 Rep · Proof Seal active',
    detail: 'Server-enforced Proof-of-Impact verified with HMAC-SHA256 fingerprint.',
    rewardText: 'FDK-9A4C-E17B-30F2 · Live Seal',
    ringColor: '#C8F352',
    progressWidth: '100%',
  },
];

export function HeroValidationSandbox() {
  const [activeId, setActiveId] = useState<SandboxStageId>('found');
  const [burstKey, setBurstKey] = useState(0);

  const active =
    SANDBOX_STAGES.find((stage) => stage.id === activeId) ?? SANDBOX_STAGES[0]!;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (active.score / 100) * circumference;

  function selectStage(id: SandboxStageId) {
    setActiveId(id);
    if (id === 'verified') {
      setBurstKey((prev) => prev + 1);
    }
  }

  const StageIcon =
    active.id === 'verified'
      ? CheckCircle2
      : active.id === 'fixed'
        ? Wrench
        : AlertCircle;

  return (
    <TiltGlassCard
      variant="obsidian"
      maxTilt={6}
      className="fdk-shimmer-border border border-white/15 p-5 sm:p-6"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-wide text-white uppercase">
              Interactive Proof Preview
            </span>
          </div>
          <Badge tone={active.id === 'verified' ? 'lime' : 'neutral'} dot>
            {active.bandLabel}
          </Badge>
        </div>

        {/* Interactive 3-step selector */}
        <div
          role="tablist"
          aria-label="Validation workflow preview stages"
          className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-1"
        >
          {SANDBOX_STAGES.map((stage) => {
            const isSelected = stage.id === active.id;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectStage(stage.id)}
                className={`fdk-btn-tactile min-h-[34px] rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-[#C8F352] text-[#111318] shadow-sm'
                    : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {stage.tabLabel}
              </button>
            );
          })}
        </div>

        {/* Readiness Ring + Live Step Readout */}
        <div className="relative flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <LimeBurst burstKey={burstKey} />
          <div className="relative inline-flex h-24 w-24 shrink-0 items-center justify-center">
            <svg viewBox="0 0 96 96" className="h-24 w-24 -rotate-90" aria-hidden="true">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="9"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke={active.ringColor}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset,stroke] duration-500 ease-out motion-reduce:transition-none"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <AnimatedCounter
                value={active.score}
                className="text-2xl font-bold text-white"
              />
              <span className="text-[10px] font-medium text-zinc-300">/ 100</span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#C8F352]">
              <StageIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{active.stepNum}</span>
            </div>
            <p className="text-sm font-semibold leading-snug text-white">{active.headline}</p>
            <p className="text-xs leading-relaxed text-zinc-300">{active.detail}</p>
          </div>
        </div>

        {/* Animated Loop Flow Rail */}
        <div className="space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              style={{ width: active.progressWidth, transitionTimingFunction: 'var(--ease-spring)' }}
              className="fdk-loop-flow h-full rounded-full transition-[width] duration-500"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-300">
            <span className="font-mono text-[#C8F352]">{active.rewardText}</span>
            <span>Try clicking steps above</span>
          </div>
        </div>
      </div>
    </TiltGlassCard>
  );
}

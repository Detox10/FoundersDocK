'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Award, CheckCircle2, ShieldCheck } from 'lucide-react';
import { MOTION_SPRING, MOTION_STAGGER } from '@innovanta/ui';

interface TrustChip {
  id: string;
  label: string;
  detail: string;
  isProof?: boolean;
  icon: typeof ShieldCheck;
}

const TRUST_CHIPS: ReadonlyArray<TrustChip> = [
  {
    id: 'no-self-testing',
    label: 'No self-testing',
    detail: 'Server-blocked self-votes',
    icon: ShieldCheck,
  },
  {
    id: 'verified-fixes',
    label: 'Verified fixes',
    detail: 'Independent retest proof',
    isProof: true,
    icon: CheckCircle2,
  },
  {
    id: 'rep-rewards',
    label: '+10 / +5 Rep',
    detail: 'Helpful findings & retests',
    icon: Award,
  },
];

/**
 * Three staggered trust indicators reserving `--color-proof` strictly for verified fixes.
 */
export function TrustStrip() {
  const prefersReduced = useReducedMotion();

  return (
    <motion.section
      aria-label="Trust and verification guarantees"
      initial={prefersReduced ? false : 'hidden'}
      whileInView="visible"
      viewport={{ once: true, amount: 0.3 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: prefersReduced ? 0 : MOTION_STAGGER,
          },
        },
      }}
      className="grid gap-3 sm:grid-cols-3"
    >
      {TRUST_CHIPS.map((chip) => {
        const Icon = chip.icon;
        return (
          <motion.div
            key={chip.id}
            variants={
              prefersReduced
                ? undefined
                : {
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0, transition: MOTION_SPRING },
                  }
            }
            className={`flex items-center justify-between gap-3 rounded-tokenLg border px-4 py-3 shadow-tokenCard ${
              chip.isProof
                ? 'border-proof/30 bg-proofSoft/60'
                : 'border-border bg-surface'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-tokenMd border ${
                  chip.isProof
                    ? 'border-proof/35 bg-proofSoft text-proofText'
                    : 'border-border bg-surfaceRaised text-accentText'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-semibold ${
                    chip.isProof ? 'text-proofText' : 'text-ink'
                  }`}
                >
                  {chip.label}
                </p>
                <p className="truncate text-xs text-inkMuted">{chip.detail}</p>
              </div>
            </div>
            {chip.isProof ? (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-tokenFull bg-proof"
              />
            ) : null}
          </motion.div>
        );
      })}
    </motion.section>
  );
}

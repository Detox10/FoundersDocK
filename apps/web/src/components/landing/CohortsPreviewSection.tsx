'use client';

import { motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Layers, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Card, MOTION_SPRING, Tabs } from '@innovanta/ui';

type SampleRoundId = 'round1' | 'retests';

interface SampleCohortEntry {
  id: string;
  team: string;
  project: string;
  findings: number;
  retests: number;
  points: number;
  verified: boolean;
}

const SAMPLE_ROUND_ONE: ReadonlyArray<SampleCohortEntry> = [
  {
    id: 'team-alpha',
    team: 'CampusPay Labs',
    project: 'Split-bill checkout flow',
    findings: 4,
    retests: 0,
    points: 40,
    verified: false,
  },
  {
    id: 'team-beta',
    team: 'HostelGrid',
    project: 'Late-night mess swap',
    findings: 3,
    retests: 0,
    points: 30,
    verified: false,
  },
  {
    id: 'team-gamma',
    team: 'NotePulse',
    project: 'Lecture audio highlights',
    findings: 2,
    retests: 1,
    points: 25,
    verified: true,
  },
  {
    id: 'team-delta',
    team: 'LabSlot',
    project: 'Hardware bench booking',
    findings: 2,
    retests: 0,
    points: 20,
    verified: false,
  },
];

const SAMPLE_AFTER_RETESTS: ReadonlyArray<SampleCohortEntry> = [
  {
    id: 'team-gamma',
    team: 'NotePulse',
    project: 'Lecture audio highlights',
    findings: 4,
    retests: 4,
    points: 60,
    verified: true,
  },
  {
    id: 'team-alpha',
    team: 'CampusPay Labs',
    project: 'Split-bill checkout flow',
    findings: 4,
    retests: 2,
    points: 50,
    verified: true,
  },
  {
    id: 'team-delta',
    team: 'LabSlot',
    project: 'Hardware bench booking',
    findings: 3,
    retests: 3,
    points: 45,
    verified: true,
  },
  {
    id: 'team-beta',
    team: 'HostelGrid',
    project: 'Late-night mess swap',
    findings: 3,
    retests: 1,
    points: 35,
    verified: true,
  },
];

/**
 * Cohorts & Hackathons showcase with animated `[sample data]` leaderboard reordering
 * using Framer Motion `layout` animation.
 */
export function CohortsPreviewSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inView = useInView(sectionRef, { amount: 0.25 });
  const prefersReduced = useReducedMotion();
  const [round, setRound] = useState<SampleRoundId>('round1');
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (prefersReduced || paused || !inView) return;
    const timer = setInterval(() => {
      setRound((prev) => (prev === 'round1' ? 'retests' : 'round1'));
    }, 4000);
    return () => clearInterval(timer);
  }, [inView, paused, prefersReduced]);

  const rows = round === 'round1' ? SAMPLE_ROUND_ONE : SAMPLE_AFTER_RETESTS;

  return (
    <section
      ref={sectionRef}
      aria-label="Cohorts and Hackathons"
      className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr] lg:items-center"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent" dot>
            Cohorts &amp; Hackathons
          </Badge>
          <span className="font-mono text-xs text-inkMuted">E-Cells · Incubators · Demo Days</span>
        </div>

        <h2 className="font-serif text-3xl leading-tight tracking-tight text-ink sm:text-[38px]">
          Run structured validation sprints for your whole batch.
        </h2>

        <p className="text-sm leading-relaxed text-inkMuted sm:text-base">
          Give teams an invite code, pair peer testers across projects automatically, and watch
          live rankings update as verified fixes pass independent retests — with zero manual
          spreadsheets.
        </p>

        <ul className="space-y-2 text-sm text-inkMuted">
          <li className="flex items-center gap-2">
            <Layers className="h-4 w-4 shrink-0 text-accentText" aria-hidden="true" />
            <span>Timed batch testing rounds with anti-self-voting enforcement</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-proofText" aria-hidden="true" />
            <span>Exportable Proof-of-Impact reports for judges and mentors</span>
          </li>
        </ul>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href="/cohorts">
            <Button size="md" variant="primary" magnetic>
              <span>Explore Cohorts</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <Link href="/leaderboard">
            <Button size="md" variant="secondary">
              View Live Ranks
            </Button>
          </Link>
        </div>
      </div>

      <Card
        tone="default"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="space-y-4 border-borderStrong p-5 shadow-tokenGlass"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-ink">Cohort Sprint Standings</span>
            <Badge tone="warning" dot>
              [sample data]
            </Badge>
          </div>

          <button
            type="button"
            onClick={() => {
              setPaused(true);
              setRound((prev) => (prev === 'round1' ? 'retests' : 'round1'));
            }}
            aria-label="Toggle cohort sample round"
            className="inline-flex items-center gap-1.5 rounded-tokenFull border border-border bg-surfaceRaised px-2.5 py-1 text-xs font-medium text-inkMuted transition-colors duration-fast ease-expo hover:border-accent/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Reorder</span>
          </button>
        </div>

        <Tabs
          tabs={[
            { id: 'round1', label: 'Round 1 Findings' },
            { id: 'retests', label: 'After Retests' },
          ]}
          activeId={round}
          onChange={(next) => {
            setPaused(true);
            setRound(next);
          }}
          layoutId="cohorts-sample-round-tabs"
          ariaLabel="Sample cohort standings view"
        />

        <ul className="space-y-2" aria-label="Sample cohort leaderboard">
          {rows.map((entry, idx) => (
            <motion.li
              key={entry.id}
              layout={!prefersReduced}
              transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
              className="flex items-center justify-between gap-3 rounded-tokenMd border border-border bg-surfaceRaised px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-tokenFull font-mono text-xs font-semibold tabular-nums ${
                    idx === 0
                      ? 'bg-accentSolid text-accentFg'
                      : 'border border-border bg-surface text-inkMuted'
                  }`}
                >
                  #{idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-ink">{entry.team}</span>
                    {entry.verified ? (
                      <Badge tone="proof" dot>
                        Verified
                      </Badge>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-inkMuted">{entry.project}</p>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                  {entry.points} Rep
                </p>
                <p className="font-mono text-[11px] text-inkMuted">
                  {entry.findings} findings · {entry.retests} retests
                </p>
              </div>
            </motion.li>
          ))}
        </ul>

        <p className="text-[11px] text-inkMuted">
          Illustrative ranking shift showing how +5 Rep fix retests lift teams who ship fixes early.
        </p>
      </Card>
    </section>
  );
}

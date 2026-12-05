'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, CalendarDays, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import type { ProofOfImpactResponse } from '@innovanta/api-contracts';
import { Button, Card } from '@innovanta/ui';

export interface ProofVisualsProps {
  impact: ProofOfImpactResponse | null;
  extraTimestamps?: ReadonlyArray<string>;
}

const REPUTATION_TIERS = [
  { target: 10, label: 'Verified Starter' },
  { target: 25, label: 'Trusted Validator' },
  { target: 50, label: 'Core Validator' },
  { target: 100, label: 'Lead Validator' },
] as const;

const DAYS_IN_HEATMAP = 84; // 12 weeks * 7 days

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ProofVisuals({ impact, extraTimestamps = [] }: ProofVisualsProps) {
  const prefersReduced = useReducedMotion();

  const totalPoints = impact?.totalReputationPoints ?? 0;
  const verifiedFindings = impact?.verifiedFeedbackCount ?? 0;
  const shippedUpdates = impact?.shippedImprovementsLinkedCount ?? 0;
  const retestsConfirmed = impact?.retestedImprovementsCount ?? 0;

  const tierInfo = useMemo(() => {
    const next = REPUTATION_TIERS.find((t) => totalPoints < t.target);
    if (!next) {
      return {
        currentLabel: 'Lead Validator',
        nextLabel: 'Lead Validator tier unlocked',
        progress: 1,
      };
    }
    const prevIdx = REPUTATION_TIERS.findIndex((t) => t.target === next.target) - 1;
    const currentLabel = prevIdx >= 0 ? (REPUTATION_TIERS[prevIdx]?.label ?? 'Builder') : 'New Validator';
    const remaining = next.target - totalPoints;
    return {
      currentLabel,
      nextLabel: `${remaining} pts to ${next.label}`,
      progress: Math.max(0, Math.min(1, totalPoints / next.target)),
    };
  }, [totalPoints]);

  const heatmap = useMemo(() => {
    const counts = new Map<string, number>();

    const addTimestamp = (iso: string) => {
      const parsed = new Date(iso);
      if (Number.isNaN(parsed.getTime())) return;
      const key = toDayKey(parsed);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    };

    for (const ev of impact?.events ?? []) {
      addTimestamp(ev.createdAt);
    }
    for (const ts of extraTimestamps) {
      addTimestamp(ts);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const cells: Array<{ key: string; label: string; count: number }> = [];
    let totalInWindow = 0;

    for (let offset = DAYS_IN_HEATMAP - 1; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toDayKey(d);
      const count = counts.get(key) ?? 0;
      totalInWindow += count;
      const formatted = d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      cells.push({
        key,
        count,
        label: `${formatted}: ${count} ${count === 1 ? 'verified activity' : 'verified activities'}`,
      });
    }

    const weeks: Array<Array<{ key: string; label: string; count: number }>> = [];
    for (let w = 0; w < 12; w += 1) {
      weeks.push(cells.slice(w * 7, w * 7 + 7));
    }

    return { weeks, totalInWindow };
  }, [impact?.events, extraTimestamps]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      {/* Reputation Progress Ring Card */}
      <Card className="flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-2xl bg-[#111318] text-[#C8F352]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-[#111318]">Reputation Progress</h3>
              <p className="text-[11px] text-[#525866]">{tierInfo.currentLabel}</p>
            </div>
          </div>
          <span className="rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-2.5 py-0.5 text-[11px] font-medium text-[#111318]">
            {tierInfo.nextLabel}
          </span>
        </div>

        <div className="flex items-center gap-5">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#E5E7EB"
                strokeWidth="9"
              />
              <motion.circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke="#111318"
                strokeWidth="9"
                strokeLinecap="round"
                initial={{ pathLength: prefersReduced ? tierInfo.progress : 0 }}
                animate={{ pathLength: tierInfo.progress }}
                transition={prefersReduced ? { duration: 0 } : { duration: 0.38, ease: 'easeOut' }}
              />
              {totalPoints > 0 ? (
                <circle cx="90" cy="50" r="3" fill="#C8F352" />
              ) : null}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold tabular-nums text-[#111318]">{totalPoints}</span>
              <span className="text-[10px] font-semibold tracking-wider text-[#525866] uppercase">
                Points
              </span>
            </div>
          </div>

          <dl className="min-w-0 flex-1 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F6F7F8] px-3 py-1.5">
              <dt className="text-[#525866]">Verified Findings</dt>
              <dd className="font-semibold tabular-nums text-[#111318]">{verifiedFindings}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F6F7F8] px-3 py-1.5">
              <dt className="text-[#525866]">Shipped Updates</dt>
              <dd className="font-semibold tabular-nums text-[#111318]">{shippedUpdates}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F6F7F8] px-3 py-1.5">
              <dt className="text-[#525866]">Retests Confirmed</dt>
              <dd className="font-semibold tabular-nums text-[#111318]">{retestsConfirmed}</dd>
            </div>
          </dl>
        </div>
      </Card>

      {/* Real 12-Week Activity Heatmap Card */}
      <Card className="flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-[#111318]">12-Week Proof Activity</h3>
              <p className="text-[11px] text-[#525866]">
                Real timestamps across Validation Lab events and shipped builder milestones.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#525866]">
            <span>Less</span>
            <span className="h-3 w-3 rounded-[4px] border border-[#E5E7EB] bg-[#F6F7F8]" aria-hidden="true" />
            <span className="h-3 w-3 rounded-[4px] border border-[#C8F352] bg-[#EBFAC2]" aria-hidden="true" />
            <span className="h-3 w-3 rounded-[4px] border border-[#111318] bg-[#111318]" aria-hidden="true" />
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div
            role="grid"
            aria-label="12-week builder and validation activity heatmap"
            className="grid min-w-[260px] grid-cols-12 gap-1.5"
          >
            {heatmap.weeks.map((week, wIdx) => (
              <div key={wIdx} role="row" className="grid grid-rows-7 gap-1.5">
                {week.map((cell) => {
                  const cellClass =
                    cell.count >= 2
                      ? 'border-[#111318] bg-[#111318]'
                      : cell.count === 1
                        ? 'border-[#C8F352] bg-[#EBFAC2]'
                        : 'border-[#E5E7EB] bg-[#F6F7F8]';
                  return (
                    <div
                      key={cell.key}
                      role="gridcell"
                      title={cell.label}
                      aria-label={cell.label}
                      className={`aspect-square w-full min-w-[12px] rounded-[4px] border ${cellClass}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {heatmap.totalInWindow === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] px-3.5 py-2.5">
            <p className="text-xs text-[#525866]">
              Complete your first test task to light up your proof graph
            </p>
            <Link href="/validate">
              <Button size="sm" variant="accent">
                <span>Validation Lab</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        ) : (
          <p className="text-xs tabular-nums text-[#525866]">
            {heatmap.totalInWindow}{' '}
            {heatmap.totalInWindow === 1 ? 'recorded activity' : 'recorded activities'} in the last
            12 weeks
          </p>
        )}
      </Card>
    </div>
  );
}

'use client';

import { ArrowRight, CalendarDays, Flame, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import type { ProofOfImpactResponse } from '@innovanta/api-contracts';
import { Badge, Button, Card, ProgressRing } from '@innovanta/ui';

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
        progressPercent: 100,
      };
    }
    const prevIdx = REPUTATION_TIERS.findIndex((t) => t.target === next.target) - 1;
    const currentLabel =
      prevIdx >= 0 ? (REPUTATION_TIERS[prevIdx]?.label ?? 'Builder') : 'New Validator';
    const remaining = next.target - totalPoints;
    return {
      currentLabel,
      nextLabel: `${remaining} pts to ${next.label}`,
      progressPercent: Math.round(Math.max(0, Math.min(100, (totalPoints / next.target) * 100))),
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

    // Compute real current daily streak from today backward
    let streakDays = 0;
    for (let i = cells.length - 1; i >= 0; i -= 1) {
      const cell = cells[i];
      if (!cell) break;
      if (cell.count > 0) {
        streakDays += 1;
      } else if (i < cells.length - 1) {
        break;
      }
    }

    const weeks: Array<Array<{ key: string; label: string; count: number }>> = [];
    for (let w = 0; w < 12; w += 1) {
      weeks.push(cells.slice(w * 7, w * 7 + 7));
    }

    return { weeks, totalInWindow, streakDays };
  }, [impact?.events, extraTimestamps]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,350px)_minmax(0,1fr)]">
      {/* Reputation Progress Ring Card */}
      <Card className="flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-tokenMd border border-proof/30 bg-proofSoft text-proofText">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink">Reputation Progress</h3>
              <p className="text-xs text-inkMuted">{tierInfo.currentLabel}</p>
            </div>
          </div>
          <Badge tone={totalPoints > 0 ? 'proof' : 'muted'}>{tierInfo.nextLabel}</Badge>
        </div>

        <div className="flex items-center gap-5">
          <div className="relative inline-flex shrink-0 items-center justify-center">
            <ProgressRing
              value={tierInfo.progressPercent}
              max={100}
              size={104}
              strokeWidth={8}
              tone={totalPoints > 0 ? 'proof' : 'accent'}
              label="Reputation tier progress"
              showValue={false}
            />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-2xl font-bold tabular-nums text-ink">{totalPoints}</span>
              <span className="text-[10px] font-semibold tracking-wider text-inkMuted uppercase">
                Rep
              </span>
            </div>
          </div>

          <dl className="min-w-0 flex-1 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-tokenMd border border-border bg-surfaceRaised px-3 py-1.5">
              <dt className="text-inkMuted">Verified Findings</dt>
              <dd className="font-mono font-semibold tabular-nums text-proofText">
                {verifiedFindings}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-tokenMd border border-border bg-surfaceRaised px-3 py-1.5">
              <dt className="text-inkMuted">Shipped Updates</dt>
              <dd className="font-mono font-semibold tabular-nums text-ink">{shippedUpdates}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-tokenMd border border-border bg-surfaceRaised px-3 py-1.5">
              <dt className="text-inkMuted">Retests Confirmed</dt>
              <dd className="font-mono font-semibold tabular-nums text-proofText">
                {retestsConfirmed}
              </dd>
            </div>
          </dl>
        </div>
      </Card>

      {/* Real 12-Week Activity Heatmap & Streak Card */}
      <Card className="flex flex-col justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-tokenMd border border-border bg-surfaceRaised text-accentText">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink">12-Week Proof Activity</h3>
              <p className="text-xs text-inkMuted">
                Real timestamps across Validation Lab events and shipped builder milestones.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Badge tone={heatmap.streakDays > 0 ? 'proof' : 'muted'} dot>
              <Flame className="h-3 w-3" aria-hidden="true" />
              <span>
                {heatmap.streakDays}d active {heatmap.streakDays === 1 ? 'streak' : 'streak'}
              </span>
            </Badge>
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-inkMuted">
              <span>Less</span>
              <span className="h-3 w-3 rounded border border-border bg-surfaceRaised" aria-hidden="true" />
              <span className="h-3 w-3 rounded border border-proof/40 bg-proofSoft" aria-hidden="true" />
              <span className="h-3 w-3 rounded border border-proof bg-proof" aria-hidden="true" />
              <span>More</span>
            </div>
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
                      ? 'border-proof bg-proof'
                      : cell.count === 1
                        ? 'border-proof/40 bg-proofSoft'
                        : 'border-border bg-surfaceRaised';
                  return (
                    <div
                      key={cell.key}
                      role="gridcell"
                      title={cell.label}
                      aria-label={cell.label}
                      className={`aspect-square w-full min-w-[12px] rounded border ${cellClass}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {heatmap.totalInWindow === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-tokenMd border border-border bg-surfaceRaised px-3.5 py-2.5">
            <p className="text-xs text-inkMuted">
              Complete your first test task to light up your proof graph
            </p>
            <Link href="/validate">
              <Button size="sm" variant="primary">
                <span>Validation Lab</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        ) : (
          <p className="font-mono text-xs tabular-nums text-inkMuted">
            {heatmap.totalInWindow}{' '}
            {heatmap.totalInWindow === 1 ? 'recorded activity' : 'recorded activities'} in the last
            12 weeks
          </p>
        )}
      </Card>
    </div>
  );
}

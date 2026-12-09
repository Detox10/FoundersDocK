'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Award, RefreshCw, ShieldCheck } from 'lucide-react';
import type {
  ProofOfImpactResponse,
  ValidationLeaderboardEntry,
  ValidationLeaderboardResponse,
} from '@innovanta/api-contracts';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  MOTION_SPRING,
  PageHeader,
  SkeletonBlock,
  StateNotice,
  Tabs,
} from '@innovanta/ui';
import { InfoTooltip } from '../../../components/InfoTooltip';
import { AnimatedCounter } from '../../../components/motion/AnimatedCounter';
import { API_BASE_URL, apiFetch } from '../../../lib/api';

const REP_TIERS = [10, 25, 50, 100] as const;

type LeaderboardTab = 'overall' | 'helpful' | 'retests';

function getTierProgress(points: number) {
  const nextTarget = REP_TIERS.find((tier) => points < tier) ?? null;
  if (nextTarget === null) {
    return {
      nextTarget: null,
      remaining: 0,
      percent: 100,
      label: '100+ Rep · Top tier unlocked',
    };
  }
  const idx = REP_TIERS.indexOf(nextTarget);
  const floor = idx > 0 ? REP_TIERS[idx - 1]! : 0;
  const span = Math.max(1, nextTarget - floor);
  const percent = Math.min(100, Math.max(0, Math.round(((points - floor) / span) * 100)));
  return {
    nextTarget,
    remaining: nextTarget - points,
    percent,
    label: `${points} / ${nextTarget} Rep · ${nextTarget - points} to ${nextTarget} Rep tier`,
  };
}

interface ViewerMeta {
  userId: string;
  username: string | null;
  displayName: string;
  totalReputationPoints: number;
}

export default function LeaderboardPage() {
  const prefersReduced = useReducedMotion();
  const [entries, setEntries] = useState<ValidationLeaderboardEntry[]>([]);
  const [activeTab, setActiveTab] = useState<LeaderboardTab>('overall');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerMeta | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${API_BASE_URL}/validation/leaderboard?limit=10`, {
        credentials: 'include',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Leaderboard unavailable (${res.status})`);
      }
      const data = (await res.json()) as ValidationLeaderboardResponse;
      setEntries(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setEntries([]);
      setLoadError(
        err instanceof Error && err.name === 'AbortError'
          ? 'Leaderboard request timed out. Please retry.'
          : 'Could not reach the leaderboard service right now.',
      );
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }

    try {
      const me = await apiFetch<{ userId: string; username: string | null; displayName: string }>(
        '/profiles/me',
      );
      const impact = await apiFetch<ProofOfImpactResponse>(
        `/validation/impact/${encodeURIComponent(me.username ?? me.userId)}`,
      ).catch(() => null);
      setViewer({
        userId: me.userId,
        username: me.username,
        displayName: me.displayName,
        totalReputationPoints: impact?.totalReputationPoints ?? 0,
      });
    } catch {
      setViewer(null);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const sortedEntries = useMemo(() => {
    const copy = [...entries];
    if (activeTab === 'helpful') {
      return copy.sort(
        (a, b) =>
          b.verifiedFeedbackCount - a.verifiedFeedbackCount ||
          b.totalReputationPoints - a.totalReputationPoints,
      );
    }
    if (activeTab === 'retests') {
      return copy.sort(
        (a, b) =>
          b.retestedImprovementsCount - a.retestedImprovementsCount ||
          b.totalReputationPoints - a.totalReputationPoints,
      );
    }
    return copy.sort((a, b) => b.totalReputationPoints - a.totalReputationPoints);
  }, [entries, activeTab]);

  const viewerRankIndex = viewer
    ? sortedEntries.findIndex((e) => e.userId === viewer.userId)
    : -1;
  const tenthPoints = entries.length >= 10 ? (entries[9]?.totalReputationPoints ?? 0) : 0;
  const pointsFromTopTen =
    viewer && viewerRankIndex === -1
      ? Math.max(10, tenthPoints > 0 ? tenthPoints - viewer.totalReputationPoints + 1 : 10)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verified Leaderboard"
        description="See who gives the most helpful feedback — every point comes from real founders marking feedback useful or testers confirming fixes."
        badge={
          <div className="flex items-center gap-1.5">
            {entries.length > 0 ? (
              <Badge tone="proof" dot>
                <AnimatedCounter value={entries.length} suffix=" Verified" />
              </Badge>
            ) : (
              <Badge tone="default" dot>
                Public Ranking
              </Badge>
            )}
            <InfoTooltip
              topic="Reputation (+10 / +5 Rep)"
              explanation="You earn +10 points whenever a founder marks your feedback helpful, and +5 points when you double-check that a fix works."
              tip="Tip: Points can never be self-awarded or bought."
            />
          </div>
        }
        actions={
          <Link href="/validate">
            <Button size="sm" variant="primary">
              <span>Browse Tasks</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      {viewer
        ? (() => {
            const viewerProgress = getTierProgress(viewer.totalReputationPoints);
            return (
              <Card tone="raised" className="space-y-3 border-accent/35 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-proofSoft text-proofText">
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {viewerRankIndex >= 0
                          ? `Your rank: #${viewerRankIndex + 1} (${viewer.totalReputationPoints} Rep)`
                          : entries.length === 0
                            ? 'No verified reputation on the board yet — claim #1'
                            : `${pointsFromTopTen} points from #10 — complete 1 helpful task (+10 Rep)`}
                      </p>
                      <p className="text-sm text-inkMuted">
                        Signed in as {viewer.displayName} · {viewerProgress.label}
                      </p>
                    </div>
                  </div>
                  <Link href="/validate">
                    <Button size="sm" variant="primary">
                      Earn +10 Rep
                    </Button>
                  </Link>
                </div>

                <div className="space-y-1.5 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-inkMuted">
                    <span className="inline-flex items-center gap-1.5">
                      <span>Tier Ladder: 10 → 25 → 50 → 100 Rep</span>
                      <InfoTooltip
                        topic="Tier Ladder"
                        explanation="Milestone levels that unlock as you help more founders improve their products."
                      />
                    </span>
                    <span className="font-medium tabular-nums text-proofText">
                      {viewerProgress.nextTarget ? (
                        <>
                          <AnimatedCounter value={viewer.totalReputationPoints} /> /{' '}
                          {viewerProgress.nextTarget} Rep
                        </>
                      ) : (
                        <>
                          <AnimatedCounter value={viewer.totalReputationPoints} /> Rep · Mastered
                        </>
                      )}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface ring-1 ring-border">
                    <div
                      className="h-full rounded-full bg-proof transition-all duration-300 motion-reduce:transition-none"
                      style={{ width: `${viewerProgress.percent}%` }}
                    />
                  </div>
                </div>
              </Card>
            );
          })()
        : null}

      <Card tone="accent" className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-ink">
            Running a Hackathon or E-Cell? Open Cohorts
          </p>
          <p className="text-xs text-inkMuted">
            Spin up a private organizer invite code to onboard 20–100 student or startup teams with
            one Judge Readiness Leaderboard.
          </p>
        </div>
        <Link href="/cohorts">
          <Button size="sm" variant="primary">
            <span>Open Cohorts</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Link>
      </Card>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_312px]">
        <Card className="min-w-0 space-y-4 !p-0 overflow-visible">
          {/* Sticky Frosted Leaderboard Header */}
          <div className="sticky top-14 z-10 flex flex-col gap-3 rounded-t-xl border-b border-border bg-surfaceGlass p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-accentText" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">Top Public Contributors</h2>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Tabs
                layoutId="leaderboard-sort-tabs"
                ariaLabel="Leaderboard ranking view"
                activeId={activeTab}
                onChange={(id) => setActiveTab(id as LeaderboardTab)}
                className="max-w-full [&>button]:px-3 sm:[&>button]:px-4"
                tabs={[
                  { id: 'overall', label: 'Overall Rep' },
                  { id: 'helpful', label: 'Helpful (+10)' },
                  { id: 'retests', label: 'Retests (+5)' },
                ]}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void loadData()}
                disabled={loading}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            </div>
          </div>

          <div className="p-4 pt-0">
            {loading ? (
              <div className="space-y-2.5" aria-busy="true" aria-label="Loading leaderboard">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surfaceRaised p-3.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <SkeletonBlock rounded="full" className="h-8 w-8 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <SkeletonBlock className="h-4 w-32 max-w-full" />
                        <SkeletonBlock className="h-3 w-44 max-w-full" />
                      </div>
                    </div>
                    <SkeletonBlock rounded="full" className="h-6 w-16 shrink-0" />
                  </div>
                ))}
              </div>
            ) : loadError ? (
              <StateNotice
                kind="error"
                title="Could not load leaderboard"
                description={loadError}
                action={
                  <Button size="sm" variant="secondary" onClick={() => void loadData()}>
                    Retry
                  </Button>
                }
              />
            ) : sortedEntries.length === 0 ? (
              <EmptyState
                variant="ranks"
                title="No verified reputation yet — claim #1"
                description="Complete a 5-minute product test task in Validation Lab and earn +10 Rep when a founder verifies your finding."
                action={
                  <Link href="/validate">
                    <Button size="sm" variant="primary">
                      Open Validation Lab
                    </Button>
                  </Link>
                }
              />
            ) : (
              <LayoutGroup id="leaderboard-rows">
                <ol className="space-y-2.5">
                  {sortedEntries.map((entry, idx) => {
                    const isTopOne = idx === 0;
                    const isPodium = idx < 3;
                    const isViewer = viewer?.userId === entry.userId;
                    const tierProgress = getTierProgress(entry.totalReputationPoints);
                    return (
                      <motion.li
                        key={entry.userId}
                        layout={!prefersReduced}
                        transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
                        className={`space-y-2.5 rounded-xl border p-4 transition-colors ${
                          isViewer
                            ? 'border-accent bg-accentSoft/40 ring-1 ring-accent/30'
                            : isTopOne
                              ? 'border-proof/40 bg-proofSoft/35'
                              : 'border-border bg-surfaceRaised hover:border-borderStrong'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span
                              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                                isTopOne
                                  ? 'bg-proofSoft text-proofText ring-1 ring-proof/40'
                                  : isPodium
                                    ? 'bg-accentSolid text-accentFg'
                                    : 'border border-border bg-surface text-ink'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <Avatar name={entry.displayName} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {entry.username ? (
                                  <Link
                                    href={`/u/${encodeURIComponent(entry.username)}`}
                                    className="truncate text-sm font-semibold text-ink hover:underline"
                                  >
                                    {entry.displayName}
                                  </Link>
                                ) : (
                                  <span className="truncate text-sm font-semibold text-ink">
                                    {entry.displayName}
                                  </span>
                                )}
                                {entry.username ? (
                                  <span className="font-mono text-xs text-inkMuted">
                                    @{entry.username}
                                  </span>
                                ) : null}
                                {isViewer ? <Badge tone="accent">You</Badge> : null}
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-sm text-inkMuted">
                                {entry.headline ??
                                  `${entry.verifiedFeedbackCount} verified tasks · ${entry.retestedImprovementsCount} retests`}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span className="hidden text-xs tabular-nums text-inkMuted sm:inline">
                              {entry.verifiedFeedbackCount} helpful ·{' '}
                              {entry.retestedImprovementsCount} retests
                            </span>
                            <Badge tone="proof" className="tabular-nums">
                              <AnimatedCounter value={entry.totalReputationPoints} suffix=" Rep" />
                            </Badge>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-inkMuted">
                            <span>{tierProgress.label}</span>
                            <span className="font-medium tabular-nums text-ink">
                              {tierProgress.percent}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface ring-1 ring-border">
                            <div
                              className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${
                                isTopOne ? 'bg-proof' : 'bg-accentSolid'
                              }`}
                              style={{ width: `${tierProgress.percent}%` }}
                            />
                          </div>
                        </div>
                      </motion.li>
                    );
                  })}
                </ol>
              </LayoutGroup>
            )}
          </div>
        </Card>

        <aside aria-label="How reputation works" className="min-w-0 space-y-4">
          <Card tone="raised" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-proof" aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink">Reputation Protocol</h2>
              </div>
              <Badge tone="proof" dot>
                Verified
              </Badge>
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="rounded-lg border border-border bg-surface p-3">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>Helpful Finding</span>
                  <span className="text-proofText">+10 Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-inkMuted">
                  Awarded once a project maintainer verifies your bug or UX finding as helpful.
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-3">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>Fix Retest</span>
                  <span className="text-proofText">+5 Rep</span>
                </div>
                <p className="mt-1 leading-relaxed text-inkMuted">
                  Awarded when you independently confirm a shipped improvement works.
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-3">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>Privacy &amp; Anti-Abuse</span>
                  <span className="text-inkMuted">Server-Enforced</span>
                </div>
                <p className="mt-1 leading-relaxed text-inkMuted">
                  Only public profiles appear here. Self-testing and self-review are blocked.
                </p>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

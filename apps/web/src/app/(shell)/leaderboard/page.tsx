'use client';

import { motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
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
  PageHeader,
  SkeletonBlock,
  StateNotice,
  springs,
} from '@innovanta/ui';
import { apiFetch } from '../../../lib/api';

interface ViewerMeta {
  userId: string;
  username: string | null;
  displayName: string;
  totalReputationPoints: number;
}

export default function LeaderboardPage() {
  const prefersReduced = useReducedMotion();
  const [entries, setEntries] = useState<ValidationLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerMeta | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const base = (process.env.NEXT_PUBLIC_API_URL ?? '/api/v1').replace(/\/$/, '');
      const res = await fetch(`${base}/validation/leaderboard?limit=10`, {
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
      // Signed-out visitors ignore 401 cleanly
      setViewer(null);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const viewerRankIndex = viewer ? entries.findIndex((e) => e.userId === viewer.userId) : -1;
  const tenthPoints = entries.length >= 10 ? (entries[9]?.totalReputationPoints ?? 0) : 0;
  const pointsFromTopTen =
    viewer && viewerRankIndex === -1
      ? Math.max(10, tenthPoints > 0 ? tenthPoints - viewer.totalReputationPoints + 1 : 10)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verified Leaderboard"
        description="Public builders ranked strictly by tamper-resistant Proof-of-Impact reputation from verified tasks and independent retests."
        badge={
          entries.length > 0 ? (
            <Badge tone="lime" dot>
              {entries.length} Verified
            </Badge>
          ) : (
            <Badge tone="obsidian" dot>
              Public Ranking
            </Badge>
          )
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

      {viewer ? (
        <Card tone="obsidian" className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#C8F352] text-[#111318]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">
                {viewerRankIndex >= 0
                  ? `Your rank: #${viewerRankIndex + 1} (${viewer.totalReputationPoints} Rep)`
                  : entries.length === 0
                    ? 'No verified reputation on the board yet — claim #1'
                    : `${pointsFromTopTen} points from Top 10 — complete 1 helpful task (+10 Rep)`}
              </p>
              <p className="text-xs text-slate-300">
                Signed in as {viewer.displayName} · Self-testing and self-review are blocked by the
                server.
              </p>
            </div>
          </div>
          <Link href="/validate">
            <Button size="sm" variant="accent">
              Earn +10 Rep
            </Button>
          </Link>
        </Card>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#111318]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111318]">Top Public Contributors</h2>
            </div>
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

          {loading ? (
            <div className="space-y-2.5" aria-busy="true" aria-label="Loading leaderboard">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-3.5"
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
          ) : entries.length === 0 ? (
            <StateNotice
              kind="empty"
              title="No verified reputation yet — claim #1"
              description="Complete a 5-minute product test task in Validation Lab and earn +10 Rep when a founder marks your findings helpful."
              action={
                <Link href="/validate">
                  <Button size="sm" variant="accent">
                    Complete a 5-minute task →
                  </Button>
                </Link>
              }
            />
          ) : (
            <ol className="space-y-2.5">
              {entries.map((entry, idx) => {
                const isTopOne = idx === 0;
                const isPodium = idx < 3;
                const isViewer = viewer?.userId === entry.userId;
                return (
                  <motion.li
                    key={entry.userId}
                    layout={!prefersReduced}
                    transition={prefersReduced ? { duration: 0 } : springs.taut}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                      isTopOne
                        ? 'border-[#B6E13D] bg-[#EBFAC2]/55'
                        : isViewer
                          ? 'border-[#111318] bg-[#F6F7F8]'
                          : 'border-[#E5E7EB] bg-white hover:border-[#111318]/25'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                          isTopOne
                            ? 'bg-[#C8F352] text-[#111318] ring-1 ring-[#111318]/20'
                            : isPodium
                              ? 'bg-[#111318] text-white'
                              : 'bg-[#EEF0F4] text-[#111318]'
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
                              className="truncate text-sm font-semibold text-[#111318] hover:underline"
                            >
                              {entry.displayName}
                            </Link>
                          ) : (
                            <span className="truncate text-sm font-semibold text-[#111318]">
                              {entry.displayName}
                            </span>
                          )}
                          {entry.username ? (
                            <span className="font-mono text-xs text-[#525866]">
                              @{entry.username}
                            </span>
                          ) : null}
                          {isViewer ? <Badge tone="obsidian">You</Badge> : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#525866]">
                          {entry.headline ??
                            `${entry.verifiedFeedbackCount} verified tasks · ${entry.retestedImprovementsCount} retests`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="hidden text-xs tabular-nums text-[#525866] sm:inline">
                        {entry.verifiedFeedbackCount} helpful · {entry.retestedImprovementsCount}{' '}
                        retests
                      </span>
                      <Badge tone={isTopOne ? 'obsidian' : 'lime'} className="tabular-nums">
                        {entry.totalReputationPoints} Rep
                      </Badge>
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          )}
        </Card>

        <aside aria-label="How reputation works" className="space-y-4">
          <Card tone="obsidian" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-white">Reputation Protocol</h2>
              </div>
              <Badge tone="lime" dot>
                Verified
              </Badge>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <div className="flex items-center justify-between font-semibold text-white">
                  <span>Helpful Finding</span>
                  <span className="text-[#C8F352]">+10 Rep</span>
                </div>
                <p className="mt-1 text-slate-300">
                  Awarded once a project maintainer verifies your bug or UX finding as helpful.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <div className="flex items-center justify-between font-semibold text-white">
                  <span>Fix Retest</span>
                  <span className="text-[#C8F352]">+5 Rep</span>
                </div>
                <p className="mt-1 text-slate-300">
                  Awarded when you independently confirm a shipped improvement works.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#1B1F27] p-3">
                <div className="flex items-center justify-between font-semibold text-white">
                  <span>Privacy &amp; Anti-Abuse</span>
                  <span className="text-slate-300">Server-Enforced</span>
                </div>
                <p className="mt-1 text-slate-300">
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

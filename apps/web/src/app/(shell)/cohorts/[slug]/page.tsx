'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Copy, ExternalLink, Layers, ShieldCheck, Trophy } from 'lucide-react';
import type { CohortDetailResponse } from '@innovanta/api-contracts';
import { Badge, Button, Card, EmptyState, PageHeader, ProfileHeaderSkeleton } from '@innovanta/ui';
import { ApiErrorBanner } from '../../../../components/ApiErrorBanner';
import { useToast } from '../../../../components/ToastProvider';
import { ApiClientError, apiFetch } from '../../../../lib/api';

export default function CohortDetailPage() {
  const { pushToast } = useToast();
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === 'string' ? decodeURIComponent(params.slug) : '';

  const [detail, setDetail] = useState<CohortDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<CohortDetailResponse>(`/cohorts/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!active) return;
        setDetail(res);
      })
      .catch((err) => {
        if (!active) return;
        setDetail(null);
        setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  async function copyText(text: string, title: string, description: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ title, description, tone: 'proof' });
    } catch {
      pushToast({ title, description, tone: 'default' });
    }
  }

  const isMissing = error instanceof ApiClientError && error.status === 404;

  return (
    <div className="space-y-4">
      <PageHeader
        title={detail ? detail.cohort.name : 'Cohort Judge Leaderboard'}
        description={
          detail?.cohort.description ??
          'Public cohort validation velocity tracking real Found → Fixed → Verified execution across enrolled teams.'
        }
        badge={
          detail ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="default">{detail.cohort.organization}</Badge>
              <Badge tone="accent" dot>
                {detail.stats.teamsCount} {detail.stats.teamsCount === 1 ? 'Team' : 'Teams'}
              </Badge>
            </div>
          ) : (
            <Badge tone="default" dot>
              Cohort Leaderboard
            </Badge>
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/cohorts">
              <Button size="sm" variant="secondary">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>All Cohorts</span>
              </Button>
            </Link>
            {detail ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void copyText(
                    window.location.href,
                    'Judge leaderboard link copied',
                    window.location.href,
                  )
                }
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Judge Link</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : isMissing ? (
        <EmptyState
          variant="sprint"
          title="Cohort not found"
          description="Check the cohort slug or ask your organizer for the invite link."
          action={
            <Link href="/cohorts">
              <Button size="sm" variant="primary">
                Back to Cohorts
              </Button>
            </Link>
          }
        />
      ) : error ? (
        <ApiErrorBanner error={error} title="Cohort notice" />
      ) : detail ? (
        <div className="space-y-6">
          {detail.cohort.inviteCode ? (
            <Card tone="accent" className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-accentText" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-ink">Organizer Invite Code</h2>
                </div>
                <p className="text-xs text-inkMuted">
                  Share this code with participating startup or hackathon teams to enroll on{' '}
                  <code>/cohorts</code>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-borderStrong bg-surface px-3.5 py-1.5 font-mono text-xs font-bold tracking-wider text-ink">
                  {detail.cohort.inviteCode}
                </span>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    void copyText(
                      detail.cohort.inviteCode!,
                      'Cohort invite code copied',
                      `Code: ${detail.cohort.inviteCode}`,
                    )
                  }
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Code</span>
                </Button>
              </div>
            </Card>
          ) : null}

          {/* 4 Summary KPI Tiles */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <Card className="h-full space-y-1">
              <p className="text-xs font-medium text-inkMuted">Enrolled Teams</p>
              <p className="text-2xl font-bold tabular-nums text-ink">
                {detail.stats.teamsCount}
              </p>
              <p className="text-[11px] text-inkMuted">
                {detail.stats.activeSprints} active sprint{detail.stats.activeSprints === 1 ? '' : 's'}
              </p>
            </Card>
            <Card tone="raised" className="space-y-1 border-proof/35">
              <p className="text-xs font-medium text-inkMuted">Avg Readiness Score</p>
              <p className="text-2xl font-bold tabular-nums text-proofText">
                {detail.stats.avgReadinessScore}
                <span className="text-sm font-normal text-inkMuted">/100</span>
              </p>
              <p className="text-[11px] text-inkMuted">Server-verified metric</p>
            </Card>
            <Card className="space-y-1">
              <p className="text-xs font-medium text-inkMuted">Found → Fixed</p>
              <p className="text-2xl font-bold tabular-nums text-ink">
                {detail.stats.helpfulFindings} → {detail.stats.shippedFixes}
              </p>
              <p className="text-[11px] text-inkMuted">
                {detail.stats.totalFindings} total findings logged
              </p>
            </Card>
            <Card className="space-y-1">
              <p className="text-xs font-medium text-inkMuted">Verified Retests</p>
              <p className="text-2xl font-bold tabular-nums text-proofText">
                {detail.stats.verifiedRetests}
              </p>
              <p className="text-[11px] text-inkMuted">Independent fix sign-offs</p>
            </Card>
          </div>

          {/* Ranked Team Table */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-accentText" aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink">
                  Judge &amp; Mentor Validation Leaderboard
                </h2>
              </div>
              <Badge tone="muted">Ranked by Readiness &amp; Retests</Badge>
            </div>

            {detail.teams.length === 0 ? (
              <EmptyState
                variant="sprint"
                title="No teams enrolled yet"
                description="Once teams join with the invite code and run Validation Lab sprints, their live Readiness Scores appear here."
                action={
                  <Link href="/cohorts">
                    <Button size="sm" variant="primary">
                      Enroll a Project on Cohorts
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b border-border bg-surfaceRaised text-xs font-semibold text-inkMuted">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Team Project</th>
                      <th className="px-4 py-3">Readiness</th>
                      <th className="px-4 py-3">Found (Helpful)</th>
                      <th className="px-4 py-3">Fixed</th>
                      <th className="px-4 py-3">Verified</th>
                      <th className="px-4 py-3 text-right">Validation Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-surface">
                    {detail.teams.map((team, idx) => (
                      <tr key={team.projectId} className="transition-colors hover:bg-surfaceRaised">
                        <td className="px-4 py-3 font-mono text-xs font-bold tabular-nums text-ink">
                          #{idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-ink">{team.projectTitle}</p>
                            <p className="text-xs text-inkMuted">
                              {team.ownerUsername ? `@${team.ownerUsername}` : team.ownerDisplayName}{' '}
                              · {team.stage}
                            </p>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={team.readinessScore >= 75 ? 'proof' : 'default'} dot>
                            {team.readinessScore}/100
                          </Badge>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-ink">
                          {team.helpfulFindings}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-ink">
                          {team.shippedFixes}
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-proofText">
                          {team.verifiedRetests}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {team.reportHref ? (
                            <Link href={team.reportHref}>
                              <Button size="sm" variant="secondary">
                                <ShieldCheck className="h-3.5 w-3.5 text-proof" aria-hidden="true" />
                                <span>View Report</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </Button>
                            </Link>
                          ) : (
                            <Badge tone="muted">Sprint Pending</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}

'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, MapPin, ShieldCheck, UserPlus } from 'lucide-react';
import type { ProofOfImpactResponse } from '@innovanta/api-contracts';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../../components/ApiErrorBanner';
import { ProofMilestoneBadges } from '../../../../components/ProofMilestoneBadges';
import { ProofVisuals } from '../../../../components/profile/ProofVisuals';
import { ShareProofButton } from '../../../../components/profile/ShareProofButton';
import { useToast } from '../../../../components/ToastProvider';
import { apiFetch, ApiClientError } from '../../../../lib/api';
import { safeExternalUrl } from '../../../../lib/url';

const ProofPass3D = dynamic(
  () => import('../../../../components/proof/ProofPass3D').then((m) => m.ProofPass3D),
  { ssr: false },
);

interface PublicProfile {
  id: string;
  userId: string;
  username: string | null;
  displayName: string;
  headline: string | null;
  bio: string | null;
  skills: string[];
  interests: string[];
  location: string | null;
  websiteUrl: string | null;
  avatarUrl: string | null;
  portfolioUrl: string | null;
  visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
  user?: { id: string; role: string };
}

export default function PublicProfilePage() {
  const { pushToast } = useToast();
  const params = useParams<{ username: string }>();
  const identifier = typeof params?.username === 'string' ? decodeURIComponent(params.username) : '';

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [impact, setImpact] = useState<ProofOfImpactResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [connectMessage, setConnectMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!identifier) {
      setLoading(false);
      return;
    }

    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [profileRes, impactRes] = await Promise.allSettled([
          apiFetch<PublicProfile>(`/profiles/${encodeURIComponent(identifier)}`),
          apiFetch<ProofOfImpactResponse>(`/validation/impact/${encodeURIComponent(identifier)}`),
        ]);
        if (!active) return;
        if (profileRes.status === 'fulfilled') {
          setProfile(profileRes.value);
        } else {
          setProfile(null);
          setError(profileRes.reason);
        }
        if (impactRes.status === 'fulfilled') {
          setImpact(impactRes.value);
        } else {
          setImpact(null);
        }
      } catch (err) {
        if (active) {
          setProfile(null);
          setError(err);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [identifier]);

  async function handleConnect() {
    if (!profile || connecting) return;
    setConnecting(true);
    setConnectMessage(null);
    try {
      await apiFetch('/connections', {
        method: 'POST',
        body: JSON.stringify({ recipientId: profile.userId }),
      });
      setConnectMessage('Connection request sent.');
      pushToast({
        title: 'Connection request sent',
        description: `Sent to ${profile.displayName}.`,
        tone: 'proof',
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setConnectMessage(err.message);
      } else {
        setConnectMessage('Could not send connection request.');
      }
    } finally {
      setConnecting(false);
    }
  }

  const isRestricted = error instanceof ApiClientError && error.status === 403;
  const isNotFound = error instanceof ApiClientError && error.status === 404;
  const safeWebsite = safeExternalUrl(profile?.websiteUrl);
  const safePortfolio = safeExternalUrl(profile?.portfolioUrl);

  return (
    <div className="space-y-6">
      <PageHeader
        title={profile?.displayName ?? 'Builder Profile'}
        description={
          profile?.headline ?? 'Public FoundersDocK builder card with verified skills and portfolio links.'
        }
        badge={
          profile?.username ? (
            <Badge tone="default" dot>
              @{profile.username}
            </Badge>
          ) : undefined
        }
        actions={
          <Link href="/discover">
            <Button size="sm" variant="secondary">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Discover</span>
            </Button>
          </Link>
        }
      />

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : isRestricted ? (
        <EmptyState
          variant="discover"
          title="This builder profile is restricted"
          description="Only direct collaborators or connections can view this profile based on the builder's visibility setting."
          action={
            <Link href="/discover">
              <Button size="sm" variant="primary">
                Browse Public Builders
              </Button>
            </Link>
          }
        />
      ) : isNotFound ? (
        <EmptyState
          variant="discover"
          title="Builder profile not found"
          description={`No profile matches "${identifier}". Check the handle or search active builders in Discover.`}
          action={
            <Link href="/discover">
              <Button size="sm" variant="primary">
                Search Builders
              </Button>
            </Link>
          }
        />
      ) : error ? (
        <ApiErrorBanner error={error} />
      ) : profile ? (
        <div className="space-y-5">
          {connectMessage && (
            <StateNotice
              kind="info"
              title={connectMessage}
              description="Manage builder connections and threads anytime from Messages."
            />
          )}

          {/* Primary Public Identity Card */}
          <Card className="space-y-5 p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <Avatar name={profile.displayName} size="lg" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-xl font-bold tracking-tight text-ink">
                      {profile.displayName}
                    </h2>
                    {profile.user?.role ? <Badge tone="muted">{profile.user.role}</Badge> : null}
                    <Badge tone="muted">{profile.visibility}</Badge>
                  </div>
                  {profile.headline ? (
                    <p className="mt-1 text-sm text-inkMuted">{profile.headline}</p>
                  ) : null}
                  {profile.location ? (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-inkMuted">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {profile.location}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={handleConnect} disabled={connecting}>
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{connecting ? 'Sending...' : 'Connect'}</span>
                </Button>
                <Link href="/messages">
                  <Button size="sm" variant="secondary">
                    Open Messages
                  </Button>
                </Link>
                <ShareProofButton
                  displayName={profile.displayName}
                  username={profile.username}
                  headline={profile.headline}
                  publicIdentifier={profile.username || profile.userId}
                  impact={impact}
                />
              </div>
            </div>

            {profile.bio ? (
              <p className="border-t border-border pt-4 text-sm leading-relaxed text-inkMuted">
                {profile.bio}
              </p>
            ) : null}

            <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-inkMuted">
                  Skills
                </h3>
                {profile.skills.length === 0 ? (
                  <p className="text-xs text-inkMuted">No skills listed.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.skills.map((skill) => (
                      <Badge key={skill} tone="default">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-inkMuted">
                  Interests & Focus
                </h3>
                {profile.interests.length === 0 ? (
                  <p className="text-xs text-inkMuted">No interests listed.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.interests.map((interest) => (
                      <Badge key={interest} tone="muted">
                        {interest}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {(safeWebsite || safePortfolio) && (
              <div className="flex flex-wrap gap-2.5 border-t border-border pt-4">
                {safeWebsite ? (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-accentSolid px-4 py-1.5 text-xs font-semibold text-accentFg transition-opacity hover:opacity-90"
                  >
                    Website
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
                {safePortfolio ? (
                  <a
                    href={safePortfolio}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border bg-surfaceRaised px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-borderStrong"
                  >
                    Portfolio & Case Studies
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            )}
          </Card>

          {/* Interactive 3D Flippable Proof Pass (lazy loaded) */}
          <ProofPass3D
            mode="builder"
            displayName={profile.displayName}
            username={profile.username}
            headline={profile.headline}
            publicIdentifier={profile.username || profile.userId}
            reputationPoints={impact?.totalReputationPoints ?? 0}
            verifiedFeedbackCount={impact?.verifiedFeedbackCount ?? 0}
            retestedCount={impact?.retestedImprovementsCount ?? 0}
            fixesLinkedCount={impact?.shippedImprovementsLinkedCount ?? 0}
          />

          {/* Reputation Progress Ring + Weekly Streak + 12-Week Activity Heatmap */}
          <ProofVisuals impact={impact} />

          {/* Earned Proof-of-Work Milestone Badges */}
          <ProofMilestoneBadges impact={impact} />

          {/* Proof-of-Impact Ledger */}
          <Card tone="raised" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-proof" aria-hidden="true" />
                <h3 className="text-base font-semibold text-ink">Proof-of-Impact Graph</h3>
              </div>
              <Badge tone="proof" dot>
                {impact?.totalReputationPoints ?? 0} Rep
              </Badge>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-surface p-3">
                <p className="text-xs text-inkMuted">Helpful Feedback</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">
                  {impact?.verifiedFeedbackCount ?? 0}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-3">
                <p className="text-xs text-inkMuted">Retests Confirmed</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-proofText">
                  {impact?.retestedImprovementsCount ?? 0}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-surface p-3">
                <p className="text-xs text-inkMuted">Fixes Linked</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">
                  {impact?.shippedImprovementsLinkedCount ?? 0}
                </p>
              </div>
            </div>

            {!impact || impact.events.length === 0 ? (
              <p className="text-xs text-inkMuted">
                No verified Validation Lab events recorded for this builder yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {impact.events.map((ev, idx) => (
                  <li
                    key={`${ev.type}-${ev.createdAt}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink">
                        {ev.type === 'IMPROVEMENT_RETESTED'
                          ? 'Retested shipped improvement'
                          : 'Verified helpful product test'}{' '}
                        — <span className="text-accentText">{ev.project.name}</span>
                      </p>
                      <p className="mt-0.5 truncate text-inkMuted">
                        {ev.campaign.title}
                        {ev.improvement?.title ? ` · Fix: ${ev.improvement.title}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone="proof">+{ev.points} pts</Badge>
                      <span className="tabular-nums text-inkMuted">
                        {new Date(ev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}

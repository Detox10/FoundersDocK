'use client';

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
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../../components/ApiErrorBanner';
import { apiFetch, ApiClientError } from '../../../../lib/api';
import { safeExternalUrl } from '../../../../lib/url';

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
    } catch (err) {
      setError(err);
    } finally {
      setConnecting(false);
    }
  }

  const safeWebsite = safeExternalUrl(profile?.websiteUrl);
  const safePortfolio = safeExternalUrl(profile?.portfolioUrl);

  const isNotFoundOrForbidden =
    error instanceof ApiClientError && (error.status === 404 || error.status === 403);

  return (
    <div className="space-y-6">
      <PageHeader
        title={profile ? profile.displayName : identifier ? `@${identifier}` : 'Builder Profile'}
        description="Public INNOVANTA 2.0 builder credibility card."
        badge={<Badge tone="blue">PUBLIC PROFILE</Badge>}
        actions={
          <Link href="/discover">
            <Button size="sm" variant="outline">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Discover</span>
            </Button>
          </Link>
        }
      />

      {connectMessage ? (
        <StateNotice kind="success" title="Connection update" description={connectMessage} />
      ) : null}

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : isNotFoundOrForbidden ? (
        <StateNotice
          kind="info"
          title={error.status === 403 ? 'Profile restricted' : 'Profile not found'}
          description={
            error.status === 403
              ? 'This builder profile is private or limited to accepted connections.'
              : `No public builder profile matched "${identifier}".`
          }
        />
      ) : error && !profile ? (
        <ApiErrorBanner error={error} title="Profile notice" />
      ) : profile ? (
        <div className="space-y-6">
          {error ? <ApiErrorBanner error={error} title="Connection notice" /> : null}

          <Card tone="accent" className="space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-4">
                <Avatar name={profile.displayName} size="lg" />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-xl font-semibold text-slate-900">
                      {profile.displayName}
                    </h2>
                    {profile.username ? (
                      <span className="font-mono text-xs text-sky-800">@{profile.username}</span>
                    ) : null}
                    <Badge tone="neutral">{profile.user?.role ?? 'MEMBER'}</Badge>
                  </div>
                  <p className="break-words text-sm font-medium text-slate-700">
                    {profile.headline ?? 'Builder on INNOVANTA 2.0'}
                  </p>
                  {profile.location ? (
                    <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{profile.location}</span>
                    </p>
                  ) : null}
                </div>
              </div>

              <Button size="sm" disabled={connecting} onClick={() => void handleConnect()}>
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{connecting ? 'Sending...' : 'Connect'}</span>
              </Button>
            </div>

            {profile.bio ? (
              <p className="break-words text-sm leading-relaxed text-slate-700">{profile.bio}</p>
            ) : null}

            {safeWebsite || safePortfolio ? (
              <div className="flex flex-wrap gap-2">
                {safeWebsite ? (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-slate-50"
                  >
                    <span>Website</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
                {safePortfolio ? (
                  <a
                    href={safePortfolio}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-slate-50"
                  >
                    <span>Portfolio</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            ) : null}
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card className="space-y-3">
              <h3 className="text-base font-semibold text-slate-900">Skills & Focus Areas</h3>
              {profile.skills.length === 0 && profile.interests.length === 0 ? (
                <p className="text-xs text-slate-500">No public skills or interests listed yet.</p>
              ) : (
                <div className="space-y-3">
                  {profile.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.skills.map((skill) => (
                        <Badge key={skill} tone="blue">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  {profile.interests.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.interests.map((interest) => (
                        <Badge key={interest} tone="lavender">
                          {interest}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </Card>

            <Card tone="subtle" className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <h3 className="text-base font-semibold text-slate-900">Proof-of-Impact Graph</h3>
                </div>
                <Badge tone="cyan" className="tabular-nums">
                  {impact?.totalReputationPoints ?? 0} Rep
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                  <p className="text-base font-semibold tabular-nums text-slate-900">
                    {impact?.verifiedFeedbackCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Verified Findings</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                  <p className="text-base font-semibold tabular-nums text-slate-900">
                    {impact?.shippedImprovementsLinkedCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Fixes Influenced</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white p-2.5">
                  <p className="text-base font-semibold tabular-nums text-slate-900">
                    {impact?.retestedImprovementsCount ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-500">Retests</p>
                </div>
              </div>
              {impact && impact.events.length > 0 ? (
                <ul className="space-y-1.5">
                  {impact.events.slice(0, 5).map((ev) => (
                    <li
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <span className="min-w-0 truncate text-slate-700">
                        <strong className="text-slate-900">{ev.project.name}</strong> ·{' '}
                        {ev.submission?.mission.title ?? ev.improvement?.title ?? ev.campaign.title}
                      </span>
                      <Badge tone="success">+{ev.points}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs leading-relaxed text-slate-600">
                  No verified Validation Lab proof events recorded yet.
                </p>
              )}
            </Card>
          </div>
        </div>
      ) : (
        <StateNotice
          kind="empty"
          title="Missing profile handle"
          description="Provide a valid builder username in the URL (e.g. /u/alice)."
        />
      )}
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Copy,
  FolderPlus,
  Layers,
  ShieldCheck,
  TicketCheck,
  Users,
} from 'lucide-react';
import type { CohortListResponse, CohortSummaryDto, JoinCohortResponse } from '@innovanta/api-contracts';
import {
  AuthPromptCard,
  Badge,
  Button,
  Card,
  EmptyState,
  FeedCardSkeleton,
  Input,
  PageHeader,
  StateNotice,
  Textarea,
} from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { InfoTooltip } from '../../../components/InfoTooltip';
import { useToast } from '../../../components/ToastProvider';
import { apiFetch, formatApiError, isAuthRequiredError } from '../../../lib/api';

interface ProjectOption {
  id: string;
  name: string;
  stage: string;
  members?: Array<{ userId: string; role: string }>;
}

export default function CohortsPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [authError, setAuthError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);

  const [cohorts, setCohorts] = useState<CohortSummaryDto[]>([]);
  const [ownedProjects, setOwnedProjects] = useState<ProjectOption[]>([]);

  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const [inviteCode, setInviteCode] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [joining, setJoining] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await apiFetch<{ userId: string }>('/profiles/me');
      setAuthenticated(true);
      setAuthError(null);

      const [cohortsRes, projectsRes] = await Promise.all([
        apiFetch<CohortListResponse>('/cohorts'),
        apiFetch<{ items: ProjectOption[] }>('/projects?limit=50'),
      ]);

      setCohorts(cohortsRes.items);
      const ownerProjects = projectsRes.items.filter((p) =>
        p.members?.some((m) => m.userId === me.userId && m.role === 'OWNER'),
      );
      setOwnedProjects(ownerProjects);
      if (ownerProjects[0] && !selectedProjectId) {
        setSelectedProjectId(ownerProjects[0].id);
      }
    } catch (err) {
      if (isAuthRequiredError(err)) {
        setAuthenticated(false);
        setAuthError(err);
      } else {
        setError(err);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateCohort(e: FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setError(null);
    try {
      const created = await apiFetch<CohortSummaryDto>('/cohorts', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          organization: organization.trim(),
          description: description.trim() || undefined,
        }),
      });
      setCohorts((prev) => [created, ...prev]);
      setName('');
      setOrganization('');
      setDescription('');
      pushToast({
        title: `Cohort launched · Code ${created.inviteCode ?? ''}`,
        description: 'Share the invite code with teams to onboard them in one click.',
        tone: 'proof',
      });
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinCohort(e: FormEvent) {
    e.preventDefault();
    if (joining || !selectedProjectId) return;
    setJoining(true);
    setError(null);
    try {
      const res = await apiFetch<JoinCohortResponse>('/cohorts/join', {
        method: 'POST',
        body: JSON.stringify({
          inviteCode: inviteCode.trim().toUpperCase(),
          projectId: selectedProjectId,
        }),
      });
      setInviteCode('');
      pushToast({
        title: res.alreadyJoined
          ? `Already enrolled in ${res.cohort.name}`
          : `Enrolled in ${res.cohort.name}`,
        description: 'Redirecting to your cohort leaderboard.',
        tone: 'proof',
      });
      router.push(`/cohorts/${encodeURIComponent(res.cohort.slug)}`);
    } catch (err) {
      setError(err);
      pushToast({
        title: 'Could not join cohort',
        description: formatApiError(err),
        tone: 'error',
      });
    } finally {
      setJoining(false);
    }
  }

  async function copyInvite(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      pushToast({
        title: `Invite code copied: ${code}`,
        description: 'Teams can paste this on /cohorts to enroll their project.',
        tone: 'proof',
      });
    } catch {
      pushToast({ title: `Invite code: ${code}`, tone: 'default' });
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cohorts & Batch Sprints"
        description="Launch a shared validation sprint for hackathons, college E-Cells, and incubators, then rank every team by live Proof-of-Impact velocity."
        badge={
          <div className="flex items-center gap-1.5">
            <Badge tone="default" dot>
              {cohorts.length > 0 ? `${cohorts.length} Cohorts` : 'Batch Distribution'}
            </Badge>
            <InfoTooltip
              topic="Cohorts"
              explanation="A shared space for college clubs, hackathons, or startup batches to track every team's progress together."
              tip="Tip: Organizers share 1 short invite code so all teams join in seconds."
            />
          </div>
        }
        actions={
          <Link href="/leaderboard">
            <Button size="sm" variant="secondary">
              <span>Global Leaderboard</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      <ApiErrorBanner error={error} title="Cohort notice" />

      {loading ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : !authenticated && authError ? (
        <AuthPromptCard
          title="Sign in to launch or join a Cohort"
          description="Organizers get an instant invite code (FDK-XXXXXX) and live Judge Leaderboard; startup teams join in 10 seconds using their workspace project."
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Launch Cohort Panel */}
            <Card tone="raised" className="flex h-full flex-col justify-between space-y-4 border-accent/30">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Launch a Cohort (E-Cell / Hackathon / Incubator)
                  </h2>
                  <p className="text-xs text-inkMuted">
                    Spin up an organizer leaderboard and one shareable invite code in 30 seconds.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleCreateCohort(e)} className="space-y-3">
                <Input
                  id="cohort-name"
                  label="Cohort or Hackathon Name"
                  type="text"
                  required
                  minLength={3}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Campus Winter Build 2026"
                />

                <Input
                  id="cohort-org"
                  label="Organization / E-Cell / Incubator"
                  type="text"
                  required
                  minLength={2}
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g., IIT Delhi E-Cell"
                />

                <Textarea
                  id="cohort-desc"
                  label="Evaluation Notes (optional)"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Pre-demo-day usability and real-world bug triage sprint."
                />

                <Button type="submit" size="sm" variant="primary" disabled={creating}>
                  {creating ? 'Creating Cohort...' : 'Create Cohort & Generate Invite Code'}
                </Button>
              </form>
            </Card>

            {/* Join Cohort Panel */}
            <Card className="space-y-4">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText">
                  <TicketCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Join a Cohort with Invite Code
                  </h2>
                  <p className="text-xs text-inkMuted">
                    Enter the code shared by your organizer and select your owned team project.
                  </p>
                </div>
              </div>

              {ownedProjects.length === 0 ? (
                <StateNotice
                  kind="info"
                  title="Create a team project first"
                  description="Only project owners can enroll a startup or hackathon project into a cohort."
                  action={
                    <Link href="/workspace?new=1">
                      <Button size="sm" variant="primary">
                        <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Create Project</span>
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <form onSubmit={(e) => void handleJoinCohort(e)} className="space-y-3">
                  <Input
                    id="join-code"
                    label="Cohort Invite Code"
                    type="text"
                    required
                    minLength={4}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="FDK-XXXXXX"
                    className="font-mono uppercase"
                  />

                  <div>
                    <label htmlFor="join-project" className="block text-xs font-medium text-ink">
                      Owned Project to Enroll
                    </label>
                    <select
                      id="join-project"
                      required
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {ownedProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.stage})
                        </option>
                      ))}
                    </select>
                  </div>

                  <Button type="submit" size="sm" variant="primary" disabled={joining}>
                    {joining ? 'Enrolling Team...' : 'Enroll Project in Cohort'}
                  </Button>
                </form>
              )}
            </Card>
          </div>

          {/* Active Cohorts List */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-accentText" aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink">
                  Active Cohorts ({cohorts.length})
                </h2>
              </div>
              <Badge tone="muted" dot>
                Live Judge Leaderboards
              </Badge>
            </div>

            {cohorts.length === 0 ? (
              <EmptyState
                variant="sprint"
                title="No cohorts yet"
                description="Launch a cohort above for your hackathon or E-Cell, or join an existing cohort with an organizer code."
                action={
                  <Link href="/validate">
                    <Button size="sm" variant="secondary">
                      Explore Validation Lab
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-3.5 md:grid-cols-2">
                {cohorts.map((c, idx) => (
                  <CalmReveal key={c.id} delay={Math.min(idx * 0.03, 0.12)}>
                    <Card
                      interactive
                      spotlight
                      tone="raised"
                      className="flex h-full flex-col justify-between gap-3 p-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="default">{c.organization}</Badge>
                          {c.isOwner ? (
                            <Badge tone="accent" dot>
                              Organizer
                            </Badge>
                          ) : (
                            <Badge tone="muted">Enrolled</Badge>
                          )}
                          <Badge tone="muted">
                            {c.teamsCount} {c.teamsCount === 1 ? 'Team' : 'Teams'}
                          </Badge>
                        </div>
                        <h3 className="text-base font-semibold text-ink">{c.name}</h3>
                        {c.description ? (
                          <p className="line-clamp-2 text-xs text-inkMuted">{c.description}</p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        {c.inviteCode ? (
                          <button
                            type="button"
                            onClick={() => void copyInvite(c.inviteCode!)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border bg-surface px-3 font-mono text-xs font-semibold text-ink transition-colors hover:border-borderStrong hover:bg-accentSoft"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>{c.inviteCode}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-proofText">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Verified Participant
                          </span>
                        )}

                        <Link href={`/cohorts/${encodeURIComponent(c.slug)}`}>
                          <Button size="sm" variant="primary">
                            <span>Judge Leaderboard</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </Link>
                      </div>
                    </Card>
                  </CalmReveal>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

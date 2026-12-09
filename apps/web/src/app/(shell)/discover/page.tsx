'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Clock,
  FlaskConical,
  FolderKanban,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  LoadMoreBar,
  MOTION_CURVE,
  MOTION_SPRING,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
  Tabs,
} from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { EmptyStateCard } from '../../../components/EmptyStateCard';
import { InfoTooltip } from '../../../components/InfoTooltip';
import { ProjectLassoCanvas } from '../../../components/discover/ProjectLassoCanvas';
import { useToast } from '../../../components/ToastProvider';
import {
  ApiClientError,
  apiFetch,
  buildQueryPath,
  formatApiError,
  type CursorPage,
} from '../../../lib/api';
import { safeExternalUrl } from '../../../lib/url';
import { siteConfig } from '../../../config/site';

type DiscoverTab = 'builders' | 'projects' | 'opportunities';
type ProjectViewMode = 'list' | 'grid' | 'lasso';
type OpportunityType = 'COLLABORATION' | 'FUNDING' | 'MENTORSHIP' | 'GRANT' | 'HIRING';

interface ViewerProfile {
  userId: string;
  skills: string[];
  interests: string[];
  location?: string | null;
}

interface BuilderCard {
  id: string;
  userId: string;
  username?: string | null;
  displayName: string;
  headline?: string | null;
  bio?: string | null;
  skills: string[];
  interests: string[];
  location?: string | null;
  websiteUrl?: string | null;
  portfolioUrl?: string | null;
  visibility: 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE';
  user?: { id: string; role: string };
}

interface ProjectDiscoveryCard {
  id: string;
  name: string;
  slug: string;
  description: string;
  stage: JourneyStage;
  status: string;
  isPrivate: boolean;
  requiredRoles: string[];
  updatedAt: string;
  members?: Array<{
    id: string;
    userId: string;
    role: string;
    user?: { id: string; profile?: { displayName: string } | null };
  }>;
  _count?: { tasks: number; milestones: number };
}

interface OpportunityDiscoveryCard {
  id: string;
  posterId: string;
  title: string;
  description: string;
  type: OpportunityType;
  status: string;
  closesAt?: string | null;
  createdAt: string;
  poster?: { id: string; profile?: { displayName: string } | null };
  _count?: { applications: number };
}

type BuilderConnectionState = 'connected' | 'pending_outgoing' | 'pending_incoming';

interface ConnectionsListPayload {
  accepted: Array<{ requesterId: string; recipientId: string }>;
  incoming: Array<{ requesterId: string; recipientId: string }>;
  outgoing: Array<{ requesterId: string; recipientId: string }>;
}

type PreviewEntity =
  | { kind: 'builder'; item: BuilderCard }
  | { kind: 'project'; item: ProjectDiscoveryCard }
  | { kind: 'opportunity'; item: OpportunityDiscoveryCard };

const OPPORTUNITY_TYPES: OpportunityType[] = [
  'COLLABORATION',
  'FUNDING',
  'MENTORSHIP',
  'GRANT',
  'HIRING',
];

const PROJECT_STAGES: JourneyStage[] = ['IDEA', 'CONNECT', 'BUILD', 'LAUNCH', 'GROW'];

function normalizeSet(values: string[] | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const raw of values ?? []) {
    const clean = raw.trim();
    if (clean) map.set(clean.toLowerCase(), clean);
  }
  return map;
}

export default function DiscoverPage() {
  const { pushToast } = useToast();
  const prefersReduced = useReducedMotion();

  const [tab, setTab] = useState<DiscoverTab>('builders');
  const [projectView, setProjectView] = useState<ProjectViewMode>('grid');
  const [isBelowLassoBreakpoint, setIsBelowLassoBreakpoint] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [previewEntity, setPreviewEntity] = useState<PreviewEntity | null>(null);

  const [q, setQ] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [stageFilter, setStageFilter] = useState<JourneyStage | ''>('');
  const [opportunityTypeFilter, setOpportunityTypeFilter] = useState<OpportunityType | ''>('');

  const [viewer, setViewer] = useState<ViewerProfile | null>(null);
  const [builders, setBuilders] = useState<BuilderCard[]>([]);
  const [projects, setProjects] = useState<ProjectDiscoveryCard[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityDiscoveryCard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [connectionsByUserId, setConnectionsByUserId] = useState<
    Record<string, BuilderConnectionState>
  >({});
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(
      `(max-width: ${siteConfig.lasso.mobileBreakpointPx - 1}px)`,
    );
    const syncBreakpoint = () => setIsBelowLassoBreakpoint(media.matches);
    syncBreakpoint();
    media.addEventListener('change', syncBreakpoint);
    return () => media.removeEventListener('change', syncBreakpoint);
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setFilterDrawerOpen(false);
        setPreviewEntity(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    async function preload() {
      const [viewerRes, projectsRes, oppsRes, connectionsRes] = await Promise.allSettled([
        apiFetch<ViewerProfile>('/profiles/me'),
        apiFetch<{ items: ProjectDiscoveryCard[] }>('/projects'),
        apiFetch<{ items: OpportunityDiscoveryCard[] }>('/opportunities'),
        apiFetch<ConnectionsListPayload>('/connections?limit=50'),
      ]);
      if (!active) return;
      const viewerId = viewerRes.status === 'fulfilled' ? viewerRes.value.userId : undefined;
      if (viewerRes.status === 'fulfilled') setViewer(viewerRes.value);
      if (projectsRes.status === 'fulfilled') setProjects(projectsRes.value.items);
      if (oppsRes.status === 'fulfilled') setOpportunities(oppsRes.value.items);
      if (connectionsRes.status === 'fulfilled') {
        const nextMap: Record<string, BuilderConnectionState> = {};
        for (const item of connectionsRes.value.accepted ?? []) {
          const peerId = viewerId && item.requesterId === viewerId ? item.recipientId : item.requesterId;
          if (peerId && peerId !== viewerId) nextMap[peerId] = 'connected';
          if (viewerId && item.recipientId !== viewerId) nextMap[item.recipientId] = 'connected';
        }
        for (const item of connectionsRes.value.outgoing ?? []) {
          if (item.recipientId && !nextMap[item.recipientId]) {
            nextMap[item.recipientId] = 'pending_outgoing';
          }
        }
        for (const item of connectionsRes.value.incoming ?? []) {
          if (item.requesterId && !nextMap[item.requesterId]) {
            nextMap[item.requesterId] = 'pending_incoming';
          }
        }
        setConnectionsByUserId(nextMap);
      }
    }
    void preload();
    return () => {
      active = false;
    };
  }, []);

  async function loadTab(
    activeTab = tab,
    query = q,
    stageVal = stageFilter,
    cursor?: string,
  ) {
    if (cursor) setLoadingMore(true);
    else setLoading(true);
    setError(null);
    if (!cursor) setSuccessMessage(null);

    try {
      if (activeTab === 'builders') {
        const path = buildQueryPath('/profiles', {
          q: query.trim() || undefined,
          cursor,
        });
        const res = await apiFetch<CursorPage<BuilderCard>>(path);
        setBuilders((prev) =>
          cursor
            ? [...prev, ...res.items.filter((item) => !prev.some((p) => p.id === item.id))]
            : res.items,
        );
        setNextCursor(res.nextCursor ?? null);
      } else if (activeTab === 'projects') {
        const path = buildQueryPath('/projects', {
          q: query.trim() || undefined,
          stage: stageVal || undefined,
        });
        const res = await apiFetch<{ items: ProjectDiscoveryCard[] }>(path);
        setProjects(res.items);
        setNextCursor(null);
      } else {
        const path = buildQueryPath('/opportunities', {
          q: query.trim() || undefined,
        });
        const res = await apiFetch<{ items: OpportunityDiscoveryCard[] }>(path);
        setOpportunities(res.items);
        setNextCursor(null);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    void loadTab(tab, q, stageFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function handleConnect(recipientId: string) {
    if (connectingId || (viewer?.userId && viewer.userId === recipientId)) return;
    const existingStatus = connectionsByUserId[recipientId];
    if (existingStatus === 'connected' || existingStatus === 'pending_outgoing') return;

    setError(null);
    setSuccessMessage(null);
    setConnectingId(recipientId);
    setConnectionsByUserId((prev) => ({ ...prev, [recipientId]: 'pending_outgoing' }));

    try {
      await apiFetch('/connections', {
        method: 'POST',
        body: JSON.stringify({ recipientId }),
      });
      setSuccessMessage('Connection request sent.');
      pushToast({
        title: 'Connection request sent',
        description: 'The builder will see your request in Network.',
        tone: 'proof',
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'CONNECTION_ALREADY_EXISTS') {
        setConnectionsByUserId((prev) => ({ ...prev, [recipientId]: 'pending_outgoing' }));
      } else {
        setConnectionsByUserId((prev) => {
          const next = { ...prev };
          if (existingStatus) next[recipientId] = existingStatus;
          else delete next[recipientId];
          return next;
        });
      }
      setError(err);
      pushToast({
        title: 'Could not send connection request',
        description: formatApiError(err),
        tone: 'error',
      });
    } finally {
      setConnectingId(null);
    }
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    setFilterDrawerOpen(false);
    void loadTab(tab, q, stageFilter);
  }

  function clearFilters() {
    setSkillFilter('');
    setRoleFilter('');
    setLocationFilter('');
    setStageFilter('');
    setOpportunityTypeFilter('');
  }

  const viewerSkills = useMemo(() => normalizeSet(viewer?.skills), [viewer?.skills]);
  const viewerInterests = useMemo(() => normalizeSet(viewer?.interests), [viewer?.interests]);
  const viewerLocationLower = viewer?.location?.trim().toLowerCase() ?? '';

  const visibleBuilders = useMemo(
    () => (viewer?.userId ? builders.filter((b) => b.userId !== viewer.userId) : builders),
    [builders, viewer?.userId],
  );

  const quickSkillChips = useMemo(() => {
    const counts = new Map<string, number>();
    if (tab === 'builders') {
      for (const person of visibleBuilders) {
        for (const s of person.skills) {
          const clean = s.trim();
          if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
        }
      }
    } else if (tab === 'projects') {
      for (const proj of projects) {
        for (const role of proj.requiredRoles) {
          const clean = role.trim();
          if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
        }
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name]) => name);
  }, [tab, visibleBuilders, projects]);

  const filteredBuilders = useMemo(() => {
    const sk = skillFilter.trim().toLowerCase();
    const rl = roleFilter.trim().toLowerCase();
    const lc = locationFilter.trim().toLowerCase();

    return visibleBuilders.filter((person) => {
      if (
        sk &&
        !person.skills.some((s) => s.toLowerCase().includes(sk)) &&
        !person.interests.some((i) => i.toLowerCase().includes(sk))
      ) {
        return false;
      }
      if (
        rl &&
        !(person.headline ?? '').toLowerCase().includes(rl) &&
        !(person.bio ?? '').toLowerCase().includes(rl) &&
        !(person.user?.role ?? '').toLowerCase().includes(rl)
      ) {
        return false;
      }
      if (lc && !(person.location ?? '').toLowerCase().includes(lc)) {
        return false;
      }
      return true;
    });
  }, [visibleBuilders, skillFilter, roleFilter, locationFilter]);

  const filteredProjects = useMemo(() => {
    const sk = skillFilter.trim().toLowerCase();
    const rl = roleFilter.trim().toLowerCase();

    return projects.filter((proj) => {
      if (stageFilter && proj.stage !== stageFilter) return false;
      if (
        sk &&
        !proj.requiredRoles.some((r) => r.toLowerCase().includes(sk)) &&
        !proj.description.toLowerCase().includes(sk) &&
        !proj.name.toLowerCase().includes(sk)
      ) {
        return false;
      }
      if (
        rl &&
        !proj.requiredRoles.some((r) => r.toLowerCase().includes(rl)) &&
        !proj.description.toLowerCase().includes(rl)
      ) {
        return false;
      }
      return true;
    });
  }, [projects, stageFilter, skillFilter, roleFilter]);

  const filteredOpportunities = useMemo(() => {
    const sk = skillFilter.trim().toLowerCase();
    return opportunities.filter((opp) => {
      if (opportunityTypeFilter && opp.type !== opportunityTypeFilter) return false;
      if (
        sk &&
        !opp.title.toLowerCase().includes(sk) &&
        !opp.description.toLowerCase().includes(sk)
      ) {
        return false;
      }
      return true;
    });
  }, [opportunities, opportunityTypeFilter, skillFilter]);

  function getBuilderMatchReasons(person: BuilderCard): string[] {
    if (!viewer || person.userId === viewer.userId) return [];
    const reasons: string[] = [];
    for (const s of person.skills) {
      const key = s.trim().toLowerCase();
      if (key && viewerSkills.has(key)) {
        reasons.push(`Shared skill: ${s.trim()}`);
        break;
      }
    }
    if (
      reasons.length === 0 &&
      person.interests.some((i) => viewerInterests.has(i.trim().toLowerCase()))
    ) {
      const matched = person.interests.find((i) => viewerInterests.has(i.trim().toLowerCase()));
      if (matched) reasons.push(`Shared interest: ${matched.trim()}`);
    }
    if (
      viewerLocationLower &&
      person.location &&
      person.location.trim().toLowerCase() === viewerLocationLower
    ) {
      reasons.push(`Same location: ${person.location.trim()}`);
    }
    return reasons;
  }

  function getProjectMatchReasons(proj: ProjectDiscoveryCard): string[] {
    if (!viewer) return [];
    const reasons: string[] = [];
    for (const role of proj.requiredRoles) {
      const low = role.trim().toLowerCase();
      if (!low) continue;
      const skillHit = Array.from(viewerSkills.values()).find(
        (s) => s.toLowerCase().includes(low) || low.includes(s.toLowerCase()),
      );
      if (skillHit) {
        reasons.push(`Matches needed role: ${role.trim()}`);
        break;
      }
    }
    if (reasons.length === 0) {
      const descLower = proj.description.toLowerCase();
      const skillMatch = Array.from(viewerSkills.values()).find((s) =>
        descLower.includes(s.toLowerCase()),
      );
      if (skillMatch) {
        reasons.push(`Shared skill: ${skillMatch}`);
      }
    }
    return reasons;
  }

  function getOpportunityMatchReasons(opp: OpportunityDiscoveryCard): string[] {
    if (!viewer) return [];
    const text = `${opp.title} ${opp.description}`.toLowerCase();
    const skillMatch = Array.from(viewerSkills.values()).find((s) =>
      text.includes(s.toLowerCase()),
    );
    return skillMatch ? [`Shared skill: ${skillMatch}`] : [];
  }

  const hasActiveLocalFilters = Boolean(
    skillFilter || roleFilter || locationFilter || stageFilter || opportunityTypeFilter,
  );

  function renderFilterSidebarContent() {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-inkMuted">
            Filters
          </h2>
          {hasActiveLocalFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-accentText hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Clear all
            </button>
          ) : null}
        </div>

        <form onSubmit={handleSearch} className="space-y-2">
          <Input
            type="search"
            label={`Search ${tab}`}
            placeholder={`Search ${tab}...`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <Button type="submit" size="sm" variant="primary" className="w-full">
            Search
          </Button>
        </form>

        <div className="space-y-3 border-t border-border pt-3">
          <Input
            type="text"
            label={tab === 'projects' ? 'Skill or needed role' : 'Skill or topic'}
            placeholder={
              tab === 'projects'
                ? 'Filter by skill or needed role...'
                : 'Filter by skill or topic...'
            }
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
          />

          {tab !== 'opportunities' ? (
            <Input
              type="text"
              label="Role or focus"
              placeholder={
                tab === 'builders'
                  ? 'Filter by role / headline focus...'
                  : 'Filter by required team role...'
              }
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            />
          ) : null}

          {tab === 'builders' ? (
            <Input
              type="text"
              label="Location"
              placeholder="Filter by location..."
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
            />
          ) : null}

          {tab === 'projects' ? (
            <div className="space-y-1.5">
              <label htmlFor="discover-stage-filter" className="block text-xs font-medium text-ink">
                Stage
              </label>
              <select
                id="discover-stage-filter"
                aria-label="Filter projects by stage"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as JourneyStage | '')}
                className="min-h-[40px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <option value="">All stages</option>
                {PROJECT_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {tab === 'opportunities' ? (
            <div className="space-y-1.5">
              <label htmlFor="discover-opp-filter" className="block text-xs font-medium text-ink">
                Opportunity type
              </label>
              <select
                id="discover-opp-filter"
                aria-label="Filter opportunities by type"
                value={opportunityTypeFilter}
                onChange={(e) => setOpportunityTypeFilter(e.target.value as OpportunityType | '')}
                className="min-h-[40px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <option value="">All opportunity types</option>
                {OPPORTUNITY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {quickSkillChips.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-inkMuted">
              Quick skills
            </span>
            <div className="flex flex-wrap gap-1.5">
              {quickSkillChips.map((chip) => {
                const active = skillFilter.trim().toLowerCase() === chip.toLowerCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setSkillFilter(active ? '' : chip)}
                    className={`min-h-[30px] rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      active
                        ? 'border-accent bg-accentSolid text-accentFg'
                        : 'border-border bg-surfaceRaised text-ink hover:border-borderStrong'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  function renderProjectsEmptyState() {
    return (
      <EmptyStateCard
        variant="discover"
        title="No matching public projects found"
        description="Widen your stage or role filters, or spin up a fresh workspace to invite testers."
        action={
          hasActiveLocalFilters ? (
            <Button size="sm" variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : (
            <Link href="/workspace?new=1">
              <Button size="sm" variant="primary">
                Create Project
              </Button>
            </Link>
          )
        }
      />
    );
  }

  function renderProjectGrid() {
    if (filteredProjects.length === 0) {
      return renderProjectsEmptyState();
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {filteredProjects.map((proj) => {
          const reasons = getProjectMatchReasons(proj);
          return (
            <motion.div
              key={proj.id}
              layoutId={`discover-project-${proj.id}`}
              className="group h-full"
            >
              <Card
                interactive
                spotlight
                className="flex h-full flex-col justify-between gap-4 transition-transform duration-200 group-hover:scale-[1.005]"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText transition-transform duration-200 group-hover:scale-[1.04]">
                          <FolderKanban className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h2 className="break-words text-base font-semibold text-ink">
                          {proj.name}
                        </h2>
                      </div>
                      <p className="mt-1 break-all font-mono text-xs text-inkMuted">/{proj.slug}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="default">{proj.stage}</Badge>
                      {reasons[0] ? (
                        <Badge tone="accent" dot>
                          {reasons[0]}
                        </Badge>
                      ) : (
                        <Badge tone="muted">{proj.status}</Badge>
                      )}
                    </div>
                  </div>

                  <p className="line-clamp-1 break-words text-sm leading-relaxed text-inkMuted">
                    {proj.description}
                  </p>

                  {proj.requiredRoles.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-inkMuted">Needed roles:</span>
                      {proj.requiredRoles.slice(0, 3).map((role) => (
                        <Badge key={role} tone="muted">
                          {role}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="inline-flex items-center gap-1 text-xs text-inkMuted">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {proj.members?.length ?? 0} members
                    {proj._count ? ` · ${proj._count.tasks} tasks` : ''}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setPreviewEntity({ kind: 'project', item: proj })}
                    >
                      Preview
                    </Button>
                    <Link href="/validate">
                      <Button size="sm" variant="primary">
                        <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Test this</span>
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Discover"
        description="Find builders, active project teams, and open opportunities matched transparently on real skills and location."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleBuilders.length > 0 ? (
              <Badge tone="default" dot>
                {visibleBuilders.length} {visibleBuilders.length === 1 ? 'Builder' : 'Builders'}
              </Badge>
            ) : null}
            {projects.length > 0 ? (
              <Badge tone="muted" dot>
                {projects.length} {projects.length === 1 ? 'Project' : 'Projects'}
              </Badge>
            ) : null}
            {opportunities.length > 0 ? (
              <Badge tone="accent" dot>
                {opportunities.length}{' '}
                {opportunities.length === 1 ? 'Opportunity' : 'Opportunities'}
              </Badge>
            ) : null}
            {visibleBuilders.length === 0 && projects.length === 0 && opportunities.length === 0 ? (
              <Badge tone="default" dot>
                Live Directory
              </Badge>
            ) : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="lg:hidden"
              onClick={() => setFilterDrawerOpen(true)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filters{hasActiveLocalFilters ? ' (Active)' : ''}</span>
            </Button>
            <Link href="/workspace?new=1">
              <Button size="sm" variant="primary">
                New Project
              </Button>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          layoutId="discover-category-tabs"
          ariaLabel="Discovery categories"
          activeId={tab}
          onChange={(id) => setTab(id as DiscoverTab)}
          tabs={[
            { id: 'builders', label: `Builders (${visibleBuilders.length})` },
            { id: 'projects', label: `Projects (${projects.length})` },
            { id: 'opportunities', label: `Opportunities (${opportunities.length})` },
          ]}
        />
      </div>

      <ApiErrorBanner error={error} title="Discovery notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Discovery update" description={successMessage} />
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Desktop Sidebar Filters */}
        <aside aria-label="Discover filters" className="hidden lg:block">
          <Card className="sticky top-20 p-4">
            {renderFilterSidebarContent()}
          </Card>
        </aside>

        {/* Results Column */}
        <div className="min-w-0 space-y-4">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2" aria-label={`Loading ${tab}`}>
              <ProfileHeaderSkeleton />
              <ProfileHeaderSkeleton />
              <ProfileHeaderSkeleton />
              <ProfileHeaderSkeleton />
            </div>
          ) : tab === 'builders' ? (
            filteredBuilders.length === 0 ? (
              <EmptyStateCard
                variant="discover"
                title="No matching builders found"
                description="Adjust your skill, role, or location filters, or invite fellow builders to publish public profiles."
                action={
                  hasActiveLocalFilters ? (
                    <Button size="sm" variant="secondary" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : (
                    <Link href="/profile">
                      <Button size="sm" variant="primary">
                        View Your Profile
                      </Button>
                    </Link>
                  )
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {filteredBuilders.map((person) => {
                  const reasons = getBuilderMatchReasons(person);
                  const safeWeb = safeExternalUrl(person.portfolioUrl ?? person.websiteUrl);
                  const connStatus = connectionsByUserId[person.userId];
                  const isSending = connectingId === person.userId;
                  return (
                    <motion.div
                      key={person.id}
                      layoutId={`discover-builder-${person.id}`}
                      className="group h-full"
                    >
                      <Card
                        interactive
                        spotlight
                        className="flex h-full flex-col justify-between gap-4 transition-transform duration-200 group-hover:scale-[1.005]"
                      >
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-3">
                              <Avatar name={person.displayName} size="md" />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h2 className="truncate text-base font-semibold text-ink">
                                    {person.displayName}
                                  </h2>
                                  {person.username ? (
                                    <Link
                                      href={`/u/${encodeURIComponent(person.username)}`}
                                      className="font-mono text-xs text-inkMuted hover:text-ink hover:underline"
                                    >
                                      @{person.username}
                                    </Link>
                                  ) : null}
                                </div>
                                <p className="line-clamp-1 break-words text-sm text-inkMuted">
                                  {person.headline ?? 'Builder'}
                                </p>
                                {person.location ? (
                                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-inkMuted">
                                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    <span>{person.location}</span>
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            {reasons.length > 0 ? (
                              <Badge tone="accent" dot className="max-w-full">
                                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{reasons[0]}</span>
                              </Badge>
                            ) : (
                              <Badge tone="muted">{person.user?.role ?? 'MEMBER'}</Badge>
                            )}
                          </div>

                          {person.bio ? (
                            <p className="line-clamp-2 break-words text-sm leading-relaxed text-inkMuted">
                              {person.bio}
                            </p>
                          ) : null}

                          {reasons.length > 1 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {reasons.slice(1).map((reason) => (
                                <Badge key={reason} tone="accent">
                                  {reason}
                                </Badge>
                              ))}
                            </div>
                          ) : null}

                          {person.skills.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {person.skills.slice(0, 5).map((skill) => (
                                <Badge key={skill} tone="muted">
                                  {skill}
                                </Badge>
                              ))}
                            </div>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setPreviewEntity({ kind: 'builder', item: person })}
                            >
                              Preview
                            </Button>
                            {person.username ? (
                              <Link
                                href={`/u/${encodeURIComponent(person.username)}`}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surfaceRaised"
                              >
                                <span>Profile</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            ) : null}
                            {safeWeb ? (
                              <a
                                href={safeWeb}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-xs font-medium text-inkMuted transition-colors hover:bg-surfaceRaised hover:text-ink"
                              >
                                <span>Website</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            ) : null}
                          </div>

                          {connStatus === 'pending_incoming' ? (
                            <Link href="/network">
                              <Button size="sm" variant="accent">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Respond in Network</span>
                              </Button>
                            </Link>
                          ) : (
                            <Button
                              size="sm"
                              variant={
                                connStatus === 'connected' || connStatus === 'pending_outgoing'
                                  ? 'secondary'
                                  : 'primary'
                              }
                              disabled={
                                isSending ||
                                connStatus === 'connected' ||
                                connStatus === 'pending_outgoing'
                              }
                              onClick={() => void handleConnect(person.userId)}
                            >
                              {connStatus === 'connected' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : connStatus === 'pending_outgoing' ? (
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {isSending
                                  ? 'Sending...'
                                  : connStatus === 'connected'
                                    ? 'Connected'
                                    : connStatus === 'pending_outgoing'
                                      ? 'Request Sent'
                                      : 'Connect'}
                              </span>
                            </Button>
                          )}
                        </div>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )
          ) : tab === 'projects' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm font-medium text-inkMuted">
                    Explore public project teams via compact list, card grid, or freehand lasso canvas.
                  </p>
                  <InfoTooltip
                    topic="Lasso Filter"
                    explanation="Draw a circle around cards to compare builders side-by-side — or just type a skill in Filters."
                    tip="Tip: Works best on desktop or tablet screens."
                  />
                </div>
                <Tabs
                  layoutId="discover-project-view"
                  ariaLabel="Project view mode"
                  activeId={projectView}
                  onChange={(id) => setProjectView(id as ProjectViewMode)}
                  tabs={[
                    { id: 'list', label: 'List' },
                    { id: 'grid', label: 'Grid' },
                    { id: 'lasso', label: 'Lasso' },
                  ]}
                />
              </div>

              {projectView === 'lasso' ? (
                isBelowLassoBreakpoint ? (
                  <div className="space-y-3">
                    <Card className="space-y-1 p-4">
                      <p className="text-sm font-semibold text-ink">
                        Lasso needs a bigger screen
                      </p>
                      <p className="text-xs leading-relaxed text-inkMuted">
                        Showing Grid view on compact screens (under {siteConfig.lasso.mobileBreakpointPx}
                        px). Switch to a wider window or tablet to draw selection loops.
                      </p>
                    </Card>
                    {renderProjectGrid()}
                  </div>
                ) : (
                  <ProjectLassoCanvas projects={filteredProjects} viewerId={viewer?.userId} />
                )
              ) : filteredProjects.length === 0 ? (
                renderProjectsEmptyState()
              ) : projectView === 'list' ? (
                <div className="space-y-2.5">
                  {filteredProjects.map((proj) => {
                    const reasons = getProjectMatchReasons(proj);
                    return (
                      <motion.div
                        key={proj.id}
                        layoutId={`discover-project-${proj.id}`}
                        className="group"
                      >
                        <Card
                          interactive
                          spotlight
                          className="flex flex-col gap-3 p-4 transition-transform duration-200 group-hover:scale-[1.003] sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText">
                                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                              <h2 className="truncate text-sm font-semibold text-ink">
                                {proj.name}
                              </h2>
                              <span className="font-mono text-xs text-inkMuted">/{proj.slug}</span>
                              <Badge tone="default">{proj.stage}</Badge>
                              {reasons[0] ? (
                                <Badge tone="accent" dot>
                                  {reasons[0]}
                                </Badge>
                              ) : null}
                            </div>
                            <p className="line-clamp-1 text-sm text-inkMuted">{proj.description}</p>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs text-inkMuted">
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                              {proj.members?.length ?? 0} members
                              {proj._count ? ` · ${proj._count.tasks} tasks` : ''}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setPreviewEntity({ kind: 'project', item: proj })}
                            >
                              Preview
                            </Button>
                            <Link href="/validate">
                              <Button size="sm" variant="primary">
                                <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Test this</span>
                              </Button>
                            </Link>
                          </div>
                        </Card>
                      </motion.div>
                    );
                  })}
                </div>
              ) : (
                renderProjectGrid()
              )}
            </div>
          ) : filteredOpportunities.length === 0 ? (
            <EmptyStateCard
              variant="discover"
              title="No matching opportunities found"
              description="Select another opportunity type or post an open builder collaboration in Opportunities."
              action={
                hasActiveLocalFilters ? (
                  <Button size="sm" variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Link href="/opportunities">
                    <Button size="sm" variant="primary">
                      Post Opportunity
                    </Button>
                  </Link>
                )
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredOpportunities.map((opp) => {
                const reasons = getOpportunityMatchReasons(opp);
                return (
                  <motion.div
                    key={opp.id}
                    layoutId={`discover-opp-${opp.id}`}
                    className="group h-full"
                  >
                    <Card
                      interactive
                      spotlight
                      className="flex h-full flex-col justify-between gap-4 transition-transform duration-200 group-hover:scale-[1.005]"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText">
                                <Briefcase className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <h2 className="break-words text-base font-semibold text-ink">
                                {opp.title}
                              </h2>
                            </div>
                            <p className="mt-1 text-xs text-inkMuted">
                              Posted by {opp.poster?.profile?.displayName ?? 'Member'} ·{' '}
                              {new Date(opp.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone="default">{opp.type}</Badge>
                            {reasons[0] ? (
                              <Badge tone="accent" dot>
                                {reasons[0]}
                              </Badge>
                            ) : (
                              <Badge tone="muted">{opp.status}</Badge>
                            )}
                          </div>
                        </div>
                        <p className="line-clamp-1 break-words text-sm leading-relaxed text-inkMuted">
                          {opp.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        <span className="text-xs text-inkMuted">
                          {opp._count?.applications ?? 0} applications
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setPreviewEntity({ kind: 'opportunity', item: opp })}
                          >
                            Preview
                          </Button>
                          <Link href="/opportunities">
                            <Button size="sm" variant="primary">
                              <span>View & apply</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          )}

          {!loading && tab === 'builders' ? (
            <LoadMoreBar
              nextCursor={nextCursor}
              loadingMore={loadingMore}
              itemCount={visibleBuilders.length}
              onLoadMore={() => void loadTab('builders', q, stageFilter, nextCursor ?? undefined)}
              label="Load more builders"
              endLabel="All builders loaded"
              skeleton={<ProfileHeaderSkeleton />}
            />
          ) : null}
        </div>
      </div>

      {/* Mobile Slide-Over Filter Drawer */}
      <AnimatePresence>
        {filterDrawerOpen ? (
          <div className="fixed inset-0 z-50 flex justify-end lg:hidden" role="dialog" aria-modal="true" aria-label="Discover filters">
            <motion.button
              type="button"
              aria-label="Close filter drawer"
              onClick={() => setFilterDrawerOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              className="fixed inset-0 bg-bg/80 backdrop-blur-sm"
            />
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { x: '100%' }}
              animate={{ x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { x: '100%' }}
              transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
              className="relative z-10 h-full w-full max-w-xs overflow-y-auto border-l border-border bg-surface p-5 shadow-float"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">Filters</span>
                <button
                  type="button"
                  onClick={() => setFilterDrawerOpen(false)}
                  aria-label="Close filters"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-inkMuted hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {renderFilterSidebarContent()}
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Shared-Element layoutId Detail Expansion Modal */}
      <AnimatePresence>
        {previewEntity ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Item preview">
            <motion.button
              type="button"
              aria-label="Close preview"
              onClick={() => setPreviewEntity(null)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              className="fixed inset-0 bg-bg/80 backdrop-blur-sm"
            />
            <motion.div
              layoutId={
                previewEntity.kind === 'project'
                  ? `discover-project-${previewEntity.item.id}`
                  : previewEntity.kind === 'builder'
                    ? `discover-builder-${previewEntity.item.id}`
                    : `discover-opp-${previewEntity.item.id}`
              }
              transition={prefersReduced ? { duration: 0 } : { duration: 0.25, ease: MOTION_CURVE }}
              className="relative z-10 max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-surface p-6 shadow-float"
            >
              {previewEntity.kind === 'project' ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="default">{previewEntity.item.stage}</Badge>
                        <Badge tone="muted">{previewEntity.item.status}</Badge>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold text-ink">
                        {previewEntity.item.name}
                      </h2>
                      <p className="font-mono text-xs text-inkMuted">/{previewEntity.item.slug}</p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setPreviewEntity(null)}>
                      Close
                    </Button>
                  </div>
                  <p className="text-sm leading-relaxed text-inkMuted">
                    {previewEntity.item.description}
                  </p>
                  {previewEntity.item.requiredRoles.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {previewEntity.item.requiredRoles.map((role) => (
                        <Badge key={role} tone="muted">
                          {role}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <Link href="/workspace">
                      <Button variant="secondary" size="sm">
                        Open Workspace
                      </Button>
                    </Link>
                    <Link href="/validate">
                      <Button variant="primary" size="sm">
                        <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Test this</span>
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : previewEntity.kind === 'builder' ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={previewEntity.item.displayName} size="md" />
                      <div>
                        <h2 className="text-lg font-semibold text-ink">
                          {previewEntity.item.displayName}
                        </h2>
                        <p className="text-xs text-inkMuted">
                          {previewEntity.item.headline ?? 'Builder'}
                        </p>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setPreviewEntity(null)}>
                      Close
                    </Button>
                  </div>
                  {previewEntity.item.bio ? (
                    <p className="text-sm leading-relaxed text-inkMuted">
                      {previewEntity.item.bio}
                    </p>
                  ) : null}
                  {previewEntity.item.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {previewEntity.item.skills.map((skill) => (
                        <Badge key={skill} tone="muted">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    {previewEntity.item.username ? (
                      <Link href={`/u/${encodeURIComponent(previewEntity.item.username)}`}>
                        <Button variant="secondary" size="sm">
                          Open Profile
                        </Button>
                      </Link>
                    ) : null}
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={
                        connectingId === previewEntity.item.userId ||
                        connectionsByUserId[previewEntity.item.userId] === 'connected' ||
                        connectionsByUserId[previewEntity.item.userId] === 'pending_outgoing'
                      }
                      onClick={() => void handleConnect(previewEntity.item.userId)}
                    >
                      {connectionsByUserId[previewEntity.item.userId] === 'connected'
                        ? 'Connected'
                        : connectionsByUserId[previewEntity.item.userId] === 'pending_outgoing'
                          ? 'Request Sent'
                          : 'Connect'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="default">{previewEntity.item.type}</Badge>
                        <Badge tone="muted">{previewEntity.item.status}</Badge>
                      </div>
                      <h2 className="mt-2 text-lg font-semibold text-ink">
                        {previewEntity.item.title}
                      </h2>
                      <p className="text-xs text-inkMuted">
                        Posted by {previewEntity.item.poster?.profile?.displayName ?? 'Member'}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setPreviewEntity(null)}>
                      Close
                    </Button>
                  </div>
                  <p className="text-sm leading-relaxed text-inkMuted">
                    {previewEntity.item.description}
                  </p>
                  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                    <Link href="/opportunities">
                      <Button variant="primary" size="sm">
                        View & apply
                      </Button>
                    </Link>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  FolderKanban,
  MapPin,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  FilterToolbar,
  LoadMoreBar,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
} from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { ProjectLassoCanvas } from '../../../components/discover/ProjectLassoCanvas';
import { InteractiveTabs } from '../../../components/InteractiveTabs';
import { InteractiveBentoCard } from '../../../components/motion/MotionSystem';
import { useToast } from '../../../components/ToastProvider';
import { apiFetch, buildQueryPath, type CursorPage } from '../../../lib/api';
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
  const [tab, setTab] = useState<DiscoverTab>('builders');
  const [projectView, setProjectView] = useState<ProjectViewMode>('grid');
  const [isBelowLassoBreakpoint, setIsBelowLassoBreakpoint] = useState(false);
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
    let active = true;
    async function preload() {
      const [viewerRes, projectsRes, oppsRes] = await Promise.allSettled([
        apiFetch<ViewerProfile>('/profiles/me'),
        apiFetch<{ items: ProjectDiscoveryCard[] }>('/projects'),
        apiFetch<{ items: OpportunityDiscoveryCard[] }>('/opportunities'),
      ]);
      if (!active) return;
      if (viewerRes.status === 'fulfilled') setViewer(viewerRes.value);
      if (projectsRes.status === 'fulfilled') setProjects(projectsRes.value.items);
      if (oppsRes.status === 'fulfilled') setOpportunities(oppsRes.value.items);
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
  }, [tab]);

  async function handleConnect(recipientId: string) {
    setError(null);
    setSuccessMessage(null);
    setConnectingId(recipientId);
    try {
      await apiFetch('/connections', {
        method: 'POST',
        body: JSON.stringify({ recipientId }),
      });
      setSuccessMessage('Connection request sent.');
      pushToast({
        title: 'Connection request sent',
        description: 'The builder will see your request in Network.',
        tone: 'lime',
      });
    } catch (err) {
      setError(err);
    } finally {
      setConnectingId(null);
    }
  }

  function handleSearch(e: FormEvent) {
    e.preventDefault();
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

  const quickSkillChips = useMemo(() => {
    const counts = new Map<string, number>();
    if (tab === 'builders') {
      for (const person of builders) {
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
  }, [tab, builders, projects]);

  const filteredBuilders = useMemo(() => {
    const sk = skillFilter.trim().toLowerCase();
    const rl = roleFilter.trim().toLowerCase();
    const lc = locationFilter.trim().toLowerCase();

    return builders.filter((person) => {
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
  }, [builders, skillFilter, roleFilter, locationFilter]);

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

  function renderProjectGrid() {
    if (filteredProjects.length === 0) {
      return (
        <StateNotice
          kind="empty"
          title="No matching public projects found"
          description="Try widening your stage/role filters or create a project in Workspace."
        />
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {filteredProjects.map((proj) => {
          const reasons = getProjectMatchReasons(proj);
          return (
            <InteractiveBentoCard key={proj.id} className="h-full">
              <Card className="flex h-full flex-col justify-between gap-4 transition-colors hover:border-[#111318]/20">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]">
                          <FolderKanban className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h2 className="break-words text-base font-semibold text-[#111318]">
                          {proj.name}
                        </h2>
                      </div>
                      <p className="mt-1 break-all font-mono text-xs text-[#4B5563]">/{proj.slug}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="obsidian">{proj.stage}</Badge>
                      {reasons[0] ? (
                        <Badge tone="lime" dot>
                          {reasons[0]}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">{proj.status}</Badge>
                      )}
                    </div>
                  </div>

                  <p className="break-words text-sm leading-relaxed text-[#4B5563]">
                    {proj.description}
                  </p>

                  {proj.requiredRoles.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[#4B5563]">Needed roles:</span>
                      {proj.requiredRoles.map((role) => (
                        <Badge key={role} tone="neutral">
                          {role}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                  <span className="inline-flex items-center gap-1 text-xs text-[#4B5563]">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {proj.members?.length ?? 0} members
                    {proj._count ? ` · ${proj._count.tasks} tasks` : ''}
                  </span>
                  <Link
                    href="/workspace"
                    aria-label={`Open ${proj.name} in Workspace`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#111318] px-3.5 text-xs font-medium text-white hover:bg-[#232732]"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </Card>
            </InteractiveBentoCard>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover"
        description="Find builders, active project teams, and open opportunities matched transparently on real skills and location."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            {builders.length > 0 ? (
              <Badge tone="obsidian" dot>
                {builders.length} {builders.length === 1 ? 'Builder' : 'Builders'}
              </Badge>
            ) : null}
            {projects.length > 0 ? (
              <Badge tone="neutral" dot>
                {projects.length} {projects.length === 1 ? 'Project' : 'Projects'}
              </Badge>
            ) : null}
            {opportunities.length > 0 ? (
              <Badge tone="lime" dot>
                {opportunities.length}{' '}
                {opportunities.length === 1 ? 'Opportunity' : 'Opportunities'}
              </Badge>
            ) : null}
            {builders.length === 0 && projects.length === 0 && opportunities.length === 0 ? (
              <Badge tone="obsidian" dot>
                Live Directory
              </Badge>
            ) : null}
          </div>
        }
        actions={
          <Link href="/workspace?new=1">
            <Button size="sm" variant="primary">
              Launch Workspace
            </Button>
          </Link>
        }
      />

      <FilterToolbar className="sm:flex-col sm:items-stretch gap-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <InteractiveTabs
            layoutId="discover-category-tabs"
            ariaLabel="Discovery categories"
            activeId={tab}
            onChange={setTab}
            tabs={[
              { id: 'builders', label: 'Builders', count: builders.length },
              { id: 'projects', label: 'Projects', count: projects.length },
              { id: 'opportunities', label: 'Opportunities', count: opportunities.length },
            ]}
          />

          <form onSubmit={handleSearch} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <input
              type="search"
              placeholder={`Search ${tab}...`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full min-w-0 rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/70 px-4 py-1.5 text-sm sm:w-64"
            />
            <Button type="submit" size="sm" variant="primary">
              Search
            </Button>
          </form>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            aria-label="Filter by skill or tag"
            placeholder={
              tab === 'projects'
                ? 'Filter by skill or needed role...'
                : 'Filter by skill or topic...'
            }
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            className="min-h-[38px] w-full min-w-0 rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs"
          />

          {tab !== 'opportunities' ? (
            <input
              type="text"
              aria-label="Filter by role or focus"
              placeholder={
                tab === 'builders'
                  ? 'Filter by role / headline focus...'
                  : 'Filter by required team role...'
              }
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="min-h-[38px] w-full min-w-0 rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs"
            />
          ) : null}

          {tab === 'builders' ? (
            <input
              type="text"
              aria-label="Filter by location"
              placeholder="Filter by location..."
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="min-h-[38px] w-full min-w-0 rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs"
            />
          ) : null}

          {tab === 'projects' ? (
            <select
              aria-label="Filter projects by stage"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value as JourneyStage | '')}
              className="min-h-[38px] rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs"
            >
              <option value="">All stages</option>
              {PROJECT_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          ) : null}

          {tab === 'opportunities' ? (
            <select
              aria-label="Filter opportunities by type"
              value={opportunityTypeFilter}
              onChange={(e) => setOpportunityTypeFilter(e.target.value as OpportunityType | '')}
              className="min-h-[38px] rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs"
            >
              <option value="">All opportunity types</option>
              {OPPORTUNITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          ) : null}

          {hasActiveLocalFilters ? (
            <Button size="sm" variant="ghost" onClick={clearFilters} className="justify-self-start">
              Clear filters
            </Button>
          ) : null}
        </div>

        {quickSkillChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#4B5563]">Quick skills:</span>
            {quickSkillChips.map((chip) => {
              const active = skillFilter.trim().toLowerCase() === chip.toLowerCase();
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setSkillFilter(active ? '' : chip)}
                  className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#111318] bg-[#111318] text-white'
                      : 'border-[#E2E5EB] bg-[#F5F6F8] text-[#111318] hover:border-[#111318]/30'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        ) : null}
      </FilterToolbar>

      <ApiErrorBanner error={error} title="Discovery notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Discovery update" description={successMessage} />
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-label={`Loading ${tab}`}>
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
        </div>
      ) : tab === 'builders' ? (
        filteredBuilders.length === 0 ? (
          <StateNotice
            kind="empty"
            title="No matching builders found"
            description="Try adjusting your skill, role, location, or search filter."
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {filteredBuilders.map((person) => {
              const reasons = getBuilderMatchReasons(person);
              const safeWeb = safeExternalUrl(person.portfolioUrl ?? person.websiteUrl);
              return (
                <InteractiveBentoCard key={person.id} className="h-full">
                <Card
                  className="flex h-full flex-col justify-between gap-4 transition-colors hover:border-[#111318]/20"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-3">
                        <Avatar name={person.displayName} size="md" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="truncate text-base font-semibold text-[#111318]">
                              {person.displayName}
                            </h2>
                            {person.username ? (
                              <Link
                                href={`/u/${encodeURIComponent(person.username)}`}
                                className="font-mono text-xs text-[#4B5563] hover:text-[#111318] hover:underline"
                              >
                                @{person.username}
                              </Link>
                            ) : null}
                          </div>
                          <p className="break-words text-sm text-[#4B5563]">
                            {person.headline ?? 'Builder'}
                          </p>
                          {person.location ? (
                            <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#4B5563]">
                              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{person.location}</span>
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {reasons.length > 0 ? (
                        <Badge tone="lime" dot className="max-w-full">
                          <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{reasons[0]}</span>
                        </Badge>
                      ) : (
                        <Badge tone="neutral">{person.user?.role ?? 'MEMBER'}</Badge>
                      )}
                    </div>

                    {reasons.length > 1 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {reasons.slice(1).map((reason) => (
                          <Badge key={reason} tone="blue">
                            {reason}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    {person.skills.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {person.skills.map((skill) => (
                          <Badge key={skill} tone="neutral">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {person.username ? (
                        <Link
                          href={`/u/${encodeURIComponent(person.username)}`}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-medium text-[#111318] hover:bg-[#F5F6F8]"
                        >
                          <span>Profile</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : null}
                      {safeWeb ? (
                        <a
                          href={safeWeb}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-medium text-[#4B5563] hover:bg-[#F5F6F8] hover:text-[#111318]"
                        >
                          <span>Website</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>

                    <Button
                      size="sm"
                      variant={viewer?.userId === person.userId ? 'secondary' : 'primary'}
                      disabled={connectingId === person.userId || viewer?.userId === person.userId}
                      onClick={() => void handleConnect(person.userId)}
                    >
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {viewer?.userId === person.userId
                          ? 'You'
                          : connectingId === person.userId
                            ? 'Sending...'
                            : 'Connect'}
                      </span>
                    </Button>
                  </div>
                </Card>
                </InteractiveBentoCard>
              );
            })}
          </div>
        )
      ) : tab === 'projects' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#525866]">
              Explore public project teams via compact list, card grid, or freehand lasso canvas.
            </p>
            <InteractiveTabs
              layoutId="discover-project-view"
              ariaLabel="Project view mode"
              activeId={projectView}
              onChange={setProjectView}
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
                <Card className="space-y-1 border border-[#E5E7EB] bg-white p-4">
                  <p className="text-sm font-semibold text-[#111318]">
                    Lasso needs a bigger screen
                  </p>
                  <p className="text-xs leading-relaxed text-[#525866]">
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
            <StateNotice
              kind="empty"
              title="No matching public projects found"
              description="Try widening your stage/role filters or create a project in Workspace."
            />
          ) : projectView === 'list' ? (
            <div className="space-y-2.5">
              {filteredProjects.map((proj) => {
                const reasons = getProjectMatchReasons(proj);
                return (
                  <Card
                    key={proj.id}
                    className="flex flex-col gap-3 p-4 transition-colors hover:border-[#111318]/20 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]">
                          <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <h2 className="truncate text-sm font-semibold text-[#111318]">
                          {proj.name}
                        </h2>
                        <span className="font-mono text-xs text-[#525866]">/{proj.slug}</span>
                        <Badge tone="obsidian">{proj.stage}</Badge>
                        {reasons[0] ? (
                          <Badge tone="lime" dot>
                            {reasons[0]}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="line-clamp-1 text-xs text-[#525866]">{proj.description}</p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-xs text-[#525866]">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {proj.members?.length ?? 0} members
                        {proj._count ? ` · ${proj._count.tasks} tasks` : ''}
                      </span>
                      <Link
                        href="/workspace"
                        aria-label={`Open ${proj.name} in Workspace`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#111318] px-3.5 text-xs font-medium text-white hover:bg-[#232732]"
                      >
                        <span>Open Workspace</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            renderProjectGrid()
          )}
        </div>
      ) : filteredOpportunities.length === 0 ? (
        <StateNotice
          kind="empty"
          title="No matching opportunities found"
          description="Try selecting another opportunity type or adjusting your search query."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filteredOpportunities.map((opp) => {
            const reasons = getOpportunityMatchReasons(opp);
            return (
              <InteractiveBentoCard key={opp.id} className="h-full">
              <Card
                className="flex h-full flex-col justify-between gap-4 transition-colors hover:border-[#111318]/20"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]">
                          <Briefcase className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h2 className="break-words text-base font-semibold text-[#111318]">
                          {opp.title}
                        </h2>
                      </div>
                      <p className="mt-1 text-xs text-[#4B5563]">
                        Posted by {opp.poster?.profile?.displayName ?? 'Member'} ·{' '}
                        {new Date(opp.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="obsidian">{opp.type}</Badge>
                      {reasons[0] ? (
                        <Badge tone="lime" dot>
                          {reasons[0]}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">{opp.status}</Badge>
                      )}
                    </div>
                  </div>
                  <p className="break-words text-sm leading-relaxed text-[#4B5563]">
                    {opp.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                  <span className="text-xs text-[#4B5563]">
                    {opp._count?.applications ?? 0} applications
                  </span>
                  <Link
                    href="/opportunities"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#111318] px-3.5 text-xs font-medium text-white hover:bg-[#232732]"
                  >
                    <span>View & apply</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </Card>
              </InteractiveBentoCard>
            );
          })}
        </div>
      )}

      {!loading && tab === 'builders' ? (
        <LoadMoreBar
          nextCursor={nextCursor}
          loadingMore={loadingMore}
          itemCount={builders.length}
          onLoadMore={() => void loadTab('builders', q, stageFilter, nextCursor ?? undefined)}
          label="Load more builders"
          endLabel="All builders loaded"
          skeleton={<ProfileHeaderSkeleton />}
        />
      ) : null}
    </div>
  );
}

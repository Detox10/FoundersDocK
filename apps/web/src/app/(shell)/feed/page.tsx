'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  FlaskConical,
  FolderKanban,
  Lightbulb,
  MessageSquareText,
  Plus,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  FeedCardSkeleton,
  Input,
  LoadMoreBar,
  MOTION_CURVE,
  MOTION_SPRING,
  PageHeader,
  StateNotice,
  Tabs,
  Textarea,
} from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch, buildQueryPath, type CursorPage } from '../../../lib/api';

interface IdeaItem {
  id: string;
  title: string;
  summary: string;
  problem?: string | null;
  solution?: string | null;
  stage: JourneyStage;
  tags: string[];
  createdAt: string;
  author: {
    id: string;
    profile?: { displayName: string; headline?: string | null } | null;
  };
  _count?: { comments: number };
}

interface IdeaDetail extends IdeaItem {
  comments: Array<{
    id: string;
    body: string;
    createdAt: string;
    author: { id: string; profile?: { displayName: string } | null };
  }>;
}

interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  stage: JourneyStage;
  status: string;
  isPrivate: boolean;
  updatedAt: string;
  _count?: { tasks: number; milestones: number };
  members?: Array<{
    id: string;
    userId: string;
    role: string;
    user?: { id: string; profile?: { displayName: string } | null };
  }>;
}

interface ProjectListResponse {
  items: ProjectSummary[];
  page: number;
  limit: number;
  total: number;
}

type FeedTab = 'ideas' | 'projects' | 'all';

const STAGES: JourneyStage[] = ['IDEA', 'CONNECT', 'BUILD', 'LAUNCH', 'GROW'];

const VIEW_TABS = [
  { id: 'all', label: 'All Activity' },
  { id: 'ideas', label: 'Ideas' },
  { id: 'projects', label: 'Active Projects' },
];

export default function FeedPage() {
  const prefersReduced = useReducedMotion();

  const [activeTab, setActiveTab] = useState<FeedTab>('ideas');
  const [composerOpen, setComposerOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<JourneyStage | ''>('');

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [stage, setStage] = useState<JourneyStage>('IDEA');
  const [tagsRaw, setTagsRaw] = useState('');
  const [publishing, setPublishing] = useState(false);

  const [selectedIdea, setSelectedIdea] = useState<IdeaDetail | null>(null);
  const [loadingIdeaId, setLoadingIdeaId] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [commenting, setCommenting] = useState(false);

  async function loadFeed(q = search, st = stageFilter, cursor?: string) {
    if (cursor) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const ideasPath = buildQueryPath('/ideas', {
        q: q.trim() || undefined,
        stage: st || undefined,
        cursor,
      });

      if (cursor) {
        const ideaPage = await apiFetch<CursorPage<IdeaItem>>(ideasPath);
        setIdeas((prev) => [
          ...prev,
          ...ideaPage.items.filter((item) => !prev.some((existing) => existing.id === item.id)),
        ]);
        setNextCursor(ideaPage.nextCursor ?? null);
        setError(null);
      } else {
        const projectsPath = buildQueryPath('/projects', {
          q: q.trim() || undefined,
          stage: st || undefined,
          limit: 12,
        });

        const [ideaResult, projectResult] = await Promise.allSettled([
          apiFetch<CursorPage<IdeaItem>>(ideasPath),
          apiFetch<ProjectListResponse>(projectsPath),
        ]);

        if (ideaResult.status === 'fulfilled') {
          setIdeas(ideaResult.value.items);
          setNextCursor(ideaResult.value.nextCursor ?? null);
        }

        if (projectResult.status === 'fulfilled') {
          setProjects(projectResult.value.items);
        }

        if (ideaResult.status === 'rejected') {
          setError(ideaResult.reason);
        } else if (projectResult.status === 'rejected') {
          setError(projectResult.reason);
        } else {
          setError(null);
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    void loadFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSelectedIdea(null);
        setSelectedProject(null);
        setFilterDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleToggleComposer() {
    setComposerOpen((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => document.getElementById('feed-idea-title-input')?.focus());
      }
      return next;
    });
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setPublishing(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await apiFetch('/ideas', {
        method: 'POST',
        body: JSON.stringify({ title, summary, stage, status: 'PUBLISHED', tags }),
      });
      setTitle('');
      setSummary('');
      setTagsRaw('');
      setComposerOpen(false);
      setSuccessMessage('Idea published.');
      await loadFeed();
    } catch (err) {
      setError(err);
    } finally {
      setPublishing(false);
    }
  }

  async function handleInspect(id: string) {
    setError(null);
    setLoadingIdeaId(id);
    try {
      const detail = await apiFetch<IdeaDetail>(`/ideas/${id}`);
      setSelectedProject(null);
      setSelectedIdea(detail);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingIdeaId(null);
    }
  }

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (!selectedIdea || !commentBody.trim()) return;
    setCommenting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/ideas/${selectedIdea.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody }),
      });
      setCommentBody('');
      setSuccessMessage('Comment posted.');
      await handleInspect(selectedIdea.id);
      await loadFeed();
    } catch (err) {
      setError(err);
    } finally {
      setCommenting(false);
    }
  }

  function handleResetFilters() {
    setSearch('');
    setStageFilter('');
    setFilterDrawerOpen(false);
    void loadFeed('', '');
  }

  const combinedActivity = useMemo(() => {
    const ideaEntries = ideas.map((item) => ({
      kind: 'idea' as const,
      sortTime: new Date(item.createdAt).getTime(),
      item,
    }));
    const projectEntries = projects.map((item) => ({
      kind: 'project' as const,
      sortTime: new Date(item.updatedAt).getTime(),
      item,
    }));
    return [...ideaEntries, ...projectEntries].sort((a, b) => b.sortTime - a.sortTime);
  }, [ideas, projects]);

  const pulseProjects = useMemo(() => projects.slice(0, 3), [projects]);
  const hasActiveFilters = Boolean(search.trim() || stageFilter);

  function renderIdeaCard(idea: IdeaItem, idx: number) {
    const commentsCount = idea._count?.comments ?? 0;
    return (
      <CalmReveal key={`idea-${idea.id}`} delay={Math.min(idx * 0.03, 0.15)}>
        <motion.div layoutId={`feed-idea-${idea.id}`} className="group">
          <Card interactive spotlight className="space-y-3.5 transition-transform duration-200 group-hover:scale-[1.005]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={idea.author.profile?.displayName ?? 'Member'} size="sm" />
                <div className="min-w-0">
                  <h3 className="break-words text-base font-semibold text-ink">{idea.title}</h3>
                  <p className="text-xs tabular-nums text-inkMuted">
                    By {idea.author.profile?.displayName ?? 'Member'} ·{' '}
                    {new Date(idea.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="accent" dot>
                  Idea
                </Badge>
                <Badge tone="default">{idea.stage}</Badge>
              </div>
            </div>

            <p className="line-clamp-1 text-sm leading-relaxed text-inkMuted">{idea.summary}</p>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {idea.tags.slice(0, 3).map((tag) => (
                  <Badge key={tag} tone="muted">
                    #{tag}
                  </Badge>
                ))}
                <span className="inline-flex items-center gap-1 px-1.5 text-xs tabular-nums text-inkMuted">
                  <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{commentsCount}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleInspect(idea.id)}
                  disabled={loadingIdeaId === idea.id}
                >
                  <span>{loadingIdeaId === idea.id ? 'Opening...' : 'Inspect'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Link href="/validate">
                  <Button variant="primary" size="sm">
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Test this</span>
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        </motion.div>
      </CalmReveal>
    );
  }

  function renderProjectCard(project: ProjectSummary, idx: number) {
    const leadName = project.members?.[0]?.user?.profile?.displayName ?? 'Workspace team';
    const activityCount = (project._count?.tasks ?? 0) + (project._count?.milestones ?? 0);
    return (
      <CalmReveal key={`project-${project.id}`} delay={Math.min(idx * 0.03, 0.15)}>
        <motion.div layoutId={`feed-project-${project.id}`} className="group">
          <Card interactive spotlight className="space-y-3.5 transition-transform duration-200 group-hover:scale-[1.005]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-accentSoft text-accentText transition-transform duration-200 group-hover:scale-[1.04]">
                  <FolderKanban className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="break-words text-base font-semibold text-ink">
                    {project.name}
                  </h3>
                  <p className="text-xs tabular-nums text-inkMuted">
                    Lead: {leadName} · Updated {new Date(project.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="default" dot>
                  Project
                </Badge>
                <Badge tone="accent">{project.stage}</Badge>
              </div>
            </div>

            <p className="line-clamp-1 text-sm leading-relaxed text-inkMuted">{project.description}</p>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="muted">{project.status}</Badge>
                {project._count ? (
                  <Badge tone="muted">
                    {project._count.tasks} tasks · {project._count.milestones} milestones
                  </Badge>
                ) : (
                  <Badge tone="muted">{activityCount} items</Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSelectedIdea(null);
                    setSelectedProject(project);
                  }}
                >
                  <span>Preview</span>
                </Button>
                <Link href="/validate">
                  <Button variant="primary" size="sm">
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Test this</span>
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        </motion.div>
      </CalmReveal>
    );
  }

  function renderFilterControls(inDrawer = false) {
    return (
      <div className="space-y-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-inkMuted">
              Filter Feed
            </h2>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-accentText hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Reset
              </button>
            ) : null}
          </div>

          <Input
            type="search"
            label="Keyword"
            placeholder="Search ideas & projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (inDrawer) setFilterDrawerOpen(false);
                void loadFeed();
              }
            }}
          />

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-ink">Journey stage</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setStageFilter('');
                  if (inDrawer) setFilterDrawerOpen(false);
                  void loadFeed(search, '');
                }}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  stageFilter === ''
                    ? 'border-accent bg-accentSoft text-accentText'
                    : 'border-border bg-surface text-inkMuted hover:text-ink'
                }`}
              >
                All
              </button>
              {STAGES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setStageFilter(s);
                    if (inDrawer) setFilterDrawerOpen(false);
                    void loadFeed(search, s);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    stageFilter === s
                      ? 'border-accent bg-accentSoft text-accentText'
                      : 'border-border bg-surface text-inkMuted hover:text-ink'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => {
              if (inDrawer) setFilterDrawerOpen(false);
              void loadFeed();
            }}
          >
            Apply filter
          </Button>
        </div>

        <Card tone="raised" className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-inkMuted">
              Builder Pulse
            </h3>
            <Badge tone="proof" dot>
              Live
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-border bg-surface p-2.5">
              <p className="text-base font-semibold tabular-nums text-ink">{ideas.length}</p>
              <p className="text-[11px] text-inkMuted">Ideas loaded</p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-2.5">
              <p className="text-base font-semibold tabular-nums text-accentText">{projects.length}</p>
              <p className="text-[11px] text-inkMuted">Public projects</p>
            </div>
          </div>

          {pulseProjects.length > 0 ? (
            <ul className="space-y-2 border-t border-border pt-2.5">
              {pulseProjects.map((project) => (
                <li
                  key={project.id}
                  className="rounded-lg border border-border bg-surface p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-xs font-medium text-ink">
                      {project.name}
                    </p>
                    <Badge tone="muted">{project.stage}</Badge>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-inkMuted">{project.description}</p>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="space-y-1 border-t border-border pt-2.5">
            <Link
              href="/profile"
              className="flex min-h-[34px] items-center justify-between rounded-lg px-2 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface"
            >
              <span className="flex items-center gap-2">
                <Compass className="h-3.5 w-3.5 text-inkMuted" aria-hidden="true" />
                Builder profile
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-inkMuted" aria-hidden="true" />
            </Link>
            <Link
              href="/discover"
              className="flex min-h-[34px] items-center justify-between rounded-lg px-2 py-1 text-xs font-medium text-ink transition-colors hover:bg-surface"
            >
              <span className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-inkMuted" aria-hidden="true" />
                Find teammates
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-inkMuted" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ecosystem Feed"
        description="Publish ideas, follow active public workspaces, and turn builder discussions into verified outcomes."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="accent" dot>
              {ideas.length} Ideas
            </Badge>
            <Badge tone="default" dot>
              {projects.length} Active Projects
            </Badge>
          </div>
        }
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              className="lg:hidden"
              onClick={() => setFilterDrawerOpen(true)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filters{hasActiveFilters ? ' (Active)' : ''}</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={handleToggleComposer}
              aria-expanded={composerOpen}
              aria-controls="idea-composer-panel"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{composerOpen ? 'Hide Composer' : 'Publish Idea'}</span>
            </Button>
            <Link href="/workspace">
              <Button size="sm" variant="secondary">
                New Project
              </Button>
            </Link>
          </>
        }
      />

      <ApiErrorBanner error={error} title="Feed notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Feed updated" description={successMessage} />
      ) : null}

      {composerOpen ? (
        <Card id="idea-composer-panel" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-accentText" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">Publish an idea</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setComposerOpen(false)}>
              Close
            </Button>
          </div>
          <form onSubmit={handlePublish} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input
                  id="feed-idea-title-input"
                  type="text"
                  required
                  minLength={3}
                  disabled={publishing}
                  placeholder="Idea title"
                  aria-label="Idea title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <select
                aria-label="Journey stage"
                disabled={publishing}
                value={stage}
                onChange={(e) => setStage(e.target.value as JourneyStage)}
                className="min-h-[40px] rounded-lg border border-border bg-surface px-3.5 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <Textarea
              required
              minLength={10}
              rows={3}
              disabled={publishing}
              placeholder="Describe the problem, solution, and target impact..."
              aria-label="Idea summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 sm:flex-1">
                <Input
                  type="text"
                  disabled={publishing}
                  placeholder="Tags (comma-separated, e.g. climate, ai)"
                  aria-label="Idea tags"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={publishing}>
                {publishing ? 'Publishing...' : 'Publish idea'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Desktop Filter & Pulse Sidebar */}
        <aside aria-label="Feed filters and builder pulse" className="hidden lg:block">
          <Card className="sticky top-20 p-4">
            {renderFilterControls(false)}
          </Card>
        </aside>

        {/* Main Feed Stream */}
        <div className="min-w-0 space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="flex flex-col justify-between gap-2 p-4">
              <span className="text-xs font-medium text-inkMuted">Ideas Loaded</span>
              <p className="text-2xl font-semibold tabular-nums text-ink">{ideas.length}</p>
            </Card>
            <Card className="flex flex-col justify-between gap-2 p-4">
              <span className="text-xs font-medium text-inkMuted">Active Projects</span>
              <p className="text-2xl font-semibold tabular-nums text-ink">{projects.length}</p>
            </Card>
            <Card tone="accent" className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <FlaskConical className="h-3.5 w-3.5 shrink-0 text-accentText" aria-hidden="true" />
                  <span>Validation Lab</span>
                </div>
                <p className="mt-1 text-xs text-inkMuted">Earn Proof-of-Impact</p>
              </div>
              <Link
                href="/validate"
                aria-label="Go to Validation Lab"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accentSolid text-accentFg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Card>
          </div>

          <Tabs
            tabs={VIEW_TABS}
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as FeedTab)}
            layoutId="feed-view-tabs"
            ariaLabel="Feed view tabs"
          />

          {loading ? (
            <div className="grid gap-4" aria-label="Loading feed items">
              <FeedCardSkeleton />
              <FeedCardSkeleton />
              <FeedCardSkeleton />
            </div>
          ) : activeTab === 'ideas' ? (
            ideas.length === 0 ? (
              <EmptyState
                variant="sprint"
                title="No published ideas found"
                description="Share an early idea for community validation or reset your active filters."
                action={
                  hasActiveFilters ? (
                    <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                      Reset filters
                    </Button>
                  ) : (
                    <Button variant="primary" size="sm" onClick={handleToggleComposer}>
                      Publish Idea
                    </Button>
                  )
                }
              />
            ) : (
              <div className="grid gap-4">
                {ideas.map((idea, idx) => renderIdeaCard(idea, idx))}
                <LoadMoreBar
                  nextCursor={nextCursor}
                  loadingMore={loadingMore}
                  itemCount={ideas.length}
                  onLoadMore={() => void loadFeed(search, stageFilter, nextCursor ?? undefined)}
                  label="Load more ideas"
                  endLabel="All published ideas loaded"
                  skeleton={<FeedCardSkeleton />}
                />
              </div>
            )
          ) : activeTab === 'projects' ? (
            projects.length === 0 ? (
              <EmptyState
                variant="workspace"
                title="No public projects yet"
                description="No public projects match your current filter. Launch a workspace or clear filters."
                action={
                  hasActiveFilters ? (
                    <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                      Reset filters
                    </Button>
                  ) : (
                    <Link href="/workspace">
                      <Button variant="primary" size="sm">
                        Open Workspace
                      </Button>
                    </Link>
                  )
                }
              />
            ) : (
              <div className="grid gap-4">
                {projects.map((project, idx) => renderProjectCard(project, idx))}
              </div>
            )
          ) : combinedActivity.length === 0 ? (
            <EmptyState
              variant="default"
              title="No ecosystem activity found"
              description="Publish an idea or start a project workspace to populate the activity stream."
              action={
                <Button variant="primary" size="sm" onClick={handleToggleComposer}>
                  Publish Idea
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4">
              {combinedActivity.map((entry, idx) =>
                entry.kind === 'idea'
                  ? renderIdeaCard(entry.item, idx)
                  : renderProjectCard(entry.item, idx),
              )}
              {ideas.length > 0 ? (
                <LoadMoreBar
                  nextCursor={nextCursor}
                  loadingMore={loadingMore}
                  itemCount={ideas.length}
                  onLoadMore={() => void loadFeed(search, stageFilter, nextCursor ?? undefined)}
                  label="Load more ideas"
                  endLabel="All published ideas loaded"
                  skeleton={<FeedCardSkeleton />}
                />
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Slide-Over Filter Drawer */}
      <AnimatePresence>
        {filterDrawerOpen ? (
          <div className="fixed inset-0 z-50 flex justify-end lg:hidden" role="dialog" aria-modal="true" aria-label="Feed filters">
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
                <span className="text-sm font-semibold text-ink">Filters & Pulse</span>
                <button
                  type="button"
                  onClick={() => setFilterDrawerOpen(false)}
                  aria-label="Close filters"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-inkMuted hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {renderFilterControls(true)}
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Shared-element layoutId Idea Detail Modal */}
      <AnimatePresence>
        {selectedIdea ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={selectedIdea.title}>
            <motion.button
              type="button"
              aria-label="Close idea detail"
              onClick={() => setSelectedIdea(null)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              className="fixed inset-0 bg-bg/80 backdrop-blur-sm"
            />
            <motion.div
              layoutId={`feed-idea-${selectedIdea.id}`}
              transition={prefersReduced ? { duration: 0 } : { duration: 0.25, ease: MOTION_CURVE }}
              className="relative z-10 max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-surface p-6 shadow-float"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="accent" dot>
                      Idea
                    </Badge>
                    <Badge tone="default">{selectedIdea.stage}</Badge>
                  </div>
                  <h2 className="break-words text-lg font-semibold text-ink">
                    {selectedIdea.title}
                  </h2>
                  <p className="text-xs text-inkMuted">
                    By {selectedIdea.author.profile?.displayName ?? 'Member'} ·{' '}
                    {new Date(selectedIdea.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedIdea(null)}>
                  Close
                </Button>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-inkMuted">{selectedIdea.summary}</p>

              <div className="mt-5 space-y-2 border-t border-border pt-4">
                <h3 className="text-sm font-semibold text-ink">
                  Discussion ({selectedIdea.comments.length})
                </h3>
                {selectedIdea.comments.length === 0 ? (
                  <p className="text-sm text-inkMuted">No comments yet.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedIdea.comments.map((c) => (
                      <div key={c.id} className="rounded-lg border border-border bg-surfaceRaised p-3 text-sm">
                        <p className="font-medium text-ink">
                          {c.author.profile?.displayName ?? 'Member'}
                        </p>
                        <p className="mt-0.5 text-inkMuted">{c.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handleAddComment} className="mt-4 flex flex-col gap-2 sm:flex-row">
                <div className="min-w-0 sm:flex-1">
                  <Input
                    type="text"
                    required
                    disabled={commenting}
                    placeholder="Add a comment..."
                    aria-label="Add a comment"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm" disabled={commenting}>
                  {commenting ? 'Posting...' : 'Comment'}
                </Button>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Shared-element layoutId Project Detail Modal */}
      <AnimatePresence>
        {selectedProject ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={selectedProject.name}>
            <motion.button
              type="button"
              aria-label="Close project detail"
              onClick={() => setSelectedProject(null)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              className="fixed inset-0 bg-bg/80 backdrop-blur-sm"
            />
            <motion.div
              layoutId={`feed-project-${selectedProject.id}`}
              transition={prefersReduced ? { duration: 0 } : { duration: 0.25, ease: MOTION_CURVE }}
              className="relative z-10 w-full max-w-xl rounded-xl border border-border bg-surface p-6 shadow-float"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="default" dot>
                      Project
                    </Badge>
                    <Badge tone="accent">{selectedProject.stage}</Badge>
                    <Badge tone="muted">{selectedProject.status}</Badge>
                  </div>
                  <h2 className="break-words text-lg font-semibold text-ink">
                    {selectedProject.name}
                  </h2>
                  <p className="text-xs text-inkMuted">
                    Updated {new Date(selectedProject.updatedAt).toLocaleDateString()}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedProject(null)}>
                  Close
                </Button>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-inkMuted">
                {selectedProject.description}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
                <Link href="/workspace">
                  <Button variant="secondary" size="sm">
                    <span>Open Workspace</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
                <Link href="/validate">
                  <Button variant="primary" size="sm">
                    <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Test this</span>
                  </Button>
                </Link>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

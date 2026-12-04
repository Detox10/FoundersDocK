'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  FolderKanban,
  Lightbulb,
  Plus,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  FeedCardSkeleton,
  FilterToolbar,
  LoadMoreBar,
  PageHeader,
  StateNotice,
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

const VIEW_TABS: { id: FeedTab; label: string }[] = [
  { id: 'ideas', label: 'Ideas' },
  { id: 'projects', label: 'Active Projects' },
  { id: 'all', label: 'All Activity' },
];

export default function FeedPage() {
  const [activeTab, setActiveTab] = useState<FeedTab>('ideas');
  const [composerOpen, setComposerOpen] = useState(false);
  const [pulseOpenMobile, setPulseOpenMobile] = useState(false);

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
  const [commentBody, setCommentBody] = useState('');
  const [commenting, setCommenting] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);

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
  }, []);

  function handleToggleComposer() {
    setComposerOpen((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => titleInputRef.current?.focus());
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
    try {
      const detail = await apiFetch<IdeaDetail>(`/ideas/${id}`);
      setSelectedIdea(detail);
    } catch (err) {
      setError(err);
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

  function renderIdeaCard(idea: IdeaItem, idx: number) {
    return (
      <CalmReveal key={`idea-${idea.id}`} delay={Math.min(idx * 0.03, 0.15)}>
        <Card className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={idea.author.profile?.displayName ?? 'Member'} size="sm" />
              <div className="min-w-0">
                <h3 className="break-words text-base font-semibold text-slate-900">{idea.title}</h3>
                <p className="text-xs tabular-nums text-slate-500">
                  By {idea.author.profile?.displayName ?? 'Member'} ·{' '}
                  {new Date(idea.createdAt).toLocaleDateString()}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeTab === 'all' ? <Badge tone="lavender">Idea</Badge> : null}
              <Badge tone="blue">{idea.stage}</Badge>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-700">{idea.summary}</p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {idea.tags.map((tag) => (
                <Badge key={tag} tone="neutral">
                  #{tag}
                </Badge>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={() => void handleInspect(idea.id)}>
              Inspect ({idea._count?.comments ?? 0} comments)
            </Button>
          </div>
        </Card>
      </CalmReveal>
    );
  }

  function renderProjectCard(project: ProjectSummary, idx: number) {
    const leadName = project.members?.[0]?.user?.profile?.displayName ?? 'Workspace team';
    return (
      <CalmReveal key={`project-${project.id}`} delay={Math.min(idx * 0.03, 0.15)}>
        <Card className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-cyan-200/80 bg-cyan-50 text-cyan-700">
                <FolderKanban className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="break-words text-base font-semibold text-slate-900">
                  {project.name}
                </h3>
                <p className="text-xs tabular-nums text-slate-500">
                  Lead: {leadName} · Updated {new Date(project.updatedAt).toLocaleDateString()}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeTab === 'all' ? <Badge tone="cyan">Project</Badge> : null}
              <Badge tone="blue">{project.stage}</Badge>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-700">{project.description}</p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="neutral">{project.status}</Badge>
              {project._count ? (
                <Badge tone="neutral">
                  {project._count.tasks} tasks · {project._count.milestones} milestones
                </Badge>
              ) : null}
            </div>
            <Link
              href="/workspace"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-50 hover:text-sky-900"
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </CalmReveal>
    );
  }

  function renderPulseContent() {
    return (
      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Active Public Projects</h2>
            <Badge tone="cyan">Live</Badge>
          </div>
          {pulseProjects.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5">
              <p className="text-xs leading-relaxed text-slate-600">
                No public projects yet — start the first workspace
              </p>
              <Link href="/workspace" className="inline-block">
                <Button size="sm" variant="outline">
                  Start Workspace
                </Button>
              </Link>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {pulseProjects.map((project) => (
                <li
                  key={project.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-medium text-slate-900">
                      {project.name}
                    </p>
                    <Badge tone="blue">{project.stage}</Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{project.description}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card tone="subtle" className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Quick Start</h2>
          <div className="space-y-2">
            <Link
              href="/profile"
              className="flex min-h-[36px] items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-sky-200 hover:text-slate-900"
            >
              <span className="flex items-center gap-2">
                <Compass className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                Complete your builder profile
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </Link>
            <Link
              href="/discover"
              className="flex min-h-[36px] items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-sky-200 hover:text-slate-900"
            >
              <span className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-violet-600" aria-hidden="true" />
                Find teammates in Discover
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </Link>
            <Link
              href="/workspace"
              className="flex min-h-[36px] items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-sky-200 hover:text-slate-900"
            >
              <span className="flex items-center gap-2">
                <FolderKanban className="h-3.5 w-3.5 text-cyan-600" aria-hidden="true" />
                Launch a project workspace
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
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
        description="Publish ideas, follow active public workspaces, and collaborate through focused discussion."
        badge={<Badge tone="lavender">IDEA · BUILD</Badge>}
        actions={
          <>
            <Button
              size="sm"
              onClick={handleToggleComposer}
              aria-expanded={composerOpen}
              aria-controls="idea-composer-panel"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{composerOpen ? 'Hide Composer' : 'Publish Idea'}</span>
            </Button>
            <Link href="/workspace">
              <Button size="sm" variant="outline">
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
              <Lightbulb className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Publish an idea</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setComposerOpen(false)}>
              Close
            </Button>
          </div>
          <form onSubmit={handlePublish} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                ref={titleInputRef}
                type="text"
                required
                minLength={3}
                disabled={publishing}
                placeholder="Idea title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60 sm:col-span-2"
              />
              <select
                aria-label="Journey stage"
                disabled={publishing}
                value={stage}
                onChange={(e) => setStage(e.target.value as JourneyStage)}
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              minLength={10}
              rows={3}
              disabled={publishing}
              placeholder="Describe the problem, solution, and target impact..."
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                disabled={publishing}
                placeholder="Tags (comma-separated, e.g. climate, ai)"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60 sm:flex-1"
              />
              <Button type="submit" disabled={publishing}>
                {publishing ? 'Publishing...' : 'Publish idea'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Mobile collapsible Community Pulse & Quick Start drawer */}
      <div className="lg:hidden">
        <Card className="p-3">
          <button
            type="button"
            aria-expanded={pulseOpenMobile}
            aria-controls="mobile-pulse-rail"
            onClick={() => setPulseOpenMobile((prev) => !prev)}
            className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-sm font-semibold text-slate-900"
          >
            <span>Community Pulse & Quick Start</span>
            {pulseOpenMobile ? (
              <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
            )}
          </button>
          {pulseOpenMobile ? (
            <div id="mobile-pulse-rail" className="mt-3">
              {renderPulseContent()}
            </div>
          ) : null}
        </Card>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Feed view tabs"
              className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 sm:w-auto"
            >
              {VIEW_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[36px] flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:flex-initial ${
                      selected
                        ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-900/[0.06]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <FilterToolbar>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <input
                type="search"
                placeholder="Search ideas & projects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-sm sm:w-64"
              />
              <select
                aria-label="Filter by stage"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as JourneyStage | '')}
                className="min-h-[36px] rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">All stages</option>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void loadFeed()}>
              Apply filter
            </Button>
          </FilterToolbar>

          {loading ? (
            <div className="grid gap-4" aria-label="Loading feed items">
              <FeedCardSkeleton />
              <FeedCardSkeleton />
              <FeedCardSkeleton />
            </div>
          ) : activeTab === 'ideas' ? (
            ideas.length === 0 ? (
              <StateNotice
                kind="empty"
                title="No published ideas found"
                description="Use Publish Idea above or adjust your search filter."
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
              <StateNotice
                kind="empty"
                title="No public projects yet"
                description="No public projects match your current filter. Start the first workspace."
              />
            ) : (
              <div className="grid gap-4">
                {projects.map((project, idx) => renderProjectCard(project, idx))}
              </div>
            )
          ) : combinedActivity.length === 0 ? (
            <StateNotice
              kind="empty"
              title="No ecosystem activity found"
              description="Publish an idea or start a project workspace to populate the activity stream."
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

          {selectedIdea ? (
            <Card className="space-y-4 border-blue-200 bg-blue-50/30">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold text-slate-900">
                    {selectedIdea.title}
                  </h2>
                  <p className="text-sm text-slate-600">{selectedIdea.summary}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedIdea(null)}>
                  Close
                </Button>
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-800">Discussion</h3>
                {selectedIdea.comments.length === 0 ? (
                  <p className="text-sm text-slate-500">No comments yet.</p>
                ) : (
                  selectedIdea.comments.map((c) => (
                    <div key={c.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                      <p className="font-medium text-slate-800">
                        {c.author.profile?.displayName ?? 'Member'}
                      </p>
                      <p className="text-slate-700">{c.body}</p>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleAddComment} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  required
                  disabled={commenting}
                  placeholder="Add a comment..."
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 sm:flex-1"
                />
                <Button type="submit" size="sm" disabled={commenting}>
                  {commenting ? 'Posting...' : 'Comment'}
                </Button>
              </form>
            </Card>
          ) : null}
        </div>

        <aside aria-label="Community Pulse and Quick Start" className="hidden lg:block">
          {renderPulseContent()}
        </aside>
      </div>
    </div>
  );
}

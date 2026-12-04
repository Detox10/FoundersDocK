'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, FeedCardSkeleton, FilterToolbar, LoadMoreBar, PageHeader, StateNotice } from '@innovanta/ui';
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

const STAGES: JourneyStage[] = ['IDEA', 'CONNECT', 'BUILD', 'LAUNCH', 'GROW'];

export default function FeedPage() {
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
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

  async function loadIdeas(q = search, st = stageFilter, cursor?: string) {
    if (cursor) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    try {
      const path = buildQueryPath('/ideas', {
        q: q.trim() || undefined,
        stage: st || undefined,
        cursor,
      });
      const data = await apiFetch<CursorPage<IdeaItem>>(path);
      setIdeas((prev) =>
        cursor
          ? [...prev, ...data.items.filter((item) => !prev.some((p) => p.id === item.id))]
          : data.items,
      );
      setNextCursor(data.nextCursor ?? null);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    void loadIdeas();
  }, []);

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
      setSuccessMessage('Idea published.');
      await loadIdeas();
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
      await loadIdeas();
    } catch (err) {
      setError(err);
    } finally {
      setCommenting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ideas Feed"
        description="Publish ideas, filter by journey stage, and collaborate through discussion."
        badge={<Badge tone="lavender">IDEA</Badge>}
      />

      <ApiErrorBanner error={error} title="Feed notice" />
      {successMessage && <StateNotice kind="success" title="Feed updated" description={successMessage} />}

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Publish an idea</h2>
        <form onSubmit={handlePublish} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              minLength={3}
              placeholder="Idea title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              aria-label="Journey stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as JourneyStage)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
            placeholder="Describe the problem, solution, and target impact..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              placeholder="Tags (comma-separated, e.g. climate, ai)"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm sm:flex-1"
            />
            <Button type="submit" disabled={publishing}>
              {publishing ? 'Publishing...' : 'Publish idea'}
            </Button>
          </div>
        </form>
      </Card>

      <FilterToolbar>
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <input
            type="search"
            placeholder="Search ideas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-sm sm:w-64"
          />
          <select
            aria-label="Filter by stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as JourneyStage | '')}
            className="rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void loadIdeas()}>
          Apply filter
        </Button>
      </FilterToolbar>

      {loading ? (
        <div className="grid gap-4" aria-label="Loading ideas">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : ideas.length === 0 ? (
        <StateNotice
          kind="empty"
          title="No published ideas found"
          description="Publish an idea above or adjust your search filter."
        />
      ) : (
        <div className="grid gap-4">
          {ideas.map((idea, idx) => (
            <CalmReveal key={idea.id} delay={Math.min(idx * 0.03, 0.15)}>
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
                  <Badge tone="blue">{idea.stage}</Badge>
                </div>
                <p className="text-sm text-slate-700">{idea.summary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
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
          ))}
          <LoadMoreBar
            nextCursor={nextCursor}
            loadingMore={loadingMore}
            itemCount={ideas.length}
            onLoadMore={() => void loadIdeas(search, stageFilter, nextCursor ?? undefined)}
            label="Load more ideas"
            endLabel="All published ideas loaded"
            skeleton={<FeedCardSkeleton />}
          />
        </div>
      )}

      {selectedIdea && (
        <Card className="space-y-4 border-blue-200 bg-blue-50/30">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{selectedIdea.title}</h2>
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
      )}
    </div>
  );
}

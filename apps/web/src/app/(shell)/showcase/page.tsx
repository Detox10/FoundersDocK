'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  MessageSquare,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  FeedCardSkeleton,
  PageHeader,
  StateNotice,
} from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch } from '../../../lib/api';
import { safeExternalUrl } from '../../../lib/url';

interface ShowcaseItem {
  id: string;
  title: string;
  summary: string;
  impactNote: string;
  evidenceUrl?: string | null;
  createdAt?: string;
  author: { id: string; profile?: { displayName: string } | null };
  project?: { id: string; name: string; slug: string } | null;
  _count?: { feedback: number };
}

interface ShowcaseDetail extends ShowcaseItem {
  feedback: Array<{
    id: string;
    comment: string;
    createdAt: string;
    author: { id: string; profile?: { displayName: string } | null };
  }>;
}

export default function ShowcasePage() {
  const [items, setItems] = useState<ShowcaseItem[]>([]);
  const [selected, setSelected] = useState<ShowcaseDetail | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [commenting, setCommenting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [impactNote, setImpactNote] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [comment, setComment] = useState('');

  async function loadShowcases() {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ShowcaseItem[] }>('/showcases');
      setItems(res.items);
      if (res.items.length === 0) {
        setComposerOpen(true);
      }
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  async function inspectShowcase(id: string) {
    setError(null);
    try {
      const detail = await apiFetch<ShowcaseDetail>(`/showcases/${id}`);
      setSelected(detail);
    } catch (err) {
      setError(err);
    }
  }

  useEffect(() => {
    void loadShowcases();
  }, []);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setPublishing(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch('/showcases', {
        method: 'POST',
        body: JSON.stringify({ title, summary, impactNote, evidenceUrl }),
      });
      setTitle('');
      setSummary('');
      setImpactNote('');
      setEvidenceUrl('');
      setComposerOpen(false);
      setSuccessMessage('Showcase published.');
      await loadShowcases();
    } catch (err) {
      setError(err);
    } finally {
      setPublishing(false);
    }
  }

  async function handleFeedback(e: FormEvent) {
    e.preventDefault();
    if (!selected || !comment.trim() || commenting) return;
    setCommenting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/showcases/${selected.id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ comment: comment.trim() }),
      });
      setComment('');
      setSuccessMessage('Feedback submitted.');
      await inspectShowcase(selected.id);
      await loadShowcases();
    } catch (err) {
      setError(err);
    } finally {
      setCommenting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product & Impact Showcase"
        description="Portfolio of shipped builder work with measured impact claims, verified external links, and peer critique."
        badge={<Badge tone="cyan">LAUNCH · PROVE</Badge>}
        actions={
          <Button
            size="sm"
            onClick={() => setComposerOpen((prev) => !prev)}
            aria-expanded={composerOpen}
            aria-controls="showcase-publish-panel"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{composerOpen ? 'Hide Form' : 'Publish Showcase'}</span>
          </Button>
        }
      />

      <ApiErrorBanner error={error} title="Showcase notice" />
      {successMessage ? (
        <StateNotice kind="success" title="Showcase updated" description={successMessage} />
      ) : null}

      {composerOpen ? (
        <Card id="showcase-publish-panel" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Publish a showcase</h2>
            {items.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => setComposerOpen(false)}>
                Close
              </Button>
            ) : null}
          </div>
          <form onSubmit={handlePublish} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                minLength={3}
                disabled={publishing}
                placeholder="Showcase title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
              />
              <input
                type="url"
                disabled={publishing}
                placeholder="Live project or repository URL (https://..., optional)"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                className="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
            <textarea
              required
              minLength={10}
              rows={2}
              disabled={publishing}
              placeholder="Project summary..."
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
            <input
              type="text"
              required
              minLength={3}
              disabled={publishing}
              placeholder="Actual impact & measured outcome (e.g., 14 active beta testers, 40% faster onboarding)"
              value={impactNote}
              onChange={(e) => setImpactNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
            <Button type="submit" size="sm" disabled={publishing}>
              {publishing ? 'Publishing...' : 'Publish showcase'}
            </Button>
          </form>
        </Card>
      ) : null}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2" aria-label="Loading showcases">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : items.length === 0 ? (
        <StateNotice
          kind="empty"
          title="No showcases published yet"
          description="Publish the first shipped project above to build verifiable proof of impact."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item, idx) => {
            const safeEvidence = safeExternalUrl(item.evidenceUrl);
            return (
              <CalmReveal key={item.id} delay={Math.min(idx * 0.03, 0.12)}>
                <Card className="flex h-full flex-col justify-between gap-4">
                  <div className="space-y-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={item.author.profile?.displayName ?? 'Member'} size="sm" />
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-semibold text-slate-900">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-500">
                            By {item.author.profile?.displayName ?? 'Member'}
                            {item.createdAt
                              ? ` · ${new Date(item.createdAt).toLocaleDateString()}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <Badge tone="warning">Self-Reported · Proof-of-Impact v0.2</Badge>
                    </div>

                    <p className="break-words text-sm leading-relaxed text-slate-700">
                      {item.summary}
                    </p>

                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                        <span>Actual Impact & Results</span>
                      </div>
                      <p className="mt-1 break-words text-xs leading-relaxed text-emerald-900/90">
                        {item.impactNote}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {safeEvidence ? (
                        <a
                          href={safeEvidence}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100"
                        >
                          <span>Repository / Evidence</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : item.evidenceUrl ? (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          External URL blocked (non-http(s) protocol)
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          No external evidence link attached
                        </span>
                      )}

                      {item.project ? (
                        <Link
                          href="/workspace"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FolderKanban className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                          <span>{item.project.name}</span>
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      {item._count?.feedback ?? 0} community feedback
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => void inspectShowcase(item.id)}>
                      View & give feedback
                    </Button>
                  </div>
                </Card>
              </CalmReveal>
            );
          })}
        </div>
      )}

      {selected ? (
        <Card className="space-y-4 border-sky-200 bg-sky-50/20">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="break-words text-lg font-semibold text-slate-900">
                  {selected.title}
                </h2>
                <Badge tone="warning">Self-Reported · Proof-of-Impact v0.2</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Community Feedback ({selected.feedback.length})
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>

          <div className="space-y-2">
            {selected.feedback.length === 0 ? (
              <p className="text-sm text-slate-500">
                No feedback yet. Share constructive verification notes below.
              </p>
            ) : (
              selected.feedback.map((f) => (
                <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-slate-900">
                      {f.author.profile?.displayName ?? 'Member'}
                    </p>
                    <span className="text-xs tabular-nums text-slate-400">
                      {new Date(f.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-slate-700">{f.comment}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleFeedback} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              required
              disabled={commenting}
              placeholder="Submit constructive feedback..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-60 sm:flex-1"
            />
            <Button type="submit" size="sm" disabled={commenting}>
              {commenting ? 'Submitting...' : 'Submit'}
            </Button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  CheckCircle2,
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
  EmptyState,
  FeedCardSkeleton,
  Input,
  MOTION_CURVE,
  PageHeader,
  StateNotice,
  Textarea,
} from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { useToast } from '../../../components/ToastProvider';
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
  const { pushToast } = useToast();
  const prefersReduced = useReducedMotion();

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

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSelected(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
      pushToast({
        title: 'Showcase published',
        description: 'Added to the live Product & Impact Showcase.',
        tone: 'proof',
      });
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
      pushToast({
        title: 'Feedback posted',
        description: 'Your critique is now visible on this showcase.',
        tone: 'default',
      });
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
        description="Portfolio of shipped builder work with measured impact notes, sanitized evidence links, and peer critique."
        badge={
          <Badge tone="default" dot>
            {items.length} Showcases
          </Badge>
        }
        actions={
          <Button
            size="sm"
            variant="primary"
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
            <h2 className="text-base font-semibold text-ink">Publish a showcase</h2>
            {items.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => setComposerOpen(false)}>
                Close
              </Button>
            ) : null}
          </div>
          <form onSubmit={handlePublish} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                type="text"
                required
                minLength={3}
                disabled={publishing}
                placeholder="Showcase title"
                aria-label="Showcase title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Input
                type="url"
                disabled={publishing}
                placeholder="Live project or repository URL (https://..., optional)"
                aria-label="Evidence URL"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
              />
            </div>
            <Textarea
              required
              minLength={10}
              rows={2}
              disabled={publishing}
              placeholder="Project summary..."
              aria-label="Showcase summary"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
            <Input
              type="text"
              required
              minLength={3}
              disabled={publishing}
              placeholder="Actual impact & measured outcome (e.g., 14 active beta testers, 40% faster onboarding)"
              aria-label="Actual impact and measured outcome"
              value={impactNote}
              onChange={(e) => setImpactNote(e.target.value)}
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
        <EmptyState
          variant="workspace"
          title="No showcases published yet"
          description="Publish your first shipped product note to build verifiable proof of impact."
          action={
            <Button size="sm" variant="primary" onClick={() => setComposerOpen(true)}>
              Publish Showcase
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item, idx) => {
            const safeEvidence = safeExternalUrl(item.evidenceUrl);
            return (
              <CalmReveal key={item.id} delay={Math.min(idx * 0.03, 0.12)}>
                <motion.div layoutId={`showcase-card-${item.id}`} className="group h-full">
                  <Card
                    interactive
                    spotlight
                    className="flex h-full flex-col justify-between gap-4 transition-transform duration-200 group-hover:scale-[1.005]"
                  >
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={item.author.profile?.displayName ?? 'Member'} size="sm" />
                          <div className="min-w-0">
                            <h3 className="break-words text-base font-semibold text-ink">
                              {item.title}
                            </h3>
                            <p className="text-xs text-inkMuted">
                              By {item.author.profile?.displayName ?? 'Member'}
                              {item.createdAt
                                ? ` · ${new Date(item.createdAt).toLocaleDateString()}`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <Badge tone="warning" dot>
                          Self-Reported · Proof-of-Impact
                        </Badge>
                      </div>

                      <p className="break-words text-sm leading-relaxed text-inkMuted">
                        {item.summary}
                      </p>

                      <div className="rounded-xl border border-border bg-surfaceRaised p-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accentText" aria-hidden="true" />
                          <span>Actual Impact & Results</span>
                        </div>
                        <p className="mt-1 break-words text-xs leading-relaxed text-inkMuted">
                          {item.impactNote}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.project ? (
                            <Link
                              href="/workspace"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-border bg-surfaceRaised px-3 py-1 text-xs font-medium text-ink transition-colors hover:border-borderStrong"
                            >
                              <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{item.project.name}</span>
                            </Link>
                          ) : null}
                          {!safeEvidence && item.evidenceUrl ? (
                            <span className="inline-flex items-center gap-1 text-xs text-warningText">
                              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                              External URL blocked
                            </span>
                          ) : !safeEvidence ? (
                            <span className="text-xs text-inkMuted">
                              No external evidence URL attached
                            </span>
                          ) : null}
                        </div>

                        {safeEvidence ? (
                          <a
                            href={safeEvidence}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            aria-label={`Open repository or evidence for ${item.title}`}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-accentSolid px-3.5 text-xs font-medium text-accentFg transition-opacity hover:opacity-90"
                          >
                            <span>Repository / Evidence</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <span className="inline-flex items-center gap-1 text-xs text-inkMuted">
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        {item._count?.feedback ?? 0} community feedback
                      </span>
                      <Button size="sm" variant="secondary" onClick={() => void inspectShowcase(item.id)}>
                        View & give feedback
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              </CalmReveal>
            );
          })}
        </div>
      )}

      {/* Shared-element layoutId Showcase Detail Modal */}
      <AnimatePresence>
        {selected ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={selected.title}>
            <motion.button
              type="button"
              aria-label="Close showcase detail"
              onClick={() => setSelected(null)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2 }}
              className="fixed inset-0 bg-bg/80 backdrop-blur-sm"
            />
            <motion.div
              layoutId={`showcase-card-${selected.id}`}
              transition={prefersReduced ? { duration: 0 } : { duration: 0.25, ease: MOTION_CURVE }}
              className="relative z-10 max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-surface p-6 shadow-float"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-lg font-semibold text-ink">
                      {selected.title}
                    </h2>
                    <Badge tone="warning" dot>
                      Self-Reported · Proof-of-Impact
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-inkMuted">
                    Community Feedback ({selected.feedback.length})
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
                  Close
                </Button>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-inkMuted">{selected.summary}</p>

              <div className="mt-4 space-y-2 border-t border-border pt-4">
                {selected.feedback.length === 0 ? (
                  <p className="text-sm text-inkMuted">
                    No feedback yet. Share constructive verification notes below.
                  </p>
                ) : (
                  selected.feedback.map((f) => (
                    <div key={f.id} className="rounded-lg border border-border bg-surfaceRaised p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-ink">
                          {f.author.profile?.displayName ?? 'Member'}
                        </p>
                        <span className="text-xs tabular-nums text-inkMuted">
                          {new Date(f.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-inkMuted">{f.comment}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleFeedback} className="mt-4 flex flex-col gap-2 sm:flex-row">
                <div className="min-w-0 sm:flex-1">
                  <Input
                    type="text"
                    required
                    disabled={commenting}
                    placeholder="Submit constructive feedback..."
                    aria-label="Submit constructive feedback"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </div>
                <Button type="submit" size="sm" disabled={commenting}>
                  {commenting ? 'Submitting...' : 'Submit'}
                </Button>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

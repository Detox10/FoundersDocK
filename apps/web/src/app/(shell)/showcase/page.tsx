'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, FeedCardSkeleton, StateNotice } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch } from '../../../lib/api';

interface ShowcaseItem {
  id: string;
  title: string;
  summary: string;
  impactNote: string;
  evidenceUrl?: string | null;
  author: { id: string; profile?: { displayName: string } | null };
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
        body: JSON.stringify({ comment }),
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Product & Impact Showcase
          </h1>
          <p className="text-sm text-slate-600">
            Publish launched outcomes with verifiable links and collect peer feedback.
          </p>
        </div>
        <Badge tone="success">LAUNCH</Badge>
      </div>

      <ApiErrorBanner error={error} title="Showcase notice" />
      {successMessage && (
        <StateNotice kind="success" title="Showcase updated" description={successMessage} />
      )}

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Publish a showcase</h2>
        <form onSubmit={handlePublish} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              minLength={3}
              placeholder="Showcase title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="url"
              placeholder="Evidence URL (optional)"
              value={evidenceUrl}
              onChange={(e) => setEvidenceUrl(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            required
            minLength={10}
            rows={2}
            placeholder="Project summary..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            minLength={3}
            placeholder="Measured impact note"
            value={impactNote}
            onChange={(e) => setImpactNote(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" size="sm" disabled={publishing}>
            {publishing ? 'Publishing...' : 'Publish showcase'}
          </Button>
        </form>
      </Card>

      {loading ? (
        <div className="grid gap-4" aria-label="Loading showcases">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : items.length === 0 ? (
        <StateNotice kind="empty" title="No showcases yet" description="Publish the first showcase above." />
      ) : (
        <div className="grid gap-4">
          {items.map((item, idx) => (
            <CalmReveal key={item.id} delay={Math.min(idx * 0.03, 0.12)}>
              <Card className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={item.author.profile?.displayName ?? 'Member'} size="sm" />
                    <h3 className="break-words text-base font-semibold text-slate-900">{item.title}</h3>
                  </div>
                  <Badge tone="cyan">{item._count?.feedback ?? 0} feedback</Badge>
                </div>
                <p className="break-words text-sm text-slate-700">{item.summary}</p>
                <p className="break-words text-xs font-medium text-emerald-700">Impact: {item.impactNote}</p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-slate-500">
                    By {item.author.profile?.displayName ?? 'Member'}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => void inspectShowcase(item.id)}>
                    View & give feedback
                  </Button>
                </div>
              </Card>
            </CalmReveal>
          ))}
        </div>
      )}

      {selected && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">{selected.title}</h2>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>
          <div className="space-y-2">
            {selected.feedback.map((f) => (
              <div key={f.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <p className="font-medium text-slate-800">
                  {f.author.profile?.displayName ?? 'Member'}
                </p>
                <p className="text-slate-700">{f.comment}</p>
              </div>
            ))}
          </div>
          <form onSubmit={handleFeedback} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              required
              disabled={commenting}
              placeholder="Submit constructive feedback..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60 sm:flex-1"
            />
            <Button type="submit" size="sm" disabled={commenting}>
              {commenting ? 'Submitting...' : 'Submit'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}

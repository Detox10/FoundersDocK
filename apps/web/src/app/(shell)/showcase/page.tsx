'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, FeedCardSkeleton, StateNotice } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { apiFetch, formatApiError } from '../../../lib/api';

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
  const [notice, setNotice] = useState<string | null>(null);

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
      setNotice(null);
    } catch (err) {
      setNotice(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  async function inspectShowcase(id: string) {
    try {
      const detail = await apiFetch<ShowcaseDetail>(`/showcases/${id}`);
      setSelected(detail);
    } catch (err) {
      setNotice(formatApiError(err));
    }
  }

  useEffect(() => {
    void loadShowcases();
  }, []);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/showcases', {
        method: 'POST',
        body: JSON.stringify({ title, summary, impactNote, evidenceUrl }),
      });
      setTitle('');
      setSummary('');
      setImpactNote('');
      setEvidenceUrl('');
      await loadShowcases();
    } catch (err) {
      setNotice(formatApiError(err));
    }
  }

  async function handleFeedback(e: FormEvent) {
    e.preventDefault();
    if (!selected || !comment.trim()) return;
    try {
      await apiFetch(`/showcases/${selected.id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ comment }),
      });
      setComment('');
      await inspectShowcase(selected.id);
      await loadShowcases();
    } catch (err) {
      setNotice(formatApiError(err));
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

      {notice && <StateNotice kind="error" title="Showcase notice" description={notice} />}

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
          <Button type="submit" size="sm">
            Publish showcase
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
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={item.author.profile?.displayName ?? 'Member'} size="sm" />
                    <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                  </div>
                  <Badge tone="cyan">{item._count?.feedback ?? 0} feedback</Badge>
                </div>
                <p className="text-sm text-slate-700">{item.summary}</p>
                <p className="text-xs font-medium text-emerald-700">Impact: {item.impactNote}</p>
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
          <form onSubmit={handleFeedback} className="flex gap-2">
            <input
              type="text"
              required
              placeholder="Submit constructive feedback..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <Button type="submit" size="sm">
              Submit
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}

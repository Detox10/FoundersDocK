'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, ProfileHeaderSkeleton, StateNotice } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch } from '../../../lib/api';

interface MentorItem {
  id: string;
  profile?: {
    displayName: string;
    headline?: string | null;
    skills: string[];
    location?: string | null;
  } | null;
}

interface MentorshipSessionItem {
  id: string;
  topic: string;
  status: string;
  mentor: { id: string; profile?: { displayName: string } | null };
  mentee: { id: string; profile?: { displayName: string } | null };
}

export default function MentorsPage() {
  const [mentors, setMentors] = useState<MentorItem[]>([]);
  const [sessions, setSessions] = useState<MentorshipSessionItem[]>([]);
  const [notice, setNotice] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const [mentorId, setMentorId] = useState('');
  const [topic, setTopic] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const mRes = await apiFetch<{ items: MentorItem[] }>('/mentors');
      setMentors(mRes.items);
      try {
        const sRes = await apiFetch<MentorshipSessionItem[]>('/mentorships');
        setSessions(sRes);
      } catch {
        setSessions([]);
      }
      setNotice(null);
    } catch (err) {
      setNotice(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/mentorships', {
        method: 'POST',
        body: JSON.stringify({ mentorId, topic }),
      });
      setTopic('');
      await loadAll();
    } catch (err) {
      setNotice(err);
    }
  }

  async function act(id: string, action: 'accept' | 'decline') {
    try {
      await apiFetch(`/mentorships/${id}/${action}`, { method: 'POST' });
      await loadAll();
    } catch (err) {
      setNotice(err);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Mentorship</h1>
          <p className="text-sm text-slate-600">
            Connect with mentors and manage mentorship session requests.
          </p>
        </div>
        <Badge tone="lavender">GROW</Badge>
      </div>

      <StateNotice
        kind="info"
        title="Post-Beta Preview (v0.2.0)"
        description="Preview route — scheduled for post-beta release (v0.2.0)."
      />

      <ApiErrorBanner error={notice} title="Mentorship notice" />

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Request a mentorship session</h2>
        <form onSubmit={handleRequest} className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Mentor User UUID"
            value={mentorId}
            onChange={(e) => setMentorId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            minLength={3}
            placeholder="Topic (e.g. GTM strategy, Architecture)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" size="sm">
            Request session
          </Button>
        </form>
      </Card>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-label="Loading mentors">
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
          <ProfileHeaderSkeleton />
        </div>
      ) : mentors.length === 0 ? (
        <StateNotice kind="empty" title="No public mentors listed" description="Check back soon." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {mentors.map((m, idx) => (
            <CalmReveal key={m.id} delay={Math.min(idx * 0.03, 0.12)}>
              <Card className="space-y-3">
                <div className="flex items-center gap-3">
                  <Avatar name={m.profile?.displayName ?? m.id} size="md" />
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-slate-900">
                      {m.profile?.displayName ?? m.id}
                    </h3>
                    <p className="text-sm text-slate-600">{m.profile?.headline ?? 'Mentor'}</p>
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setMentorId(m.id)}>
                  Select mentor
                </Button>
              </Card>
            </CalmReveal>
          ))}
        </div>
      )}

      {sessions.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">My mentorship sessions</h2>
          {sessions.map((s) => (
            <Card key={s.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium text-slate-900">{s.topic}</p>
                <p className="text-xs text-slate-500">
                  Mentor: {s.mentor.profile?.displayName ?? s.mentor.id} · Mentee:{' '}
                  {s.mentee.profile?.displayName ?? s.mentee.id} · {s.status}
                </p>
              </div>
              {s.status === 'REQUESTED' && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => void act(s.id, 'accept')}>
                    Accept
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void act(s.id, 'decline')}>
                    Decline
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

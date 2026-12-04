'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, FeedCardSkeleton, PageHeader, StateNotice } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch } from '../../../lib/api';

type OpportunityType = 'COLLABORATION' | 'FUNDING' | 'MENTORSHIP' | 'GRANT' | 'HIRING';
type ApplicationReviewStatus = 'UNDER_REVIEW' | 'SHORTLISTED' | 'ACCEPTED' | 'REJECTED';

interface OpportunityItem {
  id: string;
  posterId: string;
  title: string;
  description: string;
  type: OpportunityType;
  status: string;
  poster: { id: string; profile?: { displayName: string } | null };
  _count?: { applications: number };
}

interface ApplicationItem {
  id: string;
  status: string;
  coverNote?: string | null;
  applicant: {
    id: string;
    profile?: { displayName: string; headline?: string | null } | null;
  };
}

export default function OpportunitiesPage() {
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<OpportunityType>('COLLABORATION');

  const [coverNotes, setCoverNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);

  async function loadOpportunities() {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: OpportunityItem[] }>('/opportunities');
      setOpportunities(res.items);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOpportunities();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch('/opportunities', {
        method: 'POST',
        body: JSON.stringify({ title, description, type }),
      });
      setTitle('');
      setDescription('');
      setSuccessMessage('Opportunity published.');
      await loadOpportunities();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  }

  async function handleApply(opportunityId: string) {
    if (applyingId) return;
    setApplyingId(opportunityId);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/opportunities/${opportunityId}/applications`, {
        method: 'POST',
        body: JSON.stringify({ coverNote: coverNotes[opportunityId] || undefined }),
      });
      setSuccessMessage('Application submitted.');
      await loadOpportunities();
    } catch (err) {
      setError(err);
    } finally {
      setApplyingId(null);
    }
  }

  async function loadApplications(opportunityId: string) {
    setReviewingId(opportunityId);
    setError(null);
    try {
      const res = await apiFetch<ApplicationItem[]>(`/opportunities/${opportunityId}/applications`);
      setApplications(res);
    } catch (err) {
      setApplications([]);
      setError(err);
    }
  }

  async function updateStatus(
    opportunityId: string,
    applicationId: string,
    status: ApplicationReviewStatus,
  ) {
    if (updatingAppId) return;
    setUpdatingAppId(applicationId);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiFetch(`/opportunities/${opportunityId}/applications/${applicationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSuccessMessage(`Application marked ${status}.`);
      await loadApplications(opportunityId);
    } catch (err) {
      setError(err);
    } finally {
      setUpdatingAppId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunities & Hiring"
        description="Publish roles or grants, apply with a cover note, and review applicants."
        badge={<Badge tone="cyan">LAUNCH</Badge>}
      />

      <ApiErrorBanner error={error} title="Opportunities notice" />
      {successMessage && (
        <StateNotice kind="success" title="Opportunities status" description={successMessage} />
      )}

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Publish an opportunity</h2>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              minLength={3}
              placeholder="Role or opportunity title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              aria-label="Opportunity type"
              value={type}
              onChange={(e) => setType(e.target.value as OpportunityType)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="COLLABORATION">COLLABORATION</option>
              <option value="HIRING">HIRING</option>
              <option value="FUNDING">FUNDING</option>
              <option value="MENTORSHIP">MENTORSHIP</option>
              <option value="GRANT">GRANT</option>
            </select>
          </div>
          <textarea
            required
            minLength={10}
            rows={2}
            placeholder="Describe responsibilities, expectations, or grant criteria..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" size="sm" disabled={creating}>
            {creating ? 'Publishing...' : 'Publish opportunity'}
          </Button>
        </form>
      </Card>

      {loading ? (
        <div className="grid gap-4" aria-label="Loading opportunities">
          <FeedCardSkeleton />
          <FeedCardSkeleton />
          <FeedCardSkeleton />
        </div>
      ) : opportunities.length === 0 ? (
        <StateNotice kind="empty" title="No open opportunities" description="Publish one above." />
      ) : (
        <div className="grid gap-4">
          {opportunities.map((opp, idx) => (
            <CalmReveal key={opp.id} delay={Math.min(idx * 0.03, 0.12)}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Avatar name={opp.poster.profile?.displayName ?? 'Member'} size="sm" />
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{opp.title}</h3>
                      <p className="text-xs tabular-nums text-slate-500">
                        Posted by {opp.poster.profile?.displayName ?? 'Member'} ·{' '}
                        {opp._count?.applications ?? 0} applications
                      </p>
                    </div>
                  </div>
                  <Badge tone="blue">{opp.type}</Badge>
                </div>
                <p className="break-words text-sm text-slate-700">{opp.description}</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <input
                    type="text"
                    placeholder="Optional cover note..."
                    value={coverNotes[opp.id] ?? ''}
                    onChange={(e) =>
                      setCoverNotes((prev) => ({ ...prev, [opp.id]: e.target.value }))
                    }
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:flex-1"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={applyingId === opp.id}
                      onClick={() => void handleApply(opp.id)}
                    >
                      {applyingId === opp.id ? 'Applying...' : 'Apply'}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => void loadApplications(opp.id)}>
                      Review applicants
                    </Button>
                  </div>
                </div>
              </Card>
            </CalmReveal>
          ))}
        </div>
      )}

      {reviewingId && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Applicant Review</h2>
            <Button size="sm" variant="ghost" onClick={() => setReviewingId(null)}>
              Close
            </Button>
          </div>
          {applications.length === 0 ? (
            <p className="text-sm text-slate-500">No applications to display.</p>
          ) : (
            applications.map((app) => (
              <div
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {app.applicant.profile?.displayName ?? app.applicant.id}
                  </p>
                  {app.coverNote && <p className="text-slate-600">{app.coverNote}</p>}
                  <Badge tone="neutral">{app.status}</Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED'] as ApplicationReviewStatus[]).map(
                    (st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant="secondary"
                        disabled={updatingAppId === app.id}
                        onClick={() => void updateStatus(reviewingId, app.id, st)}
                      >
                        {st}
                      </Button>
                    ),
                  )}
                </div>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}

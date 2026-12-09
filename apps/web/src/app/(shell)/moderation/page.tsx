'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, EmptyState, Input, PageHeader, StateNotice, Textarea } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch, formatApiError, isAuthRequiredError, isNetworkOfflineError } from '../../../lib/api';

type TargetType = 'USER' | 'IDEA' | 'PROJECT' | 'OPPORTUNITY' | 'MESSAGE';

interface ModerationReportItem {
  id: string;
  targetType: TargetType;
  targetId: string;
  reason: string;
  details?: string | null;
  status: string;
  createdAt: string;
}

export default function ModerationPage() {
  const [targetType, setTargetType] = useState<TargetType>('IDEA');
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [queueError, setQueueError] = useState<unknown>(null);

  async function loadQueue() {
    try {
      const res = await apiFetch<{ items: ModerationReportItem[] }>('/moderation/reports');
      setReports(res.items);
      setQueueError(null);
    } catch (err) {
      setQueueError(err);
    }
  }

  useEffect(() => {
    void loadQueue();
  }, []);

  async function handleSubmitReport(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          details: details.trim() || undefined,
        }),
      });
      setTargetId('');
      setReason('');
      setDetails('');
      setNotice('Report submitted for moderation review.');
      await loadQueue();
    } catch (err) {
      setNotice(formatApiError(err));
    }
  }

  async function reviewReport(id: string, status: 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED') {
    try {
      await apiFetch(`/moderation/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadQueue();
    } catch (err) {
      setNotice(formatApiError(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trust, Safety & Moderation"
        description="Report abusive accounts or content; admin review queue enforces server-side RBAC."
        badge={<Badge tone="warning">Moderation</Badge>}
      />

      <StateNotice
        kind="info"
        title="Post-Beta Preview (v0.2.0)"
        description="Preview route — scheduled for post-beta release (v0.2.0)."
      />

      {notice && <StateNotice kind="success" title="Report status" description={notice} />}

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-ink">Submit a safety report</h2>
        <form onSubmit={handleSubmitReport} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Target type"
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as TargetType)}
              className="min-h-[40px] rounded-lg border border-border bg-surfaceRaised px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <option value="IDEA">IDEA</option>
              <option value="USER">USER</option>
              <option value="PROJECT">PROJECT</option>
              <option value="OPPORTUNITY">OPPORTUNITY</option>
              <option value="MESSAGE">MESSAGE</option>
            </select>
            <div className="sm:col-span-2">
              <Input
                type="text"
                required
                placeholder="Target UUID"
                aria-label="Target UUID"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
              />
            </div>
          </div>
          <Input
            type="text"
            required
            minLength={3}
            placeholder="Reason (e.g. Spam, Harassment, Misleading listing)"
            aria-label="Report reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Textarea
            rows={2}
            placeholder="Optional details..."
            aria-label="Report details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
          <Button type="submit" size="sm">
            Submit report
          </Button>
        </form>
      </Card>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Admin Moderation Queue</h2>
        {queueError ? (
          isAuthRequiredError(queueError) || isNetworkOfflineError(queueError) ? (
            <ApiErrorBanner error={queueError} title="Moderation queue" />
          ) : (
            <StateNotice
              kind="permission-denied"
              title="Admin access required"
              description={formatApiError(queueError)}
            />
          )
        ) : reports.length === 0 ? (
          <EmptyState
            variant="default"
            title="Queue is clear"
            description="No open moderation reports require review right now."
          />
        ) : (
          reports.map((rep, idx) => (
            <CalmReveal key={rep.id} delay={Math.min(idx * 0.02, 0.1)}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-ink">
                    {rep.targetType} · {rep.reason}
                  </p>
                  <p className="break-all font-mono text-xs text-inkMuted">
                    Target: {rep.targetId} · Status: {rep.status}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void reviewReport(rep.id, 'RESOLVED')}
                  >
                    Resolve
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void reviewReport(rep.id, 'DISMISSED')}
                  >
                    Dismiss
                  </Button>
                </div>
              </Card>
            </CalmReveal>
          ))
        )}
      </div>
    </div>
  );
}

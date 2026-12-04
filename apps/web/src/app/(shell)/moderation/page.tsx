'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, StateNotice } from '@innovanta/ui';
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Trust, Safety & Moderation
          </h1>
          <p className="text-sm text-slate-600">
            Report abusive accounts or content; admin review queue enforces server-side RBAC.
          </p>
        </div>
        <Badge tone="warning">Moderation</Badge>
      </div>

      <StateNotice
        kind="info"
        title="Post-Beta Preview (v0.2.0)"
        description="Preview route — scheduled for post-beta release (v0.2.0)."
      />

      {notice && <StateNotice kind="success" title="Report status" description={notice} />}

      <Card className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Submit a safety report</h2>
        <form onSubmit={handleSubmitReport} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              aria-label="Target type"
              value={targetType}
              onChange={(e) => setTargetType(e.target.value as TargetType)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="IDEA">IDEA</option>
              <option value="USER">USER</option>
              <option value="PROJECT">PROJECT</option>
              <option value="OPPORTUNITY">OPPORTUNITY</option>
              <option value="MESSAGE">MESSAGE</option>
            </select>
            <input
              type="text"
              required
              placeholder="Target UUID"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="text"
            required
            minLength={3}
            placeholder="Reason (e.g. Spam, Harassment, Misleading listing)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Optional details..."
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <Button type="submit" size="sm">
            Submit report
          </Button>
        </form>
      </Card>

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Admin Moderation Queue</h2>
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
          <StateNotice kind="empty" title="Queue is clear" description="No open moderation reports." />
        ) : (
          reports.map((rep, idx) => (
            <CalmReveal key={rep.id} delay={Math.min(idx * 0.02, 0.1)}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-slate-900">
                    {rep.targetType} · {rep.reason}
                  </p>
                  <p className="break-all font-mono text-xs text-slate-500">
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

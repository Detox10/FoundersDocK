'use client';

import { useEffect, useState } from 'react';
import { Avatar, Badge, Button, Card, FilterToolbar, PageHeader, StateNotice, TableRowSkeleton } from '@innovanta/ui';
import { SharedActivePill } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch } from '../../../lib/api';

interface ConnectionUser {
  id: string;
  profile?: { displayName: string; headline?: string | null; skills: string[] } | null;
}

interface ConnectionRecord {
  id: string;
  requesterId: string;
  recipientId: string;
  status: string;
  message?: string | null;
  requester: ConnectionUser;
  recipient: ConnectionUser;
}

interface ConnectionsResponse {
  accepted: ConnectionRecord[];
  incoming: ConnectionRecord[];
  outgoing: ConnectionRecord[];
  rejected: ConnectionRecord[];
  cancelled: ConnectionRecord[];
}

type StatusFilter = 'ALL' | 'ACCEPTED' | 'PENDING' | 'REJECTED' | 'CANCELLED';

export default function NetworkPage() {
  const [data, setData] = useState<ConnectionsResponse | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  async function loadConnections(filter: StatusFilter = statusFilter) {
    setLoading(true);
    try {
      const qs = filter === 'ALL' ? '' : `?status=${filter}`;
      const res = await apiFetch<ConnectionsResponse>(`/connections${qs}`);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadConnections(statusFilter);
  }, [statusFilter]);

  async function act(path: string, method: 'POST' | 'DELETE') {
    setError(null);
    try {
      await apiFetch(path, { method });
      await loadConnections();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Network"
        description="Manage incoming, outgoing, and accepted collaborator connections."
        badge={<Badge tone="blue">CONNECT</Badge>}
      />

      <FilterToolbar>
        <span className="text-xs font-medium text-slate-500">Filter connection status</span>
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/70 p-1">
          {(['ALL', 'PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`relative rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                statusFilter === status ? 'text-sky-800' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {statusFilter === status ? <SharedActivePill layoutId="network-status-pill" /> : null}
              <span className="relative z-10">{status}</span>
            </button>
          ))}
        </div>
      </FilterToolbar>

      <ApiErrorBanner error={error} title="Network notice" />

      {loading ? (
        <div className="space-y-3" aria-label="Loading network connections">
          <TableRowSkeleton />
          <TableRowSkeleton />
          <TableRowSkeleton />
        </div>
      ) : !data ? (
        error ? null : (
          <StateNotice
            kind="permission-denied"
            title="Sign in required"
            description="Sign in at /auth to view and manage your connection requests."
          />
        )
      ) : (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Incoming requests ({data.incoming.length})
            </h2>
            {data.incoming.length === 0 ? (
              <p className="text-sm text-slate-500">No incoming requests.</p>
            ) : (
              data.incoming.map((req) => (
                <Card key={req.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={req.requester.profile?.displayName ?? 'Member'} size="sm" />
                    <div>
                      <p className="font-medium text-slate-900">
                        {req.requester.profile?.displayName ?? 'Member'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {req.requester.profile?.headline ?? 'Collaborator'}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void act(`/connections/${req.id}/accept`, 'POST')}>
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void act(`/connections/${req.id}/reject`, 'POST')}
                    >
                      Reject
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Outgoing requests ({data.outgoing.length})
            </h2>
            {data.outgoing.length === 0 ? (
              <p className="text-sm text-slate-500">No outgoing requests.</p>
            ) : (
              data.outgoing.map((req) => (
                <Card key={req.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900">
                      {req.recipient.profile?.displayName ?? 'Member'}
                    </p>
                    <p className="text-xs text-slate-500">Pending acceptance</p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void act(`/connections/${req.id}/cancel`, 'POST')}
                  >
                    Cancel request
                  </Button>
                </Card>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Connected collaborators ({data.accepted.length})
            </h2>
            {data.accepted.length === 0 ? (
              <p className="text-sm text-slate-500">No accepted connections yet.</p>
            ) : (
              data.accepted.map((conn) => (
                <Card key={conn.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900">
                      {conn.requester.profile?.displayName ?? 'Member'} ↔{' '}
                      {conn.recipient.profile?.displayName ?? 'Member'}
                    </p>
                    <p className="text-xs text-slate-500">Connected</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void act(`/connections/${conn.id}`, 'DELETE')}
                  >
                    Remove
                  </Button>
                </Card>
              ))
            )}
          </section>

          {(data.rejected.length > 0 || data.cancelled.length > 0) && (
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                History ({data.rejected.length + data.cancelled.length})
              </h2>
              {[...data.rejected, ...data.cancelled].map((item) => (
                <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-slate-900">
                      {item.requester.profile?.displayName ?? 'Member'} ↔{' '}
                      {item.recipient.profile?.displayName ?? 'Member'}
                    </p>
                    <p className="text-xs text-slate-500">Status: {item.status}</p>
                  </div>
                  <Badge tone="neutral">{item.status}</Badge>
                </Card>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

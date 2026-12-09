'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  FilterToolbar,
  PageHeader,
  StateNotice,
  TableRowSkeleton,
  Tabs,
} from '@innovanta/ui';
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        badge={<Badge tone="accent">CONNECT</Badge>}
      />

      <FilterToolbar>
        <span className="text-xs font-medium text-inkMuted">Filter connection status</span>
        <Tabs
          layoutId="network-status-pill"
          ariaLabel="Connection status filter"
          activeId={statusFilter}
          onChange={(id) => setStatusFilter(id as StatusFilter)}
          tabs={[
            { id: 'ALL', label: 'ALL' },
            { id: 'PENDING', label: 'PENDING' },
            { id: 'ACCEPTED', label: 'ACCEPTED' },
            { id: 'REJECTED', label: 'REJECTED' },
            { id: 'CANCELLED', label: 'CANCELLED' },
          ]}
        />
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
            <h2 className="text-base font-semibold text-ink">
              Incoming requests ({data.incoming.length})
            </h2>
            {data.incoming.length === 0 ? (
              <p className="text-sm text-inkMuted">No incoming requests.</p>
            ) : (
              data.incoming.map((req) => (
                <Card key={req.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={req.requester.profile?.displayName ?? 'Member'} size="sm" />
                    <div>
                      <p className="font-medium text-ink">
                        {req.requester.profile?.displayName ?? 'Member'}
                      </p>
                      <p className="text-xs text-inkMuted">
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
            <h2 className="text-base font-semibold text-ink">
              Outgoing requests ({data.outgoing.length})
            </h2>
            {data.outgoing.length === 0 ? (
              <p className="text-sm text-inkMuted">No outgoing requests.</p>
            ) : (
              data.outgoing.map((req) => (
                <Card key={req.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">
                      {req.recipient.profile?.displayName ?? 'Member'}
                    </p>
                    <p className="text-xs text-inkMuted">Pending acceptance</p>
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
            <h2 className="text-base font-semibold text-ink">
              Connected collaborators ({data.accepted.length})
            </h2>
            {data.accepted.length === 0 ? (
              <EmptyState
                variant="discover"
                title="No accepted connections yet"
                description="Browse active builders on Discover to send your first collaborator connection."
                action={
                  <Link href="/discover">
                    <Button size="sm" variant="primary">
                      Explore Builders
                    </Button>
                  </Link>
                }
              />
            ) : (
              data.accepted.map((conn) => (
                <Card key={conn.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">
                      {conn.requester.profile?.displayName ?? 'Member'} ↔{' '}
                      {conn.recipient.profile?.displayName ?? 'Member'}
                    </p>
                    <p className="text-xs text-inkMuted">Connected</p>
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
              <h2 className="text-base font-semibold text-ink">
                History ({data.rejected.length + data.cancelled.length})
              </h2>
              {[...data.rejected, ...data.cancelled].map((item) => (
                <Card key={item.id} className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink">
                      {item.requester.profile?.displayName ?? 'Member'} ↔{' '}
                      {item.recipient.profile?.displayName ?? 'Member'}
                    </p>
                    <p className="text-xs text-inkMuted">Status: {item.status}</p>
                  </div>
                  <Badge tone="muted">{item.status}</Badge>
                </Card>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

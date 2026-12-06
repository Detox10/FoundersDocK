'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Card, LoadMoreBar, StateNotice, TableRowSkeleton } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { apiFetch, buildQueryPath, type CursorPage } from '../../../lib/api';
import { createRealtimeClient } from '../../../lib/realtime';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body?: string | null;
  readAt?: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [realtimeLive, setRealtimeLive] = useState(false);

  async function loadNotifications(cursor?: string) {
    if (cursor) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    try {
      const path = buildQueryPath('/notifications', { cursor });
      const res = await apiFetch<CursorPage<NotificationItem> & { unreadCount: number }>(path);
      setItems((prev) =>
        cursor
          ? [...prev, ...res.items.filter((item) => !prev.some((p) => p.id === item.id))]
          : res.items,
      );
      setNextCursor(res.nextCursor ?? null);
      setUnreadCount(res.unreadCount);
      setError(null);
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    let active = true;
    let socket: ReturnType<typeof createRealtimeClient> | null = null;
    void loadNotifications().then((authenticated) => {
      if (!active || !authenticated) return;
      socket = createRealtimeClient();
      socket.on('connect', () => {
        if (active) setRealtimeLive(true);
      });
      socket.on('disconnect', () => {
        if (active) setRealtimeLive(false);
      });
      socket.on('connect_error', () => {
        if (active) setRealtimeLive(false);
      });
      socket.on('notification:new', (evt) => {
        if (!active) return;
        setItems((prev) => (prev.some((n) => n.id === evt.id) ? prev : [evt, ...prev]));
        setUnreadCount((prev) => prev + 1);
      });
    });

    return () => {
      active = false;
      socket?.disconnect();
    };
  }, []);

  async function markRead(id: string) {
    const prevItems = items;
    const prevUnread = unreadCount;
    const now = new Date().toISOString();
    setMarkingId(id);
    setItems((curr) => curr.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? now } : n)));
    setUnreadCount((curr) => Math.max(0, curr - 1));
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
    } catch (err) {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      setError(err);
    } finally {
      setMarkingId(null);
    }
  }

  async function markAllRead() {
    const prevItems = items;
    const prevUnread = unreadCount;
    const now = new Date().toISOString();
    setMarkingAll(true);
    setItems((curr) => curr.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    setUnreadCount(0);
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
    } catch (err) {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      setError(err);
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-600">
            Activity alerts for connections, applications, and messages.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={realtimeLive ? 'success' : error ? 'warning' : 'neutral'}>
            {realtimeLive ? 'Live' : error ? 'Connection paused' : 'Syncing'}
          </Badge>
          <Badge tone={unreadCount > 0 ? 'blue' : 'neutral'}>{unreadCount} unread</Badge>
          {unreadCount > 0 && (
            <Button
              size="sm"
              variant="secondary"
              disabled={markingAll}
              onClick={() => void markAllRead()}
            >
              {markingAll ? 'Marking...' : 'Mark all read'}
            </Button>
          )}
        </div>
      </div>

      <ApiErrorBanner error={error} title="Notifications notice" />

      {loading ? (
        <div className="space-y-3" aria-label="Loading notifications">
          <TableRowSkeleton />
          <TableRowSkeleton />
          <TableRowSkeleton />
        </div>
      ) : items.length === 0 ? (
        <StateNotice
          kind="empty"
          title="No notifications"
          description="You are all caught up."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n, idx) => (
            <CalmReveal key={n.id} delay={Math.min(idx * 0.02, 0.1)}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">{n.title}</h2>
                    <Badge tone={n.readAt ? 'neutral' : 'blue'}>
                      {n.readAt ? 'Read' : 'Unread'}
                    </Badge>
                  </div>
                  {n.body && <p className="text-sm text-slate-600">{n.body}</p>}
                  <p className="text-xs tabular-nums text-slate-400">
                    {n.type} · {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
                {!n.readAt && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={markingId === n.id || markingAll}
                    onClick={() => void markRead(n.id)}
                  >
                    {markingId === n.id ? 'Marking...' : 'Mark read'}
                  </Button>
                )}
              </Card>
            </CalmReveal>
          ))}
          <LoadMoreBar
            nextCursor={nextCursor}
            loadingMore={loadingMore}
            itemCount={items.length}
            onLoadMore={() => void loadNotifications(nextCursor ?? undefined)}
            label="Load more notifications"
            endLabel="All notifications loaded"
            skeleton={<TableRowSkeleton />}
          />
        </div>
      )}
    </div>
  );
}

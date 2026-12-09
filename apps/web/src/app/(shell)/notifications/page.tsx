'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadMoreBar,
  PageHeader,
  TableRowSkeleton,
} from '@innovanta/ui';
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
      <PageHeader
        title="Notifications"
        description="Activity alerts for connections, applications, and messages."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={realtimeLive ? 'proof' : error ? 'warning' : 'muted'} dot>
              {realtimeLive ? 'Live' : error ? 'Connection paused' : 'Syncing'}
            </Badge>
            <Badge tone={unreadCount > 0 ? 'accent' : 'muted'}>{unreadCount} unread</Badge>
          </div>
        }
        actions={
          unreadCount > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={markingAll}
              onClick={() => void markAllRead()}
            >
              {markingAll ? 'Marking...' : 'Mark all read'}
            </Button>
          ) : undefined
        }
      />

      <ApiErrorBanner error={error} title="Notifications notice" />

      {loading ? (
        <div className="space-y-3" aria-label="Loading notifications">
          <TableRowSkeleton />
          <TableRowSkeleton />
          <TableRowSkeleton />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          variant="messages"
          title="No notifications"
          description="You are all caught up across Validation Lab alerts, connections, and messages."
          action={
            <Link href="/validate">
              <Button size="sm" variant="primary">
                Open Validation Lab
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((n, idx) => (
            <CalmReveal key={n.id} delay={Math.min(idx * 0.02, 0.1)}>
              <Card
                interactive
                className={`flex flex-wrap items-center justify-between gap-3 ${
                  !n.readAt ? 'border-accent/40 bg-accentSoft/20' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-ink">{n.title}</h2>
                    <Badge tone={n.readAt ? 'muted' : 'accent'}>
                      {n.readAt ? 'Read' : 'Unread'}
                    </Badge>
                  </div>
                  {n.body && <p className="text-sm text-inkMuted">{n.body}</p>}
                  <p className="text-xs tabular-nums text-inkMuted">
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

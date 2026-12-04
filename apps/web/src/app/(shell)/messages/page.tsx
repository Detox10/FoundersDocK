'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Avatar, Badge, Button, Card, LoadMoreBar, StateNotice, TableRowSkeleton } from '@innovanta/ui';
import { CalmReveal } from '../../../components/motion/MotionSystem';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { UserPicker, type PickerUser } from '../../../components/UserPicker';
import { apiFetch, buildQueryPath, type CursorPage } from '../../../lib/api';
import { createRealtimeClient, type RealtimeClient } from '../../../lib/realtime';

interface ConversationItem {
  id: string;
  title?: string | null;
  unreadCount?: number;
  members: Array<{
    userId: string;
    user: { id: string; profile?: { displayName: string } | null };
  }>;
  messages: Array<{ id: string; body: string; createdAt: string }>;
}

interface MessageItem {
  id: string;
  body: string;
  createdAt: string;
  pending?: boolean;
  sender: { id: string; profile?: { displayName: string } | null } | null;
}

export default function MessagesPage() {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [messagesNextCursor, setMessagesNextCursor] = useState<string | null>(null);
  const [loadingMoreMessages, setLoadingMoreMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [creatingConv, setCreatingConv] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | undefined>(undefined);

  const [selectedParticipants, setSelectedParticipants] = useState<PickerUser[]>([]);
  const [convTitle, setConvTitle] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [realtimeStatus, setRealtimeStatus] = useState<'disconnected' | 'connected'>('disconnected');
  const socketRef = useRef<RealtimeClient | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedId;

  async function loadConversations() {
    setLoading(true);
    try {
      const res = await apiFetch<ConversationItem[]>('/conversations');
      setConversations(res);
      setError(null);
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function openConversation(id: string, cursor?: string) {
    if (cursor) {
      setLoadingMoreMessages(true);
    } else {
      setSelectedId(id);
      socketRef.current?.emit('conversation:join', { conversationId: id });
    }
    try {
      const path = buildQueryPath(`/conversations/${id}/messages`, { cursor });
      const res = await apiFetch<CursorPage<MessageItem>>(path);
      setMessages((prev) =>
        cursor
          ? [...prev, ...res.items.filter((m) => !prev.some((p) => p.id === m.id))]
          : res.items,
      );
      setMessagesNextCursor(res.nextCursor ?? null);
      if (!cursor) {
        await apiFetch(`/conversations/${id}/read`, { method: 'POST' });
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)),
        );
      }
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMoreMessages(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiFetch<{ user: { id: string } }>('/auth/me')
      .then((res) => {
        if (active) setCurrentUserId(res.user.id);
      })
      .catch(() => undefined);
    void loadConversations().then((authenticated) => {
      if (!active || !authenticated) return;
      const socket = createRealtimeClient();
      socketRef.current = socket;
      socket.on('connect', () => {
        if (!active) return;
        setRealtimeStatus('connected');
        if (selectedIdRef.current) {
          socket.emit('conversation:join', { conversationId: selectedIdRef.current });
        }
      });
      socket.on('disconnect', () => {
        if (active) setRealtimeStatus('disconnected');
      });
      socket.on('connect_error', () => {
        if (active) setRealtimeStatus('disconnected');
      });
      socket.on('message:new', (evt) => {
        if (!active) return;
        if (selectedIdRef.current === evt.conversationId) {
          setMessages((prev) =>
            prev.some((m) => m.id === evt.id)
              ? prev
              : [
                  ...prev,
                  {
                    id: evt.id,
                    body: evt.body,
                    createdAt: evt.createdAt,
                    sender: evt.senderId ? { id: evt.senderId } : null,
                  },
                ],
          );
        } else {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === evt.conversationId
                ? { ...c, unreadCount: (c.unreadCount ?? 0) + 1 }
                : c,
            ),
          );
        }
      });
      socket.on('message:read', (evt) => {
        if (!active) return;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === evt.conversationId && typeof evt.unreadCount === 'number'
              ? { ...c, unreadCount: evt.unreadCount }
              : c,
          ),
        );
      });
    });

    return () => {
      active = false;
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  async function handleCreateConversation(e: FormEvent) {
    e.preventDefault();
    if (creatingConv || selectedParticipants.length === 0) return;
    setCreatingConv(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const participantIds = selectedParticipants.map((u) => u.id);
      const created = await apiFetch<{ id: string }>('/conversations', {
        method: 'POST',
        body: JSON.stringify({
          title: convTitle.trim() || undefined,
          participantIds,
        }),
      });
      setSelectedParticipants([]);
      setConvTitle('');
      setSuccessMessage('Conversation started.');
      await loadConversations();
      await openConversation(created.id);
    } catch (err) {
      setError(err);
    } finally {
      setCreatingConv(false);
    }
  }

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    const draft = messageBody.trim();
    if (!selectedId || !draft || sendingMessage) return;
    const tempId = `optimistic-${Date.now()}`;
    setSendingMessage(true);
    setMessageBody('');
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        body: draft,
        createdAt: new Date().toISOString(),
        pending: true,
        sender: { id: 'me', profile: { displayName: 'You' } },
      },
    ]);
    try {
      await apiFetch(`/conversations/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: draft }),
      });
      await openConversation(selectedId);
      await loadConversations();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setMessageBody(draft);
      setError(err);
    } finally {
      setSendingMessage(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Messages</h1>
          <p className="text-sm text-slate-600">
            Authorized conversations protected by server-side membership checks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={realtimeStatus === 'connected' ? 'success' : 'neutral'}>
            {realtimeStatus === 'connected' ? 'Live' : 'Auto-sync / Offline'}
          </Badge>
          <Badge tone="blue">BUILD</Badge>
        </div>
      </div>

      <ApiErrorBanner error={error} title="Messaging notice" />
      {successMessage && (
        <StateNotice kind="success" title="Messaging updated" description={successMessage} />
      )}

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Start a conversation</h2>
        <form onSubmit={handleCreateConversation} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <UserPicker
              mode="multiple"
              id="msg-participants"
              label="Participants"
              placeholder="Search builders by name or @username..."
              value={selectedParticipants}
              onChange={setSelectedParticipants}
              excludeUserId={currentUserId}
              disabled={creatingConv}
            />
            <div className="space-y-2">
              <label htmlFor="msg-conv-title" className="block text-xs font-medium text-slate-700">
                Conversation title (optional)
              </label>
              <input
                id="msg-conv-title"
                type="text"
                disabled={creatingConv}
                placeholder="e.g. Beta launch sync"
                value={convTitle}
                onChange={(e) => setConvTitle(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={creatingConv || selectedParticipants.length === 0}
          >
            {creatingConv ? 'Creating...' : 'Create conversation'}
          </Button>
        </form>
      </Card>

      {loading ? (
        <div className="space-y-3" aria-label="Loading conversations">
          <TableRowSkeleton />
          <TableRowSkeleton />
          <TableRowSkeleton />
        </div>
      ) : conversations.length === 0 ? (
        <StateNotice
          kind="empty"
          title="No conversations yet"
          description="Sign in at /auth and search for a builder above to start a conversation."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-2">
            {conversations.map((c, idx) => {
              const label =
                c.title ?? c.members.map((m) => m.user.profile?.displayName ?? 'Member').join(', ');
              return (
                <CalmReveal key={c.id} delay={Math.min(idx * 0.02, 0.1)}>
                  <Card
                    className={`cursor-pointer space-y-1 ${selectedId === c.id ? 'border-sky-300 bg-sky-50/40' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={label} size="sm" />
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900">{label}</h3>
                          {(c.unreadCount ?? 0) > 0 && (
                            <Badge tone="blue">{c.unreadCount} unread</Badge>
                          )}
                        </div>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => void openConversation(c.id)}>
                        Open
                      </Button>
                    </div>
                    {c.messages[0] && (
                      <p className="truncate text-xs text-slate-500">{c.messages[0].body}</p>
                    )}
                  </Card>
                </CalmReveal>
              );
            })}
          </div>

          <Card className="space-y-4 lg:col-span-2">
            {!selectedId ? (
              <p className="text-sm text-slate-500">Select a conversation to view messages.</p>
            ) : (
              <>
                <div className="max-h-80 space-y-2 overflow-y-auto">
                  {messages.length === 0 ? (
                    <p className="text-sm text-slate-500">No messages in this thread yet.</p>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-lg border p-3 text-sm ${
                          m.pending
                            ? 'border-sky-200 bg-sky-50/50 opacity-80'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-700">
                            {m.sender?.profile?.displayName ?? m.sender?.id ?? 'Deleted user'}
                          </p>
                          {m.pending ? (
                            <span className="text-[11px] font-medium text-sky-700">Sending...</span>
                          ) : null}
                        </div>
                        <p className="break-words text-slate-900">{m.body}</p>
                      </div>
                    ))
                  )}
                </div>
                <LoadMoreBar
                  nextCursor={messagesNextCursor}
                  loadingMore={loadingMoreMessages}
                  itemCount={messages.length}
                  onLoadMore={() =>
                    selectedId && void openConversation(selectedId, messagesNextCursor ?? undefined)
                  }
                  label="Load more messages"
                  endLabel="End of thread"
                />
                <form onSubmit={handleSendMessage} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    required
                    disabled={sendingMessage}
                    placeholder="Write a message..."
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60 sm:flex-1"
                  />
                  <Button type="submit" size="sm" disabled={sendingMessage}>
                    {sendingMessage ? 'Sending...' : 'Send'}
                  </Button>
                </form>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

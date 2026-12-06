'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquare, Send, Users } from 'lucide-react';
import {
  AuthPromptCard,
  Avatar,
  Badge,
  Button,
  Card,
  LoadMoreBar,
  PageHeader,
  StateNotice,
  TableRowSkeleton,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { useToast } from '../../../components/ToastProvider';
import { UserPicker, type PickerUser } from '../../../components/UserPicker';
import { apiFetch, buildQueryPath, isAuthRequiredError, type CursorPage } from '../../../lib/api';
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
  const { pushToast } = useToast();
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
      pushToast({
        title: 'Conversation started',
        description: 'Thread ready for real-time collaboration.',
        tone: 'lime',
      });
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
        sender: { id: currentUserId ?? 'me', profile: { displayName: 'You' } },
      },
    ]);
    try {
      await apiFetch(`/conversations/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: draft }),
      });
      await openConversation(selectedId);
      await loadConversations();
      pushToast({
        title: 'Message sent',
        description: 'Delivered to conversation participants.',
        tone: 'obsidian',
      });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setMessageBody(draft);
      setError(err);
    } finally {
      setSendingMessage(false);
    }
  }

  const activeConversation = conversations.find((c) => c.id === selectedId);
  const authBlocked = !loading && isAuthRequiredError(error);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Messages"
        description="Coordinate sprints, product feedback, and direct builder threads in real time."
        badge={
          realtimeStatus === 'connected' ? (
            <Badge tone="lime">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full animate-pulse bg-emerald-600 motion-reduce:animate-none"
              />
              <span>Live</span>
            </Badge>
          ) : (
            <Badge tone={error ? 'warning' : 'neutral'}>
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${error ? 'bg-amber-600' : 'bg-[#6B7280]'}`}
              />
              <span>{error ? 'Connection paused' : 'Syncing'}</span>
            </Badge>
          )
        }
      />

      {authBlocked ? (
        <AuthPromptCard
          title="Sign in to view your messages"
          description="Direct threads and team conversations require an authenticated builder session."
        />
      ) : (
        <>
          <ApiErrorBanner error={error} />
          {successMessage && (
            <StateNotice
              kind="success"
              title={successMessage}
              description="Thread is active and synced with participants."
            />
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              <Card className="space-y-3.5">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[#111318]">Start Conversation</h2>
                </div>
                <form onSubmit={handleCreateConversation} className="space-y-3">
                  <UserPicker
                    id="msg-participants"
                    mode="multiple"
                    label="Collaborators"
                    placeholder="Search builders by name, @username, or skill..."
                    value={selectedParticipants}
                    onChange={setSelectedParticipants}
                    excludeUserIds={currentUserId ? [currentUserId] : []}
                  />
                  <div>
                    <label
                      htmlFor="msg-conv-title"
                      className="block text-xs font-medium text-[#4B5563]"
                    >
                      Thread title (optional)
                    </label>
                    <input
                      id="msg-conv-title"
                      type="text"
                      placeholder="Optional title (e.g., Launch Sync)"
                      value={convTitle}
                      onChange={(e) => setConvTitle(e.target.value)}
                      className="mt-1 w-full rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 px-4 py-2 text-sm text-[#111318] placeholder:text-[#4B5563]/70 focus:border-[#111318] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={creatingConv || selectedParticipants.length === 0}
                    className="w-full"
                  >
                    {creatingConv ? 'Creating...' : 'Create conversation'}
                  </Button>
                </form>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#111318]">Conversations</h2>
                  <Badge tone="neutral">{conversations.length}</Badge>
                </div>

                {loading ? (
                  <TableRowSkeleton />
                ) : conversations.length === 0 ? (
                  <StateNotice
                    kind="empty"
                    title="No conversations yet"
                    description="Create a thread above with a collaborator to get started."
                  />
                ) : (
                  <div className="space-y-2">
                    {conversations.map((c) => {
                      const isActive = c.id === selectedId;
                      const names = c.members
                        .map((m) => m.user.profile?.displayName ?? 'Builder')
                        .join(', ');
                      const lastMsg = c.messages[0]?.body;
                      return (
                        <div
                          key={c.id}
                          className={`rounded-2xl border p-3.5 transition-colors ${
                            isActive
                              ? 'border-[#111318] bg-[#111318] text-white'
                              : 'border-[#E6E8EC] bg-[#F5F6F8] text-[#111318] hover:border-[#111318]/25'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p
                                  className={`truncate text-sm font-semibold ${
                                    isActive ? 'text-white' : 'text-[#111318]'
                                  }`}
                                >
                                  {c.title || 'Direct Thread'}
                                </p>
                                {(c.unreadCount ?? 0) > 0 ? (
                                  <Badge tone="lime">{c.unreadCount}</Badge>
                                ) : null}
                              </div>
                              <p
                                className={`mt-0.5 truncate text-xs ${
                                  isActive ? 'text-white/75' : 'text-[#4B5563]'
                                }`}
                              >
                                {names || 'Team chat'}
                              </p>
                              {lastMsg ? (
                                <p
                                  className={`mt-1 truncate text-xs ${
                                    isActive ? 'text-white/60' : 'text-[#4B5563]/80'
                                  }`}
                                >
                                  {lastMsg}
                                </p>
                              ) : null}
                            </div>
                            <Button
                              size="sm"
                              variant={isActive ? 'accent' : 'secondary'}
                              onClick={() => openConversation(c.id)}
                            >
                              {isActive ? 'Active' : 'Open'}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            <Card className="flex min-h-[460px] min-w-0 flex-col justify-between gap-4">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E8EC] pb-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#111318] text-[#C8F352]">
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold text-[#111318]">
                        {activeConversation?.title || 'Direct Thread'}
                      </h2>
                      <p className="truncate text-xs text-[#4B5563]">
                        {activeConversation
                          ? activeConversation.members
                              .map((m) => m.user.profile?.displayName ?? 'Builder')
                              .join(', ')
                          : 'Select a conversation on the left to inspect messages.'}
                      </p>
                    </div>
                  </div>
                  {realtimeStatus === 'connected' ? (
                    <Badge tone="lime" dot>
                      Live
                    </Badge>
                  ) : error ? (
                    <Badge tone="warning" dot>
                      Connection paused
                    </Badge>
                  ) : null}
                </div>

                {!selectedId ? (
                  <StateNotice
                    kind="empty"
                    title="No thread selected"
                    description="Open an existing conversation or start a new one with a teammate."
                  />
                ) : messages.length === 0 ? (
                  <StateNotice
                    kind="empty"
                    title="No messages yet"
                    description="Send the first message below to kick off collaboration."
                  />
                ) : (
                  <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                    {messages.map((m) => {
                      const isSelf = Boolean(
                        currentUserId && (m.sender?.id === currentUserId || m.pending),
                      );
                      const senderName = m.sender?.profile?.displayName ?? 'Builder';
                      return (
                        <div
                          key={m.id}
                          className={`flex items-end gap-2.5 ${isSelf ? 'justify-end' : 'justify-start'}`}
                        >
                          {!isSelf ? <Avatar name={senderName} size="sm" /> : null}
                          <div
                            className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                              isSelf
                                ? 'rounded-br-sm bg-[#111318] text-white'
                                : 'rounded-bl-sm bg-[#EEF0F4] text-[#111318]'
                            }`}
                          >
                            <div
                              className={`mb-1 flex items-center gap-2 text-[11px] ${
                                isSelf ? 'text-white/65' : 'text-[#4B5563]'
                              }`}
                            >
                              <span className="font-semibold">{senderName}</span>
                              <span>·</span>
                              <span className="tabular-nums">
                                {new Date(m.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {m.body}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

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
              </div>

              {selectedId && (
                <form
                  onSubmit={handleSendMessage}
                  className="flex flex-col gap-2.5 border-t border-[#E6E8EC] pt-3.5 sm:flex-row sm:items-center"
                >
                  <input
                    type="text"
                    required
                    disabled={sendingMessage}
                    placeholder="Write a message..."
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    className="w-full min-w-0 rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/70 px-4 py-2.5 text-sm text-[#111318] placeholder:text-[#4B5563]/70 focus:border-[#111318] focus:bg-white focus:outline-none disabled:opacity-60 sm:flex-1"
                  />
                  <Button type="submit" size="sm" disabled={sendingMessage || !messageBody.trim()}>
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{sendingMessage ? 'Sending...' : 'Send'}</span>
                  </Button>
                </form>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

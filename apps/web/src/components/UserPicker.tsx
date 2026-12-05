'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Avatar, Badge, TableRowSkeleton } from '@innovanta/ui';
import { apiFetch, buildQueryPath, formatApiError, type CursorPage } from '../lib/api';

export interface PickerUser {
  /** Always User.id (never Profile.id), matching POST /conversations and POST /projects/:id/members. */
  id: string;
  displayName: string;
  username?: string | null;
  headline?: string | null;
  skills?: string[];
  source?: 'connection' | 'directory';
}

interface ProfileDirectoryItem {
  id: string;
  userId: string;
  username?: string | null;
  displayName: string;
  headline?: string | null;
  skills?: string[];
}

interface ConnectionPeer {
  id: string;
  profile?: {
    username?: string | null;
    displayName: string;
    headline?: string | null;
    skills?: string[];
  } | null;
}

interface ConnectionsListResponse {
  accepted: Array<{
    requesterId: string;
    recipientId: string;
    requester: ConnectionPeer;
    recipient: ConnectionPeer;
  }>;
}

export interface UserPickerProps {
  mode: 'single' | 'multiple';
  value: PickerUser[];
  onChange: (users: PickerUser[]) => void;
  label: string;
  placeholder?: string;
  excludeUserId?: string;
  excludeUserIds?: string[];
  includeConnections?: boolean;
  disabled?: boolean;
  id?: string;
}

export function UserPicker({
  mode,
  value,
  onChange,
  label,
  placeholder = 'Search builders by name or @username...',
  excludeUserId,
  excludeUserIds = [],
  includeConnections = true,
  disabled = false,
  id,
}: UserPickerProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [directoryResults, setDirectoryResults] = useState<PickerUser[]>([]);
  const [connections, setConnections] = useState<PickerUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const excludedSet = useMemo(() => {
    const set = new Set<string>(excludeUserIds);
    if (excludeUserId) set.add(excludeUserId);
    for (const u of value) set.add(u.id);
    return set;
  }, [excludeUserId, excludeUserIds, value]);

  // Preload accepted connections as quick-pick suggestions when signed in.
  useEffect(() => {
    if (!includeConnections) return;
    let active = true;
    apiFetch<ConnectionsListResponse>('/connections?status=ACCEPTED&limit=12')
      .then((res) => {
        if (!active) return;
        const seen = new Set<string>();
        const mapped: PickerUser[] = [];
        for (const conn of res.accepted ?? []) {
          const peer =
            excludeUserId && conn.requesterId === excludeUserId
              ? conn.recipient
              : excludeUserId && conn.recipientId === excludeUserId
                ? conn.requester
                : conn.recipient;
          if (!peer?.id || seen.has(peer.id)) continue;
          seen.add(peer.id);
          mapped.push({
            id: peer.id,
            displayName: peer.profile?.displayName ?? 'Builder',
            username: peer.profile?.username ?? null,
            headline: peer.profile?.headline ?? null,
            skills: peer.profile?.skills ?? [],
            source: 'connection',
          });
        }
        setConnections(mapped);
      })
      .catch(() => {
        if (active) setConnections([]);
      });
    return () => {
      active = false;
    };
  }, [excludeUserId, includeConnections]);

  // Debounced live search against /profiles (exposes Profile.userId cleanly without private emails).
  useEffect(() => {
    if (!open || disabled) return;
    let cancelled = false;
    const cleaned = query.trim().replace(/^@+/, '');

    setLoading(true);
    const timer = setTimeout(() => {
      const path = buildQueryPath('/profiles', {
        q: cleaned || undefined,
        limit: 12,
      });
      apiFetch<CursorPage<ProfileDirectoryItem>>(path)
        .then((res) => {
          if (cancelled) return;
          setDirectoryResults(
            res.items.map((p) => ({
              id: p.userId,
              displayName: p.displayName,
              username: p.username ?? null,
              headline: p.headline ?? null,
              skills: p.skills ?? [],
              source: 'directory',
            })),
          );
          setSearchError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setDirectoryResults([]);
          setSearchError(formatApiError(err));
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query, disabled]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const options = useMemo(() => {
    const cleaned = query.trim().replace(/^@+/, '').toLowerCase();
    const merged = new Map<string, PickerUser>();

    for (const c of connections) {
      if (excludedSet.has(c.id)) continue;
      if (
        !cleaned ||
        c.displayName.toLowerCase().includes(cleaned) ||
        (c.username ?? '').toLowerCase().includes(cleaned) ||
        (c.headline ?? '').toLowerCase().includes(cleaned)
      ) {
        merged.set(c.id, c);
      }
    }
    for (const d of directoryResults) {
      if (excludedSet.has(d.id) || merged.has(d.id)) continue;
      merged.set(d.id, d);
    }
    return Array.from(merged.values());
  }, [connections, directoryResults, excludedSet, query]);

  function selectUser(user: PickerUser) {
    if (mode === 'single') {
      onChange([user]);
    } else {
      if (!value.some((u) => u.id === user.id)) {
        onChange([...value, user]);
      }
    }
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  }

  function removeUser(userId: string) {
    onChange(value.filter((u) => u.id !== userId));
  }

  return (
    <div ref={containerRef} className="relative w-full min-w-0 space-y-2">
      <label htmlFor={inputId} className="block text-xs font-medium text-[#4B5563]">
        {label}
      </label>

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Selected builders">
          {value.map((user) => (
            <span
              key={user.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E2E5EB] bg-[#EEF0F4] py-1 pr-1.5 pl-2 text-xs font-medium text-[#111318]"
            >
              <Avatar name={user.displayName} size="sm" />
              <span className="truncate">{user.displayName}</span>
              {user.username ? (
                <span className="hidden truncate text-[11px] text-[#4B5563] sm:inline">
                  @{user.username}
                </span>
              ) : null}
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remove ${user.displayName}`}
                onClick={() => removeUser(user.id)}
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[#4B5563] transition-colors hover:bg-[#111318]/10 hover:text-[#111318] disabled:opacity-50"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4B5563]"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setActiveIndex(-1);
            } else if (e.key === 'ArrowDown' && open && options.length > 0) {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % options.length);
            } else if (e.key === 'ArrowUp' && open && options.length > 0) {
              e.preventDefault();
              setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
            } else if (e.key === 'Enter' && open && activeIndex >= 0 && options[activeIndex]) {
              e.preventDefault();
              selectUser(options[activeIndex]);
            }
          }}
          className="w-full min-w-0 rounded-full border border-[#E2E5EB] bg-[#F5F6F8]/60 py-2 pr-4 pl-10 text-sm text-[#111318] placeholder:text-[#4B5563]/70 focus:border-[#111318] focus:bg-white focus:outline-none disabled:opacity-60"
        />
      </div>

      {open && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Builder search results"
          className="absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-[#E6E8EC] bg-white p-1.5 shadow-[0_12px_32px_rgba(17,19,24,0.12)]"
        >
          {loading ? (
            <div className="space-y-1.5 p-1" aria-label="Searching builders">
              <p className="px-2 text-xs text-[#4B5563]">Searching builders...</p>
              <TableRowSkeleton />
            </div>
          ) : searchError ? (
            <p className="px-3 py-2 text-xs text-red-700">{searchError}</p>
          ) : options.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[#4B5563]">
              No builders found matching your query
            </p>
          ) : (
            <ul className="space-y-1">
              {options.map((user, idx) => (
                <li key={user.id} role="option" aria-selected={idx === activeIndex}>
                  <button
                    type="button"
                    onClick={() => selectUser(user)}
                    className={`flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      idx === activeIndex
                        ? 'bg-[#111318] text-white'
                        : 'text-[#111318] hover:bg-[#F5F6F8]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Avatar name={user.displayName} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`truncate text-sm font-medium ${
                              idx === activeIndex ? 'text-white' : 'text-[#111318]'
                            }`}
                          >
                            {user.displayName}
                          </span>
                          {user.username ? (
                            <span
                              className={`truncate text-xs ${
                                idx === activeIndex ? 'text-white/75' : 'text-[#4B5563]'
                              }`}
                            >
                              @{user.username}
                            </span>
                          ) : null}
                        </div>
                        {user.headline ? (
                          <p
                            className={`truncate text-xs ${
                              idx === activeIndex ? 'text-white/80' : 'text-[#4B5563]'
                            }`}
                          >
                            {user.headline}
                          </p>
                        ) : null}
                        {user.skills && user.skills.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {user.skills.slice(0, 3).map((skill) => (
                              <Badge
                                key={skill}
                                tone={idx === activeIndex ? 'lime' : 'neutral'}
                              >
                                {skill}
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {user.source === 'connection' ? (
                      <Badge tone={idx === activeIndex ? 'lime' : 'obsidian'} dot>
                        Connected
                      </Badge>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

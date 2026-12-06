'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  MessageSquare,
  Search,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Badge, Modal, StateNotice, TableRowSkeleton } from '@innovanta/ui';
import { siteConfig } from '../config/site';
import { apiFetch, formatApiError } from '../lib/api';
import { OrbitalNavHub } from './OrbitalNavHub';
import { ToastProvider } from './ToastProvider';

interface CommandEntry {
  key: string;
  label: string;
  meta: string;
  href: string;
  kind: 'action' | 'result';
}

function pageTitleForPath(pathname: string): string {
  if (pathname.startsWith('/validate')) return 'Validation Lab';
  if (pathname.startsWith('/discover')) return 'Discover';
  if (pathname.startsWith('/workspace')) return 'My Projects';
  if (pathname.startsWith('/leaderboard')) return 'Leaderboard';
  if (pathname.startsWith('/profile') || pathname.startsWith('/u/')) return 'Profile';
  if (pathname.startsWith('/cohorts')) return 'Cohorts';
  if (pathname.startsWith('/report')) return 'Validation Report';
  if (pathname.startsWith('/messages')) return 'Messages';
  if (pathname.startsWith('/notifications')) return 'Notifications';
  if (pathname.startsWith('/showcase')) return 'Showcase';
  if (pathname.startsWith('/feed')) return 'Ecosystem Feed';
  if (pathname.startsWith('/onboarding')) return 'Onboarding';
  if (pathname.startsWith('/auth')) return 'Account';
  return 'FoundersDocK';
}

interface GlobalSearchItem {
  id: string;
  type: 'user' | 'idea' | 'project' | 'opportunity' | 'organization';
  title: string;
  subtitle: string | null;
}

function routeForSearchType(type: GlobalSearchItem['type']): string {
  switch (type) {
    case 'user':
      return '/discover';
    case 'idea':
      return '/feed';
    case 'project':
      return '/workspace';
    case 'opportunity':
      return '/opportunities';
    case 'organization':
      return '/organizations';
  }
}

function BrandEmblem() {
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#111318] text-[#C8F352] shadow-sm">
      <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="10" width="4" height="4" fill="#C8F352" />
        <rect x="6" y="6" width="4" height="4" fill="#FFFFFF" />
        <rect x="10" y="2" width="4" height="4" fill="#C8F352" />
      </svg>
    </span>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    let active = true;
    apiFetch<{ items: Array<{ id: string; readAt?: string | null }> }>('/notifications?limit=20')
      .then((res) => {
        if (!active) return;
        const unread = res.items.filter((item) => !item.readAt).length;
        setUnreadCount(unread);
      })
      .catch(() => {
        if (active) setUnreadCount(0);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchOpen) {
      setSearchQuery('');
      setSelectedIdx(0);
      return;
    }
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    const timer = setTimeout(() => {
      apiFetch<{ items: GlobalSearchItem[] }>(
        `/search?q=${encodeURIComponent(trimmed)}&limit=10`,
      )
        .then((res) => {
          if (cancelled) return;
          setSearchResults(res.items);
          setSearchError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setSearchResults([]);
          setSearchError(formatApiError(err));
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchOpen, searchQuery]);

  const matchingActions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return siteConfig.commandActions;
    return siteConfig.commandActions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        a.keywords.some((k) => k.includes(q)),
    );
  }, [searchQuery]);

  const commandEntries: CommandEntry[] = useMemo(() => {
    const actionEntries: CommandEntry[] = matchingActions.map((a) => ({
      key: `action-${a.id}`,
      label: a.label,
      meta: a.hint,
      href: a.href,
      kind: 'action',
    }));
    const resultEntries: CommandEntry[] = searchResults.map((item) => ({
      key: `result-${item.type}-${item.id}`,
      label: item.title,
      meta: item.type,
      href: routeForSearchType(item.type),
      kind: 'result',
    }));
    return [...actionEntries, ...resultEntries];
  }, [matchingActions, searchResults]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [commandEntries.length]);

  function executeEntry(entry: CommandEntry | undefined) {
    if (!entry) return;
    setSearchOpen(false);
    router.push(entry.href);
  }

  const activeRouteTitle = pageTitleForPath(pathname);

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#F6F7F8] text-[#111318]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#111318] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-md"
        >
          Skip to main content
        </a>

        {/* Unique Circular Orbital Hover Hub + Mobile Tap Hub */}
        <OrbitalNavHub onOpenSearch={() => setSearchOpen(true)} />

        {/* Airy Full-Canvas Content Shell */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-10">
          <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-[#F5F6F8]/85 backdrop-blur-md">
            <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 md:pl-24 md:pr-8">
              <div className="flex min-w-0 items-center gap-2.5">
                <Link
                  href="/"
                  className="fdk-btn-tactile flex min-h-[36px] items-center gap-2 font-semibold tracking-tight text-[#111318]"
                >
                  <BrandEmblem />
                  <span className="text-sm font-semibold tracking-tight">
                    {siteConfig.brand.name}
                  </span>
                </Link>
                <span className="hidden text-zinc-300 sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="hidden truncate rounded-full border border-zinc-200/80 bg-white px-2.5 py-0.5 text-xs font-medium text-[#111318] shadow-[0_1px_2px_rgba(17,19,24,0.03)] sm:inline-flex">
                  {activeRouteTitle}
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <Link
                  href="/messages"
                  aria-label="Messages"
                  className={`fdk-btn-tactile inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full border ${
                    pathname === '/messages'
                      ? 'border-[#111318] bg-[#111318] text-white'
                      : 'border-zinc-200/80 bg-white text-[#111318] hover:bg-[#EEF0F4]'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/notifications"
                  aria-label="Notifications"
                  className={`fdk-btn-tactile relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full border ${
                    pathname === '/notifications'
                      ? 'border-[#111318] bg-[#111318] text-white'
                      : 'border-zinc-200/80 bg-white text-[#111318] hover:bg-[#EEF0F4]'
                  }`}
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 ? (
                    <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C8F352] px-1 text-[10px] font-bold tabular-nums text-[#111318] ring-2 ring-[#F5F6F8]">
                      {unreadCount}
                    </span>
                  ) : null}
                </Link>

                <Link
                  href="/auth"
                  aria-label="Account"
                  className="fdk-btn-tactile inline-flex min-h-[36px] min-w-[36px] items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white px-3 text-xs font-medium text-[#111318] hover:bg-[#EEF0F4]"
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Account</span>
                </Link>
              </div>
            </div>
          </header>

          <main
            id="main-content"
            className="mx-auto w-full min-w-0 max-w-[1200px] flex-1 px-4 pt-4 pb-10 sm:px-6 md:pl-24 md:pr-8"
          >
            <div key={pathname} className="fdk-page-enter space-y-5">
              {children}
            </div>
          </main>
        </div>

        {/* Actionable Ctrl/Cmd+K Command Bar */}
        <Modal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          title={`${siteConfig.brand.name} Command Bar`}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 focus-within:border-[#111318] focus-within:bg-white">
              <Search className="h-4 w-4 shrink-0 text-[#525866]" aria-hidden="true" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (commandEntries.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedIdx((prev) => (prev + 1) % commandEntries.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedIdx((prev) =>
                      prev <= 0 ? commandEntries.length - 1 : prev - 1,
                    );
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    executeEntry(commandEntries[selectedIdx]);
                  }
                }}
                placeholder="Jump to a workflow or search builders, projects..."
                aria-label="Command bar input"
                className="w-full bg-transparent text-sm text-[#111318] placeholder:text-[#525866] focus:outline-none"
              />
            </div>

            {matchingActions.length > 0 ? (
              <div className="space-y-1.5">
                <p className="px-1 text-[11px] font-semibold tracking-wider text-[#525866] uppercase">
                  Quick Actions
                </p>
                <ul className="space-y-1">
                  {matchingActions.map((action, idx) => {
                    const active = idx === selectedIdx;
                    return (
                      <li key={action.id}>
                        <button
                          type="button"
                          onClick={() => executeEntry(commandEntries[idx])}
                          className={`flex min-h-[40px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 text-left text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#111318] bg-[#111318] text-white'
                              : 'border-[#E5E7EB] bg-white text-[#111318] hover:bg-[#F6F7F8]'
                          }`}
                        >
                          <span>{action.label}</span>
                          <Badge tone={active ? 'lime' : 'neutral'}>{action.hint}</Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            {searchQuery.trim().length >= 2 ? (
              searchLoading ? (
                <div className="space-y-2">
                  <TableRowSkeleton />
                  <TableRowSkeleton />
                </div>
              ) : searchError ? (
                <StateNotice kind="error" title="Search unavailable" description={searchError} />
              ) : searchResults.length === 0 ? (
                <p className="px-1 text-xs text-[#525866]">
                  No indexed people or projects matched &ldquo;{searchQuery.trim()}&rdquo;.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <p className="px-1 text-[11px] font-semibold tracking-wider text-[#525866] uppercase">
                    Live Results
                  </p>
                  <ul className="max-h-56 space-y-1.5 overflow-y-auto">
                    {searchResults.map((item, rIdx) => {
                      const entryIdx = matchingActions.length + rIdx;
                      const active = entryIdx === selectedIdx;
                      return (
                        <li key={`${item.type}-${item.id}`}>
                          <button
                            type="button"
                            onClick={() => executeEntry(commandEntries[entryIdx])}
                            className={`flex min-h-[42px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 text-left transition-colors ${
                              active
                                ? 'border-[#111318] bg-[#111318] text-white'
                                : 'border-[#E5E7EB] bg-white text-[#111318] hover:bg-[#F6F7F8]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{item.title}</p>
                              {item.subtitle ? (
                                <p
                                  className={`truncate text-xs ${
                                    active ? 'text-white/75' : 'text-[#525866]'
                                  }`}
                                >
                                  {item.subtitle}
                                </p>
                              ) : null}
                            </div>
                            <Badge tone={active ? 'lime' : 'obsidian'}>{item.type}</Badge>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )
            ) : null}
          </div>
        </Modal>
      </div>
    </ToastProvider>
  );
}

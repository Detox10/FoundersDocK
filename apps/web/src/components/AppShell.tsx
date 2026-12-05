'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Award,
  Bell,
  Compass,
  FlaskConical,
  FolderKanban,
  MessageSquare,
  Plus,
  Search,
  User,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Badge, Button, Modal, StateNotice, TableRowSkeleton } from '@innovanta/ui';
import { siteConfig } from '../config/site';
import { apiFetch, formatApiError } from '../lib/api';
import { ToastProvider } from './ToastProvider';

type IconKey = 'test' | 'discover' | 'projects' | 'leaderboard' | 'profile';

interface GlobalSearchItem {
  id: string;
  type: 'user' | 'idea' | 'project' | 'opportunity' | 'organization';
  title: string;
  subtitle: string | null;
}

interface CommandEntry {
  key: string;
  label: string;
  meta: string;
  href: string;
  kind: 'action' | 'result';
}

function NavIcon({ iconKey, className }: { iconKey: IconKey; className?: string }) {
  switch (iconKey) {
    case 'test':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'discover':
      return <Compass className={className} aria-hidden="true" />;
    case 'projects':
      return <FolderKanban className={className} aria-hidden="true" />;
    case 'leaderboard':
      return <Award className={className} aria-hidden="true" />;
    case 'profile':
      return <User className={className} aria-hidden="true" />;
  }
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

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#F6F7F8] text-[#111318] md:flex">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#111318] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-md"
        >
          Skip to main content
        </a>

        {/* Focused 5-Tab Desktop Left Sidebar */}
        <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[76px] md:shrink-0 md:flex-col md:justify-between md:border-r md:border-[#E5E7EB] md:bg-white md:px-3 md:py-5 lg:w-[224px] lg:px-4">
          <div className="space-y-6">
            <Link
              href="/"
              className="flex min-h-[40px] items-center justify-center gap-2.5 rounded-2xl px-1.5 font-semibold tracking-tight text-[#111318] lg:justify-start"
            >
              <BrandEmblem />
              <span className="hidden text-sm font-semibold tracking-tight lg:inline">
                {siteConfig.brand.name}
              </span>
            </Link>

            <nav aria-label="Primary navigation" className="space-y-1">
              {siteConfig.primaryNav.map(({ href, label, iconKey }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    title={label}
                    className={`flex min-h-[42px] items-center justify-center gap-3 rounded-full px-3 py-2 text-sm font-medium transition-colors lg:justify-start ${
                      active
                        ? 'bg-[#111318] text-white shadow-sm'
                        : 'text-[#525866] hover:bg-[#F6F7F8] hover:text-[#111318]'
                    }`}
                  >
                    <NavIcon iconKey={iconKey} className="h-4 w-4 shrink-0" />
                    <span className="hidden truncate lg:inline">{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="pt-4">
            <Link href="/validate?launch=1" aria-label="Launch a new test campaign" className="block">
              <Button size="md" variant="accent" className="w-full justify-center px-0 lg:px-4">
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Launch Test</span>
              </Button>
            </Link>
          </div>
        </aside>

        {/* Main Content Shell */}
        <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-10">
          <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-[#F6F7F8]/95 backdrop-blur-xl">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2.5 px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <Link
                  href="/"
                  className="flex min-h-[38px] items-center gap-2 font-semibold tracking-tight text-[#111318] md:hidden"
                >
                  <BrandEmblem />
                  <span className="text-sm">{siteConfig.brand.name}</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Open command bar"
                  className="inline-flex min-h-[38px] min-w-[38px] items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-xs font-medium text-[#525866] shadow-[0_1px_2px_rgba(17,19,24,0.03)] transition-colors hover:border-[#CFD4DC] hover:text-[#111318]"
                >
                  <Search className="h-3.5 w-3.5 text-[#525866]" aria-hidden="true" />
                  <span className="hidden sm:inline">Search or jump…</span>
                  <kbd className="hidden rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-2 py-0.5 font-mono text-[10px] text-[#525866] md:inline">
                    ⌘K
                  </kbd>
                </button>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <Link
                  href="/messages"
                  aria-label="Messages"
                  className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border transition-colors ${
                    pathname === '/messages'
                      ? 'border-[#111318] bg-[#111318] text-white'
                      : 'border-[#E5E7EB] bg-white text-[#111318] hover:bg-[#EEF0F4]'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/notifications"
                  aria-label="Notifications"
                  className={`relative inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border transition-colors ${
                    pathname === '/notifications'
                      ? 'border-[#111318] bg-[#111318] text-white'
                      : 'border-[#E5E7EB] bg-white text-[#111318] hover:bg-[#EEF0F4]'
                  }`}
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 ? (
                    <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C8F352] px-1 text-[10px] font-bold tabular-nums text-[#111318] ring-2 ring-[#F6F7F8]">
                      {unreadCount}
                    </span>
                  ) : null}
                </Link>

                <Link
                  href="/validate?launch=1"
                  aria-label="Launch test campaign"
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#C8F352] px-3.5 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#BBE83E]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Launch</span>
                </Link>

                <Link
                  href="/auth"
                  aria-label="Account"
                  className="inline-flex min-h-[38px] min-w-[38px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#111318] transition-colors hover:bg-[#EEF0F4]"
                >
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Account</span>
                </Link>
              </div>
            </div>
          </header>

          <main
            id="main-content"
            className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8"
          >
            {children}
          </main>
        </div>

        {/* Focused 4-Icon Mobile Bottom Tab Bar (< md) */}
        <div className="fixed bottom-3 left-1/2 z-40 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 md:hidden">
          <nav
            aria-label="Mobile bottom navigation"
            className="flex items-center gap-1 rounded-full border border-[#1B1F27] bg-[#111318] px-2 py-1.5 text-white shadow-[0_14px_34px_rgba(17,19,24,0.28)]"
          >
            {siteConfig.mobileNav.map(({ href, label, iconKey }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  aria-label={label}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#C8F352] font-semibold text-[#111318]'
                      : 'text-slate-300 hover:bg-[#1B1F27] hover:text-white'
                  }`}
                >
                  <NavIcon iconKey={iconKey} className="h-4 w-4 shrink-0" />
                  <span className="text-[11px]">{label}</span>
                </Link>
              );
            })}
          </nav>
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

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Briefcase,
  Building2,
  Compass,
  FlaskConical,
  FolderKanban,
  Home,
  LayoutGrid,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Badge, Button, Modal, StateNotice, TableRowSkeleton, springs } from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { apiFetch, formatApiError } from '../lib/api';
import { JourneyStageRibbon, SharedActivePill } from './motion/MotionSystem';

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  stage: JourneyStage;
  icon: typeof Home;
  primaryDesktop?: boolean;
  primaryMobile?: boolean;
}

interface GlobalSearchItem {
  id: string;
  type: 'user' | 'idea' | 'project' | 'opportunity' | 'organization';
  title: string;
  subtitle: string | null;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/feed', label: 'Home / Feed', shortLabel: 'Feed', stage: 'IDEA', icon: Home, primaryDesktop: true, primaryMobile: true },
  { href: '/discover', label: 'Discover', shortLabel: 'Discover', stage: 'CONNECT', icon: Compass, primaryDesktop: true, primaryMobile: true },
  { href: '/validate', label: 'Validation Lab', shortLabel: 'Validate', stage: 'BUILD', icon: FlaskConical, primaryDesktop: true, primaryMobile: true },
  { href: '/workspace', label: 'Workspace', shortLabel: 'Workspace', stage: 'BUILD', icon: FolderKanban, primaryDesktop: true, primaryMobile: true },
  { href: '/messages', label: 'Messages', shortLabel: 'Messages', stage: 'BUILD', icon: MessageSquare, primaryDesktop: true, primaryMobile: true },
  { href: '/network', label: 'My Network', shortLabel: 'Network', stage: 'CONNECT', icon: Users, primaryDesktop: true },
  { href: '/notifications', label: 'Notifications', shortLabel: 'Alerts', stage: 'LAUNCH', icon: Bell, primaryDesktop: true },
  { href: '/showcase', label: 'Showcase', shortLabel: 'Showcase', stage: 'LAUNCH', icon: Sparkles, primaryDesktop: true },
  { href: '/profile', label: 'Profile', shortLabel: 'Profile', stage: 'GROW', icon: User, primaryDesktop: true },
  { href: '/opportunities', label: 'Opportunities', shortLabel: 'Jobs', stage: 'LAUNCH', icon: Briefcase },
  { href: '/organizations', label: 'Organizations', shortLabel: 'Orgs', stage: 'GROW', icon: Building2 },
  { href: '/auth', label: 'Account', shortLabel: 'Account', stage: 'GROW', icon: User },
];

const PRIMARY_DOCK_ITEMS = NAV_ITEMS.filter((item) => item.primaryDesktop);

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

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const activeNav = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  useEffect(() => {
    setMoreOpen(false);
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
        setMoreOpen(false);
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && moreOpen) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  useEffect(() => {
    if (!searchOpen) return;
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
        `/search?q=${encodeURIComponent(trimmed)}&limit=12`,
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
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchOpen, searchQuery]);

  return (
    <div className="min-h-screen bg-canvas pb-32">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold tracking-tight text-slate-900"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-sky-600 via-violet-500 to-cyan-500 shadow-sm shadow-sky-500/30" />
            <span>INNOVANTA 2.0</span>
          </Link>

          <div className="hidden lg:flex">
            <JourneyStageRibbon activeStage={activeNav?.stage} compact />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setSearchOpen(true);
              }}
              aria-label="Open global search"
              className="inline-flex min-h-[36px] min-w-[36px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white/85 px-3 text-xs font-medium text-slate-600 shadow-sm transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="hidden rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 md:inline">
                Ctrl K
              </kbd>
            </button>

            <Link
              href="/feed"
              className="hidden sm:inline-flex"
              aria-label="Create or view ideas"
            >
              <Button size="sm" variant="outline">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Idea</span>
              </Button>
            </Link>

            <Link
              href="/notifications"
              aria-label="Notifications"
              className="relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-slate-200/80 bg-white/85 text-slate-700 shadow-sm transition-colors hover:bg-white"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-600 px-1 text-[10px] font-semibold tabular-nums text-white shadow-sm">
                  {unreadCount}
                </span>
              ) : null}
            </Link>

            <Link
              href="/auth"
              aria-label="Account"
              className="inline-flex min-h-[36px] min-w-[36px] items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/85 px-2.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-white"
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Account</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto min-w-0 max-w-6xl px-4 py-7 sm:px-6">
        {children}
      </main>

      {/* Floating Bottom-Center Glassmorphic Island Dock */}
      <div className="fixed bottom-4 left-1/2 z-40 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 sm:bottom-5">
        <AnimatePresence>
          {moreOpen ? (
            <motion.div
              id="dock-more-popover"
              role="region"
              aria-label="All ecosystem routes"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={springs.taut}
              className="glass-island mb-3 w-[min(92vw,30rem)] rounded-2xl p-3"
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  All Destinations
                </span>
                <button
                  type="button"
                  aria-label="Close all destinations"
                  onClick={() => setMoreOpen(false)}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {NAV_ITEMS.map(({ href, label, stage, icon: Icon }) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-[36px] items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-sky-50/90 text-sky-800 ring-1 ring-sky-200/80'
                          : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{label}</span>
                      </span>
                      <span className="ml-1 shrink-0 text-[9px] font-semibold text-slate-400">
                        {stage}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <nav
          aria-label="Floating dock navigation"
          className="glass-island flex items-center gap-1 rounded-2xl px-2 py-1.5"
        >
          {PRIMARY_DOCK_ITEMS.map(({ href, shortLabel, icon: Icon, primaryMobile }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors sm:px-3 ${
                  primaryMobile ? 'flex' : 'hidden md:flex'
                } ${active ? 'text-sky-800' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {active ? <SharedActivePill layoutId="floating-dock-active" /> : null}
                <Icon className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="relative z-10 hidden sm:inline">{shortLabel}</span>
              </Link>
            );
          })}

          <div className="mx-0.5 h-5 w-px bg-slate-200/80" aria-hidden="true" />

          <button
            type="button"
            aria-label="More routes"
            aria-expanded={moreOpen}
            aria-controls="dock-more-popover"
            onClick={() => setMoreOpen((prev) => !prev)}
            className={`relative flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors sm:px-3 ${
              moreOpen
                ? 'bg-sky-50 text-sky-800 ring-1 ring-sky-200/80'
                : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">More</span>
          </button>
        </nav>
      </div>

      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search INNOVANTA 2.0"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 focus-within:border-sky-400 focus-within:bg-white">
            <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, ideas, projects, opportunities..."
              aria-label="Global ecosystem search"
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          {searchQuery.trim().length < 2 ? (
            <p className="text-xs text-slate-500">
              Type at least 2 characters to query live public profiles, ideas, projects, and opportunities.
            </p>
          ) : searchLoading ? (
            <div className="space-y-2">
              <TableRowSkeleton />
              <TableRowSkeleton />
            </div>
          ) : searchError ? (
            <StateNotice kind="error" title="Search unavailable" description={searchError} />
          ) : searchResults.length === 0 ? (
            <StateNotice
              kind="empty"
              title="No matching records"
              description={`No indexed items matched "${searchQuery.trim()}".`}
            />
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {searchResults.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      router.push(routeForSearchType(item.type));
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-sky-200 hover:bg-sky-50/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                      {item.subtitle ? (
                        <p className="truncate text-xs text-slate-500">{item.subtitle}</p>
                      ) : null}
                    </div>
                    <Badge tone="blue">{item.type}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  );
}

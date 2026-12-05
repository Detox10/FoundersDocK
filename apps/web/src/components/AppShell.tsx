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
import { JourneyStageRibbon } from './motion/MotionSystem';
import { ToastProvider } from './ToastProvider';

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  stage: JourneyStage;
  icon: typeof Home;
  section: 'primary' | 'secondary';
  primaryMobile?: boolean;
}

interface GlobalSearchItem {
  id: string;
  type: 'user' | 'idea' | 'project' | 'opportunity' | 'organization';
  title: string;
  subtitle: string | null;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/feed', label: 'Feed', shortLabel: 'Feed', stage: 'IDEA', icon: Home, section: 'primary', primaryMobile: true },
  { href: '/discover', label: 'Discover', shortLabel: 'Discover', stage: 'CONNECT', icon: Compass, section: 'primary', primaryMobile: true },
  { href: '/validate', label: 'Validate', shortLabel: 'Validate', stage: 'BUILD', icon: FlaskConical, section: 'primary', primaryMobile: true },
  { href: '/workspace', label: 'Workspace', shortLabel: 'Workspace', stage: 'BUILD', icon: FolderKanban, section: 'primary', primaryMobile: true },
  { href: '/showcase', label: 'Showcase', shortLabel: 'Showcase', stage: 'LAUNCH', icon: Sparkles, section: 'primary' },
  { href: '/messages', label: 'Messages', shortLabel: 'Messages', stage: 'BUILD', icon: MessageSquare, section: 'primary' },
  { href: '/profile', label: 'Profile', shortLabel: 'Profile', stage: 'GROW', icon: User, section: 'primary' },
  { href: '/network', label: 'Network', shortLabel: 'Network', stage: 'CONNECT', icon: Users, section: 'secondary' },
  { href: '/opportunities', label: 'Opportunities', shortLabel: 'Opps', stage: 'LAUNCH', icon: Briefcase, section: 'secondary' },
  { href: '/organizations', label: 'Organizations', shortLabel: 'Orgs', stage: 'GROW', icon: Building2, section: 'secondary' },
  { href: '/notifications', label: 'Alerts', shortLabel: 'Alerts', stage: 'LAUNCH', icon: Bell, section: 'secondary' },
  { href: '/auth', label: 'Account', shortLabel: 'Account', stage: 'GROW', icon: User, section: 'secondary' },
];

const PRIMARY_SIDEBAR_ITEMS = NAV_ITEMS.filter((item) => item.section === 'primary');
const SECONDARY_SIDEBAR_ITEMS = NAV_ITEMS.filter((item) => item.section === 'secondary');
const MOBILE_DOCK_ITEMS = NAV_ITEMS.filter((item) => item.primaryMobile);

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
    <ToastProvider>
    <div className="min-h-screen bg-[#F5F6F8] text-[#111318] md:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#111318] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-md"
      >
        Skip to main content
      </a>

      {/* Desktop Left Bento Sidebar (md+: slim rail on md, 224px full rail on lg) */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[76px] md:shrink-0 md:flex-col md:justify-between md:border-r md:border-[#E5E7EB] md:bg-white md:px-3 md:py-5 lg:w-[228px] lg:px-4">
        <div className="space-y-6 overflow-y-auto pr-0.5">
          <Link
            href="/"
            className="flex min-h-[40px] items-center justify-center gap-2.5 rounded-2xl px-1.5 font-semibold tracking-tight text-[#111318] lg:justify-start"
          >
            <BrandEmblem />
            <span className="hidden text-sm font-semibold tracking-tight lg:inline">
              FoundersDocK
            </span>
          </Link>

          <nav aria-label="Primary Bento navigation" className="space-y-1">
            {PRIMARY_SIDEBAR_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  title={label}
                  className={`flex min-h-[40px] items-center justify-center gap-3 rounded-full px-3 py-2 text-sm font-medium transition-colors lg:justify-start ${
                    active
                      ? 'bg-[#111318] text-white shadow-sm'
                      : 'text-[#4B5563] hover:bg-[#F5F6F8] hover:text-[#111318]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden truncate lg:inline">{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-[#E5E7EB] pt-4">
            <p className="mb-2 hidden px-3 text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase lg:block">
              Ecosystem
            </p>
            <nav aria-label="Secondary Bento navigation" className="space-y-1">
              {SECONDARY_SIDEBAR_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    title={label}
                    className={`flex min-h-[38px] items-center justify-center gap-3 rounded-full px-3 py-1.5 text-xs font-medium transition-colors lg:justify-start ${
                      active
                        ? 'bg-[#111318] text-white shadow-sm'
                        : 'text-[#4B5563] hover:bg-[#F5F6F8] hover:text-[#111318]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="hidden truncate lg:inline">{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="pt-4">
          <Link href="/feed" aria-label="Create or publish a new idea" className="block">
            <Button
              size="md"
              variant="accent"
              className="w-full justify-center px-0 lg:px-4"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">New Idea</span>
            </Button>
          </Link>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col pb-28 md:pb-10">
        <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-[#F5F6F8]/90 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href="/"
                className="flex min-h-[38px] items-center gap-2 font-semibold tracking-tight text-[#111318] md:hidden"
              >
                <BrandEmblem />
                <span className="text-sm">FoundersDocK</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setSearchOpen(true);
                }}
                aria-label="Open global search"
                className="inline-flex min-h-[38px] min-w-[38px] items-center gap-2 rounded-full border border-[#E2E5EB] bg-white px-3.5 text-xs font-medium text-[#4B5563] shadow-[0_1px_2px_rgba(17,19,24,0.04)] transition-colors hover:border-[#CFD4DC] hover:text-[#111318]"
              >
                <Search className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
                <span className="hidden sm:inline">Search builders, projects...</span>
                <kbd className="hidden rounded-full border border-[#E5E7EB] bg-[#F5F6F8] px-2 py-0.5 font-mono text-[10px] text-[#4B5563] md:inline">
                  Ctrl K
                </kbd>
              </button>
            </div>

            <div className="hidden xl:flex">
              <JourneyStageRibbon activeStage={activeNav?.stage} compact />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="More routes"
                aria-expanded={moreOpen}
                aria-controls="dock-more-popover"
                onClick={() => setMoreOpen((prev) => !prev)}
                className={`hidden md:inline-flex min-h-[38px] min-w-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                  moreOpen
                    ? 'border-[#111318] bg-[#111318] text-white'
                    : 'border-[#E2E5EB] bg-white text-[#111318] hover:bg-[#F5F6F8]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>All Routes</span>
              </button>

              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#E2E5EB] bg-white text-[#111318] shadow-[0_1px_2px_rgba(17,19,24,0.04)] transition-colors hover:bg-[#F5F6F8]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C8F352] px-1 text-[10px] font-bold tabular-nums text-[#111318] ring-2 ring-[#F5F6F8]">
                    {unreadCount}
                  </span>
                ) : null}
              </Link>

              <Link
                href="/auth"
                aria-label="Account"
                className="inline-flex min-h-[38px] min-w-[38px] items-center gap-1.5 rounded-full border border-[#E2E5EB] bg-white px-3 text-xs font-medium text-[#111318] shadow-[0_1px_2px_rgba(17,19,24,0.04)] transition-colors hover:bg-[#F5F6F8]"
              >
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Account</span>
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>

      {/* All Destinations Popover (shared by desktop header trigger and mobile dock) */}
      <AnimatePresence>
        {moreOpen ? (
          <motion.div
            id="dock-more-popover"
            role="region"
            aria-label="All ecosystem routes"
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={springs.taut}
            className="glass-island fixed bottom-20 left-1/2 z-50 w-[min(92vw,30rem)] -translate-x-1/2 rounded-[24px] p-4 md:bottom-auto md:left-auto md:right-6 md:top-20 md:translate-x-0"
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="text-xs font-semibold tracking-wide text-[#4B5563] uppercase">
                All Destinations
              </span>
              <button
                type="button"
                aria-label="Close all destinations"
                onClick={() => setMoreOpen(false)}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full p-1.5 text-[#4B5563] hover:bg-[#F5F6F8] hover:text-[#111318]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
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
                    className={`flex min-h-[38px] items-center justify-between rounded-2xl px-3 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#111318] text-white'
                        : 'text-[#111318] hover:bg-[#F5F6F8]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </span>
                    <span
                      className={`ml-1 shrink-0 text-[9px] font-semibold ${
                        active ? 'text-[#C8F352]' : 'text-[#6B7280]'
                      }`}
                    >
                      {stage}
                    </span>
                  </Link>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Mobile Floating Obsidian Capsule Dock (< md) */}
      <div className="fixed bottom-4 left-1/2 z-40 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 md:hidden">
        <nav
          aria-label="Floating dock navigation"
          className="flex items-center gap-1 rounded-full border border-[#1B1F27] bg-[#111318] px-2 py-1.5 text-white shadow-[0_14px_34px_rgba(17,19,24,0.28)]"
        >
          {MOBILE_DOCK_ITEMS.map(({ href, shortLabel, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                aria-label={shortLabel}
                className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#C8F352] font-semibold text-[#111318]'
                    : 'text-slate-300 hover:bg-[#1B1F27] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            );
          })}

          <div className="mx-0.5 h-5 w-px bg-white/15" aria-hidden="true" />

          <button
            type="button"
            aria-label="More routes"
            aria-expanded={moreOpen}
            aria-controls="dock-more-popover"
            onClick={() => setMoreOpen((prev) => !prev)}
            className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors ${
              moreOpen
                ? 'bg-[#C8F352] text-[#111318]'
                : 'text-slate-300 hover:bg-[#1B1F27] hover:text-white'
            }`}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </nav>
      </div>

      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search FoundersDocK"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-2 focus-within:border-[#111318] focus-within:bg-white">
            <Search className="h-4 w-4 shrink-0 text-[#6B7280]" aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people, ideas, projects, opportunities..."
              aria-label="Global ecosystem search"
              className="w-full bg-transparent text-sm text-[#111318] placeholder:text-[#6B7280] focus:outline-none"
            />
          </div>

          {searchQuery.trim().length < 2 ? (
            <p className="text-xs text-[#4B5563]">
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
                    className="flex min-h-[42px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E6E8EC] bg-white px-4 py-2.5 text-left transition-colors hover:border-[#111318]/30 hover:bg-[#F5F6F8]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#111318]">{item.title}</p>
                      {item.subtitle ? (
                        <p className="truncate text-xs text-[#4B5563]">{item.subtitle}</p>
                      ) : null}
                    </div>
                    <Badge tone="obsidian">{item.type}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
    </ToastProvider>
  );
}

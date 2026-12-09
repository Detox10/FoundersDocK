'use client';

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  Award,
  Bell,
  Briefcase,
  Building2,
  ChevronDown,
  Compass,
  Copy,
  FlaskConical,
  FolderGit2,
  FolderKanban,
  Keyboard,
  Layers,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sparkles,
  SunMoon,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Avatar,
  Badge,
  Button,
  CommandPalette,
  MOTION_CURVE,
  MOTION_SPRING,
  Modal,
  motionTransitions,
  type CommandPaletteItem,
} from '@innovanta/ui';
import { siteConfig, type PrimaryNavConfig } from '../config/site';
import { apiFetch, formatApiError } from '../lib/api';
import { OrbitalNavHub } from './OrbitalNavHub';
import { ThemeToggle } from './ThemeToggle';
import { ToastProvider, useToast } from './ToastProvider';

const SIDEBAR_STORAGE_KEY = 'fdk-sidebar-collapsed';
const NAV_MODE_STORAGE_KEY = 'fdk-nav-mode';
const THEME_STORAGE_KEY = 'fdk-theme';

type NavMode = 'sidebar' | 'orbital';
type NavIconKey = PrimaryNavConfig['iconKey'];

const NAV_ICONS: Record<NavIconKey, typeof FlaskConical> = {
  test: FlaskConical,
  discover: Compass,
  feed: Newspaper,
  projects: FolderKanban,
  leaderboard: Award,
  cohorts: Layers,
  profile: User,
  showcase: Trophy,
  network: Users,
  opportunities: Briefcase,
  organizations: Building2,
  messages: MessageSquare,
  notifications: Bell,
};

const KEYBOARD_SHORTCUTS: ReadonlyArray<{ keys: string; description: string }> = [
  { keys: 'Ctrl + K', description: 'Open Frosted Command Palette & global search' },
  { keys: 'G then V', description: 'Jump to Validation Lab' },
  { keys: 'G then D', description: 'Jump to Discover Builders & Projects' },
  { keys: 'G then W', description: 'Jump to My Projects Workspace' },
  { keys: 'G then C', description: 'Jump to Cohorts & Hackathons' },
  { keys: '?', description: 'Toggle Keyboard Shortcuts cheat sheet' },
  { keys: 'Esc', description: 'Close active palette, modal, or drawer' },
];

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
  if (pathname.startsWith('/network')) return 'Network';
  if (pathname.startsWith('/opportunities')) return 'Opportunities';
  if (pathname.startsWith('/organizations')) return 'Organizations';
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

interface ViewerIdentity {
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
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
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-tokenMd bg-accentSolid text-accentFg shadow-tokenCard">
      <svg viewBox="0 0 16 16" width="15" height="15" shapeRendering="crispEdges" aria-hidden="true">
        <rect x="2" y="10" width="4" height="4" fill="currentColor" />
        <rect x="6" y="6" width="4" height="4" fill="currentColor" fillOpacity="0.6" />
        <rect x="10" y="2" width="4" height="4" fill="currentColor" />
      </svg>
    </span>
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

function isPathActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReduced = useReducedMotion();
  const { pushToast } = useToast();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [navMode, setNavMode] = useState<NavMode>('sidebar');
  const [secondaryOpen, setSecondaryOpen] = useState(() =>
    siteConfig.secondaryNav.some((item) => isPathActive(pathname, item.href)),
  );
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchItem[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [viewer, setViewer] = useState<ViewerIdentity | null>(null);

  const chordArmedRef = useRef(false);
  const chordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avatarMenuRef = useRef<HTMLDivElement | null>(null);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    hasMountedRef.current = true;
  }, []);

  useEffect(() => {
    try {
      const savedCollapsed = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (savedCollapsed === 'true') setSidebarCollapsed(true);
      const savedNav = window.localStorage.getItem(NAV_MODE_STORAGE_KEY);
      if (savedNav === 'orbital' || savedNav === 'sidebar') setNavMode(savedNav);
    } catch {
      // Ignore storage access errors cleanly.
    }
  }, []);

  useEffect(() => {
    setSearchOpen(false);
    setShortcutsOpen(false);
    setMobileMoreOpen(false);
    setAvatarMenuOpen(false);
    if (siteConfig.secondaryNav.some((item) => isPathActive(pathname, item.href))) {
      setSecondaryOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    let active = true;
    apiFetch<{
      user?: {
        profile?: {
          username?: string | null;
          displayName?: string | null;
          avatarUrl?: string | null;
        } | null;
      };
    }>('/auth/me')
      .then((res) => {
        if (!active) return;
        const p = res.user?.profile;
        if (res.user) {
          setViewer({
            username: p?.username ?? null,
            displayName: p?.displayName ?? p?.username ?? 'Builder',
            avatarUrl: p?.avatarUrl ?? null,
          });
          apiFetch<{ items: Array<{ id: string; readAt?: string | null }> }>('/notifications?limit=20')
            .then((notifRes) => {
              if (!active) return;
              const unread = notifRes.items.filter((item) => !item.readAt).length;
              setUnreadCount(unread);
            })
            .catch(() => {
              if (active) setUnreadCount(0);
            });
        } else {
          setViewer(null);
          setUnreadCount(0);
        }
      })
      .catch(() => {
        if (active) {
          setViewer(null);
          setUnreadCount(0);
        }
      });

    return () => {
      active = false;
    };
  }, [pathname]);

  useEffect(() => {
    if (!avatarMenuOpen && !mobileMoreOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        avatarMenuOpen &&
        avatarMenuRef.current &&
        e.target instanceof Node &&
        !avatarMenuRef.current.contains(e.target)
      ) {
        setAvatarMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAvatarMenuOpen(false);
        setMobileMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [avatarMenuOpen, mobileMoreOpen]);

  useEffect(() => {
    const clearChord = () => {
      chordArmedRef.current = false;
      if (chordTimerRef.current) {
        clearTimeout(chordTimerRef.current);
        chordTimerRef.current = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShortcutsOpen(false);
        setMobileMoreOpen(false);
        setSearchOpen((prev) => !prev);
        clearChord();
        return;
      }

      if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (e.key === '?' && !searchOpen) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        clearChord();
        return;
      }

      const lower = e.key.toLowerCase();
      if (chordArmedRef.current) {
        clearChord();
        if (lower === 'v') {
          e.preventDefault();
          router.push('/validate');
        } else if (lower === 'd') {
          e.preventDefault();
          router.push('/discover');
        } else if (lower === 'w') {
          e.preventDefault();
          router.push('/workspace');
        } else if (lower === 'c') {
          e.preventDefault();
          router.push('/cohorts');
        }
        return;
      }

      if (lower === 'g' && !searchOpen && !shortcutsOpen) {
        chordArmedRef.current = true;
        chordTimerRef.current = setTimeout(() => {
          chordArmedRef.current = false;
        }, 1200);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearChord();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [router, searchOpen, shortcutsOpen]);

  useEffect(() => {
    if (!searchOpen) {
      setSearchQuery('');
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
      apiFetch<{ items: GlobalSearchItem[] }>(`/search?q=${encodeURIComponent(trimmed)}&limit=8`)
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

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  }, []);

  const switchNavMode = useCallback(
    (nextMode: NavMode) => {
      setNavMode(nextMode);
      try {
        window.localStorage.setItem(NAV_MODE_STORAGE_KEY, nextMode);
      } catch {
        // Ignore storage failures.
      }
      pushToast({
        title: nextMode === 'orbital' ? 'Orbital Hub enabled' : 'Sidebar navigation restored',
        description:
          nextMode === 'orbital'
            ? 'Hover the floating hub on the left to jump between pages.'
            : 'Using slim collapsible sidebar navigation.',
        tone: 'accent',
      });
    },
    [pushToast],
  );

  const toggleThemeQuick = useCallback(() => {
    const current = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage failures.
    }
    window.dispatchEvent(new Event('fdk-theme-change'));
    pushToast({ title: `Switched to ${next} theme`, tone: 'default' });
  }, [pushToast]);

  const handleCopyReferralLink = useCallback(async () => {
    const username = viewer?.username;
    if (!username || typeof window === 'undefined') {
      pushToast({
        title: 'Sign in for your referral link',
        description: 'Claim a username first to share your FoundersDocK invite link.',
        tone: 'default',
      });
      router.push('/auth');
      return;
    }
    const referralUrl = `${window.location.origin}/auth?ref=${encodeURIComponent(username)}`;
    try {
      await navigator.clipboard.writeText(referralUrl);
      pushToast({ title: 'Referral link copied', description: referralUrl, tone: 'proof' });
    } catch {
      pushToast({ title: 'Referral link ready', description: referralUrl, tone: 'default' });
    }
  }, [viewer?.username, pushToast, router]);

  const handleSignOut = useCallback(async () => {
    setAvatarMenuOpen(false);
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
      setViewer(null);
      pushToast({ title: 'Signed out cleanly', tone: 'default' });
      router.push('/auth');
    } catch (err) {
      pushToast({ title: 'Sign out failed', description: formatApiError(err), tone: 'error' });
    }
  }, [pushToast, router]);

  const paletteItems: CommandPaletteItem[] = useMemo(() => {
    if (!searchOpen) return [];
    const actions: CommandPaletteItem[] = [
      {
        id: 'act-launch-sprint',
        label: 'Launch Sprint',
        meta: 'Validation Lab',
        group: 'Quick Actions',
        keywords: ['launch', 'new', 'sprint', 'validate', 'create'],
        icon: <Plus className="h-4 w-4" />,
        onSelect: () => router.push('/validate?launch=1'),
      },
      {
        id: 'act-import-github',
        label: 'Import from GitHub',
        meta: 'Workspace Sync',
        group: 'Quick Actions',
        keywords: ['github', 'import', 'repo', 'sync', 'workspace'],
        icon: <FolderGit2 className="h-4 w-4" />,
        onSelect: () => router.push('/workspace?importGithub=1'),
      },
      {
        id: 'act-toggle-theme',
        label: 'Toggle Dark / Light Theme',
        meta: 'Appearance',
        group: 'Quick Actions',
        keywords: ['theme', 'dark', 'light', 'mode', 'appearance'],
        icon: <SunMoon className="h-4 w-4" />,
        onSelect: toggleThemeQuick,
      },
      {
        id: 'act-switch-nav',
        label: navMode === 'sidebar' ? 'Switch to Orbital Hub Nav' : 'Switch to Slim Sidebar Nav',
        meta: 'Navigation Mode',
        group: 'Quick Actions',
        keywords: ['orbital', 'sidebar', 'nav', 'navigation', 'menu'],
        icon: <Sparkles className="h-4 w-4" />,
        onSelect: () => switchNavMode(navMode === 'sidebar' ? 'orbital' : 'sidebar'),
      },
      {
        id: 'act-copy-referral',
        label: 'Copy My Referral Link',
        meta: viewer?.username ? `@${viewer.username}` : 'Sign in',
        group: 'Quick Actions',
        keywords: ['referral', 'invite', 'copy', 'link', 'credit', 'share'],
        icon: <Copy className="h-4 w-4" />,
        onSelect: () => {
          void handleCopyReferralLink();
        },
      },
      {
        id: 'act-shortcuts',
        label: 'Keyboard Shortcuts',
        meta: 'Cheat Sheet',
        shortcut: '?',
        group: 'Quick Actions',
        keywords: ['keyboard', 'shortcuts', 'keys', 'help', '?'],
        icon: <Keyboard className="h-4 w-4" />,
        onSelect: () => setShortcutsOpen(true),
      },
    ];

    const allNav: ReadonlyArray<PrimaryNavConfig> = [
      ...siteConfig.primaryNav,
      ...siteConfig.secondaryNav,
      { href: '/messages', label: 'Messages', mobileLabel: 'Messages', stage: 'CONNECT', iconKey: 'messages' },
      { href: '/notifications', label: 'Notifications', mobileLabel: 'Notifications', stage: 'GROW', iconKey: 'notifications' },
    ];

    const navEntries: CommandPaletteItem[] = allNav.map((nav) => {
      const NavIcon = NAV_ICONS[nav.iconKey];
      const shortcut =
        nav.href === '/validate'
          ? 'G V'
          : nav.href === '/discover'
            ? 'G D'
            : nav.href === '/workspace'
              ? 'G W'
              : nav.href === '/cohorts'
                ? 'G C'
                : undefined;
      return {
        id: `nav-${nav.href}`,
        label: nav.label,
        meta: nav.href,
        shortcut,
        group: 'Navigate',
        keywords: [nav.label, nav.href, nav.stage],
        icon: <NavIcon className="h-4 w-4" />,
        onSelect: () => router.push(nav.href),
      };
    });

    const liveEntries: CommandPaletteItem[] = searchResults.map((item) => ({
      id: `live-${item.type}-${item.id}`,
      label: item.title,
      meta: item.subtitle ?? item.type,
      group: 'Search Results',
      keywords: [item.title, item.subtitle ?? '', item.type, searchQuery],
      icon: <Search className="h-4 w-4" />,
      onSelect: () => router.push(routeForSearchType(item.type)),
    }));

    return [...liveEntries, ...actions, ...navEntries];
  }, [
    handleCopyReferralLink,
    navMode,
    router,
    searchOpen,
    searchQuery,
    searchResults,
    switchNavMode,
    toggleThemeQuick,
    viewer?.username,
  ]);

  const activeRouteTitle = pageTitleForPath(pathname);
  const mobileMoreActive = siteConfig.mobileMoreNav.some((item) => isPathActive(pathname, item.href));

  return (
    <div className="fdk-ambient-canvas flex min-h-screen bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-tokenFull focus:bg-accentSolid focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accentFg focus:shadow-tokenLift"
      >
        Skip to main content
      </a>

      {/* Opt-In Desktop Orbital Quick-Nav Mode (rendered strictly when navMode === 'orbital') */}
      {navMode === 'orbital' ? (
        <OrbitalNavHub
          onOpenSearch={() => setSearchOpen(true)}
          onSwitchToSidebar={() => switchNavMode('sidebar')}
          showMobileFab={false}
        />
      ) : null}

      {/* Default Slim Collapsible Left Sidebar (Desktop md+) */}
      {navMode === 'sidebar' ? (
        <aside
          aria-label="Primary workspace sidebar"
          className={`hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col border-r border-border bg-surface transition-[width] duration-base ease-expo motion-reduce:transition-none ${
            sidebarCollapsed ? 'md:w-[68px]' : 'md:w-[224px]'
          }`}
        >
          <div className="flex h-14 items-center justify-between border-b border-border px-3">
            <Link
              href="/"
              aria-label={siteConfig.brand.name}
              className="flex min-w-0 items-center gap-2.5 rounded-tokenMd py-1 font-semibold tracking-tight text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <BrandEmblem />
              {!sidebarCollapsed ? (
                <span className="truncate text-sm font-semibold">{siteConfig.brand.name}</span>
              ) : null}
            </Link>
          </div>

          <nav aria-label="Primary sections" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
            <ul className="space-y-1">
              {siteConfig.primaryNav.map((item) => {
                const Icon = NAV_ICONS[item.iconKey];
                const active = isPathActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      aria-label={sidebarCollapsed ? item.label : undefined}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`group relative flex min-h-[38px] items-center gap-2.5 rounded-tokenMd px-2.5 py-1.5 text-sm font-medium transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        sidebarCollapsed ? 'justify-center px-0' : ''
                      } ${active ? 'text-ink' : 'text-inkMuted hover:bg-surfaceRaised hover:text-ink'}`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-tokenMd border border-accent/25 bg-accentSoft"
                        />
                      ) : null}
                      <Icon
                        className={`relative z-10 h-4 w-4 shrink-0 ${
                          active ? 'text-accentText' : 'text-inkMuted group-hover:text-ink'
                        }`}
                        aria-hidden="true"
                      />
                      {!sidebarCollapsed ? (
                        <span className="relative z-10 truncate">{item.label}</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setSecondaryOpen((prev) => !prev)}
                aria-expanded={secondaryOpen}
                aria-label={sidebarCollapsed ? 'Toggle secondary navigation' : undefined}
                title={sidebarCollapsed ? 'More routes' : undefined}
                className={`flex min-h-[34px] w-full items-center rounded-tokenMd px-2.5 py-1 text-xs font-medium text-inkMuted transition-colors duration-fast ease-expo hover:bg-surfaceRaised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  sidebarCollapsed ? 'justify-center px-0' : 'justify-between'
                }`}
              >
                {!sidebarCollapsed ? <span>More Sections</span> : null}
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-fast ease-expo ${
                    secondaryOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {secondaryOpen ? (
                <ul className="mt-1 space-y-1">
                  {siteConfig.secondaryNav.map((item) => {
                    const Icon = NAV_ICONS[item.iconKey];
                    const active = isPathActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? 'page' : undefined}
                          aria-label={sidebarCollapsed ? item.label : undefined}
                          title={sidebarCollapsed ? item.label : undefined}
                          className={`group relative flex min-h-[36px] items-center gap-2.5 rounded-tokenMd px-2.5 py-1.5 text-xs font-medium transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            sidebarCollapsed ? 'justify-center px-0' : ''
                          } ${
                            active ? 'text-ink' : 'text-inkMuted hover:bg-surfaceRaised hover:text-ink'
                          }`}
                        >
                          {active ? (
                            <motion.span
                              layoutId="sidebar-active-pill"
                              transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-tokenMd border border-accent/25 bg-accentSoft"
                            />
                          ) : null}
                          <Icon
                            className={`relative z-10 h-4 w-4 shrink-0 ${
                              active ? 'text-accentText' : 'text-inkMuted group-hover:text-ink'
                            }`}
                            aria-hidden="true"
                          />
                          {!sidebarCollapsed ? (
                            <span className="relative z-10 truncate">{item.label}</span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </nav>

          <div className="mt-auto space-y-1 border-t border-border p-2.5">
            <button
              type="button"
              onClick={() => switchNavMode('orbital')}
              aria-label="Switch to Orbital Hub navigation"
              title={sidebarCollapsed ? 'Switch to Orbital Hub' : undefined}
              className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-tokenMd px-2.5 py-1.5 text-xs font-medium text-inkMuted transition-colors duration-fast ease-expo hover:bg-surfaceRaised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                sidebarCollapsed ? 'justify-center px-0' : ''
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0 text-accentText" aria-hidden="true" />
              {!sidebarCollapsed ? <span className="truncate">Orbital Hub</span> : null}
            </button>

            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-tokenMd px-2.5 py-1.5 text-xs font-medium text-inkMuted transition-colors duration-fast ease-expo hover:bg-surfaceRaised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                sidebarCollapsed ? 'justify-center px-0' : ''
              }`}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Collapse</span>
                </>
              )}
            </button>
          </div>
        </aside>
      ) : null}

      {/* Main Column: Sticky Top Bar + Page Transition Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-10">
        <header className="sticky top-0 z-30 border-b border-border bg-surfaceGlass backdrop-blur-md">
          <div
            className={`mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-2 px-3 sm:px-6 ${
              navMode === 'orbital' ? 'md:pl-24 md:pr-8' : 'md:px-8'
            }`}
          >
            {/* Left: Mobile brand / Desktop breadcrumb & orbital fallback toggle */}
            <div className="flex min-w-0 items-center gap-2">
              {navMode === 'sidebar' ? (
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  className="hidden h-9 w-9 items-center justify-center rounded-tokenMd border border-border bg-surface text-inkMuted transition-colors duration-fast ease-expo hover:border-borderStrong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:inline-flex"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchNavMode('sidebar')}
                  aria-label="Return to sidebar navigation"
                  className="hidden h-9 items-center gap-1.5 rounded-tokenFull border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-fast ease-expo hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:inline-flex"
                >
                  <PanelLeftOpen className="h-3.5 w-3.5 text-accentText" aria-hidden="true" />
                  <span>Sidebar</span>
                </button>
              )}

              <Link
                href="/"
                aria-label={siteConfig.brand.name}
                className={`flex min-h-[36px] shrink-0 items-center gap-2 font-semibold tracking-tight text-ink ${
                  navMode === 'sidebar' ? 'md:hidden' : ''
                }`}
              >
                <BrandEmblem />
                <span className="hidden text-sm font-semibold sm:inline">
                  {siteConfig.brand.name}
                </span>
              </Link>

              <span
                className="truncate rounded-tokenFull border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink shadow-tokenCard"
              >
                {activeRouteTitle}
              </span>
            </div>

            {/* Right: Search Ctrl+K, Notifications, Messages, ThemeToggle, Avatar Menu, + Launch */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Open Command Bar"
                className="inline-flex h-9 items-center gap-2 rounded-tokenFull border border-border bg-surface px-2.5 text-xs font-medium text-inkMuted transition-colors duration-fast ease-expo hover:border-accent/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-3"
              >
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Search…</span>
                <kbd className="hidden rounded border border-border bg-surfaceRaised px-1.5 py-0.5 font-mono text-[10px] text-inkMuted md:inline">
                  Ctrl+K
                </kbd>
              </button>

              <Link
                href="/messages"
                aria-label="Messages"
                className={`hidden h-9 w-9 items-center justify-center rounded-tokenFull border transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:inline-flex ${
                  isPathActive(pathname, '/messages')
                    ? 'border-transparent bg-accentSolid text-accentFg'
                    : 'border-border bg-surface text-ink hover:border-borderStrong hover:bg-surfaceRaised'
                }`}
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/notifications"
                aria-label="Notifications"
                className={`relative inline-flex h-9 w-9 items-center justify-center rounded-tokenFull border transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isPathActive(pathname, '/notifications')
                    ? 'border-transparent bg-accentSolid text-accentFg'
                    : 'border-border bg-surface text-ink hover:border-borderStrong hover:bg-surfaceRaised'
                }`}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-tokenFull bg-accentSolid px-1 font-mono text-[10px] font-bold tabular-nums text-accentFg ring-2 ring-surface">
                    {unreadCount}
                  </span>
                ) : null}
              </Link>

              <ThemeToggle />

              <div ref={avatarMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAvatarMenuOpen((prev) => !prev)}
                  aria-label="Open account menu"
                  aria-expanded={avatarMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex h-9 items-center gap-1.5 rounded-tokenFull border border-border bg-surface px-1.5 text-xs font-medium text-ink transition-colors duration-fast ease-expo hover:border-borderStrong hover:bg-surfaceRaised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:pr-2.5"
                >
                  {viewer ? (
                    <Avatar
                      name={viewer.displayName ?? viewer.username ?? 'Builder'}
                      src={viewer.avatarUrl}
                      size="xs"
                    />
                  ) : (
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-tokenFull bg-surfaceRaised text-inkMuted">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                  <span className="hidden max-w-[84px] truncate lg:inline">
                    {viewer?.username ? `@${viewer.username}` : 'Account'}
                  </span>
                  <ChevronDown className="hidden h-3 w-3 text-inkMuted sm:inline" aria-hidden="true" />
                </button>

                <AnimatePresence>
                  {avatarMenuOpen ? (
                    <motion.div
                      role="menu"
                      aria-label="Account navigation menu"
                      initial={prefersReduced ? false : { opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
                      transition={prefersReduced ? { duration: 0 } : motionTransitions.fast}
                      className="absolute right-0 mt-2 w-52 overflow-hidden rounded-tokenLg border border-border bg-surfaceGlass p-1.5 text-ink shadow-tokenGlass backdrop-blur-xl"
                    >
                      <Link
                        role="menuitem"
                        href="/profile"
                        onClick={() => setAvatarMenuOpen(false)}
                        className="flex items-center gap-2 rounded-tokenMd px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surfaceRaised"
                      >
                        <User className="h-3.5 w-3.5 text-inkMuted" aria-hidden="true" />
                        <span>Profile & Settings</span>
                      </Link>
                      {viewer?.username ? (
                        <Link
                          role="menuitem"
                          href={`/u/${encodeURIComponent(viewer.username)}`}
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2 rounded-tokenMd px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surfaceRaised"
                        >
                          <Award className="h-3.5 w-3.5 text-proofText" aria-hidden="true" />
                          <span>Public Proof Card</span>
                        </Link>
                      ) : null}
                      <Link
                        role="menuitem"
                        href="/auth"
                        onClick={() => setAvatarMenuOpen(false)}
                        className="flex items-center gap-2 rounded-tokenMd px-2.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-surfaceRaised"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-accentText" aria-hidden="true" />
                        <span>{viewer ? 'Session & OAuth' : 'Sign in / Register'}</span>
                      </Link>
                      {viewer ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleSignOut()}
                          className="mt-1 flex w-full items-center gap-2 rounded-tokenMd border-t border-border px-2.5 py-2 pt-2 text-left text-xs font-medium text-dangerText transition-colors hover:bg-[var(--color-danger-soft)]"
                        >
                          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sign out</span>
                        </button>
                      ) : null}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>

              <Link href="/validate?launch=1" className="hidden sm:inline-flex">
                <Button size="sm" variant="primary" className="whitespace-nowrap">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Launch</span>
                </Button>
              </Link>
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className={`mx-auto w-full min-w-0 max-w-[1200px] flex-1 px-4 pt-5 pb-6 sm:px-6 ${
            navMode === 'orbital' ? 'md:pl-24 md:pr-8' : 'md:px-8'
          }`}
        >
          <LayoutGroup>
            <motion.div
              key={pathname}
              initial={prefersReduced || !hasMountedRef.current ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={prefersReduced ? { duration: 0 } : motionTransitions.base}
              className="space-y-5"
            >
              {children}
            </motion.div>
          </LayoutGroup>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surfaceGlass backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-5 items-center px-1 py-1">
          {siteConfig.mobileNav.map((item) => {
            const Icon = NAV_ICONS[item.iconKey];
            const active = isPathActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-tokenMd px-1 text-[11px] font-medium transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active ? 'text-accentText' : 'text-inkMuted hover:text-ink'
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="mobile-tab-active-pill"
                    transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
                    aria-hidden="true"
                    className="absolute inset-x-2 top-0.5 h-0.5 rounded-tokenFull bg-accent"
                  />
                ) : null}
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMoreOpen((prev) => !prev)}
            aria-expanded={mobileMoreOpen}
            aria-controls="mobile-more-drawer"
            aria-label="More navigation"
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-tokenMd px-1 text-[11px] font-medium transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              mobileMoreOpen || mobileMoreActive ? 'text-accentText' : 'text-inkMuted hover:text-ink'
            }`}
          >
            <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Secondary Navigation Drawer (< md) */}
      <AnimatePresence>
        {mobileMoreOpen ? (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="More navigation routes">
            <motion.div
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
              transition={prefersReduced ? { duration: 0 } : motionTransitions.fast}
              onClick={() => setMobileMoreOpen(false)}
              className="fixed inset-0 bg-[var(--color-surface-overlay)] backdrop-blur-sm"
              aria-hidden="true"
            />
            <motion.div
              id="mobile-more-drawer"
              initial={prefersReduced ? false : { y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { y: 24, opacity: 0 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { duration: 0.25, ease: MOTION_CURVE }
              }
              className="fixed inset-x-0 bottom-0 z-10 rounded-t-tokenLg border-t border-border bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-ink shadow-tokenGlass"
            >
              <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <BrandEmblem />
                  <span className="text-sm font-semibold text-ink">All Sections</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMoreOpen(false)}
                  aria-label="Close more menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-tokenFull border border-border bg-surfaceRaised text-inkMuted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mb-3 flex items-center justify-between gap-2 rounded-tokenMd border border-border bg-surfaceRaised p-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setSearchOpen(true);
                  }}
                  className="flex min-h-[36px] flex-1 items-center gap-2 rounded-tokenMd px-2.5 text-left text-xs font-medium text-inkMuted hover:bg-surface hover:text-ink"
                >
                  <Search className="h-3.5 w-3.5 shrink-0 text-accentText" aria-hidden="true" />
                  <span>Quick Search (Ctrl+K)</span>
                </button>
                <ThemeToggle />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {siteConfig.mobileMoreNav.map((item) => {
                  const Icon = NAV_ICONS[item.iconKey];
                  const active = isPathActive(pathname, item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMoreOpen(false)}
                      className={`flex min-h-[42px] items-center gap-2.5 rounded-tokenMd border px-3 py-2 text-xs font-medium transition-colors duration-fast ease-expo ${
                        active
                          ? 'border-accent/40 bg-accentSoft text-ink'
                          : 'border-border bg-surfaceRaised text-inkMuted hover:text-ink'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-accentText' : 'text-inkMuted'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Reusable @innovanta/ui Frosted CommandPalette */}
      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        items={paletteItems}
        title={`${siteConfig.brand.name} Command Bar`}
        placeholder="Jump to a workflow or search builders, projects..."
        query={searchQuery}
        onQueryChange={setSearchQuery}
        statusText={
          searchLoading
            ? 'Searching builders & projects...'
            : searchError
              ? `Search note: ${searchError}`
              : null
        }
      />

      {/* Keyboard Shortcuts Cheat-Sheet Modal */}
      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        maxWidthClass="max-w-md"
      >
        <ul className="space-y-2">
          {KEYBOARD_SHORTCUTS.map((shortcut) => (
            <li
              key={shortcut.keys}
              className="flex items-center justify-between gap-3 rounded-tokenMd border border-border bg-surface px-3.5 py-2.5 text-xs"
            >
              <span className="font-medium text-ink">{shortcut.description}</span>
              <Badge tone="muted" className="font-mono">
                {shortcut.keys}
              </Badge>
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ShellInner>{children}</ShellInner>
    </ToastProvider>
  );
}

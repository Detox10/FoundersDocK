'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  Compass,
  FlaskConical,
  FolderKanban,
  Layers,
  PanelLeft,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface OrbitalNavHubProps {
  onOpenSearch: () => void;
  onSwitchToSidebar?: () => void;
  showMobileFab?: boolean;
}

interface OrbitalItemConfig {
  id: string;
  label: string;
  subtitle: string;
  href?: string;
  action?: 'search' | 'sidebar';
  angleDeg: number;
  icon: typeof FlaskConical;
}

const ORBITAL_ITEMS: ReadonlyArray<OrbitalItemConfig> = [
  {
    id: 'validate',
    label: 'Validate',
    subtitle: 'Get real feedback on your product',
    href: '/validate',
    angleDeg: -75,
    icon: FlaskConical,
  },
  {
    id: 'discover',
    label: 'Discover',
    subtitle: 'Find builders & projects to connect with',
    href: '/discover',
    angleDeg: -54,
    icon: Compass,
  },
  {
    id: 'projects',
    label: 'My Projects',
    subtitle: 'Manage your product & track fixes',
    href: '/workspace',
    angleDeg: -33,
    icon: FolderKanban,
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    subtitle: 'Top trusted testers & builders',
    href: '/leaderboard',
    angleDeg: -12,
    icon: Award,
  },
  {
    id: 'profile',
    label: 'Profile',
    subtitle: 'Your trust score, proof card & settings',
    href: '/profile',
    angleDeg: 9,
    icon: User,
  },
  {
    id: 'cohorts',
    label: 'Cohorts',
    subtitle: 'Hackathons, college E-Cells & batches',
    href: '/cohorts',
    angleDeg: 30,
    icon: Layers,
  },
  {
    id: 'search',
    label: 'Search',
    subtitle: 'Quick search & jump (Ctrl+K)',
    action: 'search',
    angleDeg: 51,
    icon: Search,
  },
  {
    id: 'sidebar',
    label: 'Sidebar View',
    subtitle: 'Return to slim collapsible sidebar',
    action: 'sidebar',
    angleDeg: 72,
    icon: PanelLeft,
  },
];

const ARC_RADIUS_PX = 152;

/**
 * Opt-in Orbital quick-navigation mode styled strictly with CSS design tokens.
 */
export function OrbitalNavHub({
  onOpenSearch,
  onSwitchToSidebar,
  showMobileFab = false,
}: OrbitalNavHubProps) {
  const pathname = usePathname();
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const desktopContainerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleDesktopClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setDesktopOpen(false);
      setHoveredItemId(null);
    }, 180);
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  useEffect(() => {
    setDesktopOpen(false);
    setMobileOpen(false);
    setHoveredItemId(null);
  }, [pathname]);

  useEffect(() => {
    if (!desktopOpen && !mobileOpen) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDesktopOpen(false);
        setMobileOpen(false);
        setHoveredItemId(null);
      }
    }

    function onPointerDown(e: MouseEvent | TouchEvent) {
      const target = e.target as Node | null;
      if (
        desktopOpen &&
        desktopContainerRef.current &&
        target &&
        !desktopContainerRef.current.contains(target)
      ) {
        setDesktopOpen(false);
        setHoveredItemId(null);
      }
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [desktopOpen, mobileOpen]);

  const activeItem =
    ORBITAL_ITEMS.find(
      (item) =>
        item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`)),
    ) ?? null;
  const ActiveIcon = activeItem?.icon ?? Sparkles;

  return (
    <>
      {/* Desktop Signature Circular Orbital Hover Hub (md+, opt-in nav mode) */}
      <div
        ref={desktopContainerRef}
        className="fixed left-5 top-1/2 z-40 hidden -translate-y-1/2 md:block"
        onMouseEnter={() => {
          clearCloseTimer();
          setDesktopOpen(true);
        }}
        onMouseLeave={scheduleDesktopClose}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (!next || !desktopContainerRef.current?.contains(next)) {
            scheduleDesktopClose();
          }
        }}
      >
        {desktopOpen ? (
          <div
            aria-hidden="true"
            className="absolute -left-3 -top-[200px] h-[400px] w-[350px] rounded-tokenFull bg-transparent"
          />
        ) : null}

        <div className="relative z-10 flex flex-col items-center gap-1.5">
          <button
            type="button"
            aria-label="Open orbital navigation hub"
            aria-expanded={desktopOpen}
            aria-controls="orbital-desktop-nav"
            onClick={() => {
              clearCloseTimer();
              setDesktopOpen((prev) => !prev);
            }}
            onFocus={() => {
              clearCloseTimer();
              setDesktopOpen(true);
            }}
            className={`group relative flex h-14 w-14 items-center justify-center rounded-tokenFull border bg-surface text-accentText shadow-tokenGlass transition-all duration-base ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg motion-reduce:transition-none ${
              desktopOpen
                ? 'scale-105 border-accent ring-4 ring-accent/25 shadow-tokenLift'
                : 'fdk-hub-pulse border-accent/60 hover:scale-105 hover:border-accent'
            }`}
          >
            <span
              className={`inline-flex transition-transform duration-base ease-expo motion-reduce:transition-none ${
                desktopOpen ? 'rotate-90' : 'rotate-0'
              }`}
            >
              {desktopOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ActiveIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
          </button>
          <span
            className={`rounded-tokenFull border border-border bg-surfaceGlass px-2 py-0.5 text-[10px] font-semibold tracking-wide text-ink shadow-tokenCard backdrop-blur-md transition-all duration-fast ease-expo motion-reduce:transition-none ${
              desktopOpen ? '-translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
            }`}
          >
            Orbital
          </span>
        </div>

        <nav
          id="orbital-desktop-nav"
          aria-label="Orbital quick navigation"
          aria-hidden={!desktopOpen}
          className={
            desktopOpen
              ? 'pointer-events-auto visible absolute left-0 top-0 h-14 w-14'
              : 'pointer-events-none invisible absolute left-0 top-0 h-14 w-14'
          }
        >
          {ORBITAL_ITEMS.map((item, idx) => {
            if (item.action === 'sidebar' && !onSwitchToSidebar) return null;
            const Icon = item.icon;
            const isActive = Boolean(
              item.href &&
                (pathname === item.href || pathname.startsWith(`${item.href}/`)),
            );
            const rad = (item.angleDeg * Math.PI) / 180;
            const tx = Math.round(Math.cos(rad) * ARC_RADIUS_PX) + 22;
            const ty = Math.round(Math.sin(rad) * ARC_RADIUS_PX) - 22;
            const showSubtitle = hoveredItemId === item.id;

            const pillClasses = `inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-tokenFull border px-3.5 py-1.5 text-xs font-semibold shadow-tokenGlass transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
              isActive
                ? 'border-transparent bg-accentSolid text-accentFg'
                : 'border-border bg-surfaceGlass text-ink backdrop-blur-xl hover:border-accent/60 hover:bg-surfaceRaised'
            }`;

            const reverseDelay = (ORBITAL_ITEMS.length - 1 - idx) * 14;

            return (
              <div
                key={item.id}
                style={{
                  transform: desktopOpen
                    ? `translate(${tx}px, ${ty}px) scale(1)`
                    : 'translate(10px, -22px) scale(0.74)',
                  opacity: desktopOpen ? 1 : 0,
                  transitionDelay: desktopOpen ? `${idx * 24}ms` : `${reverseDelay}ms`,
                }}
                className="ease-expo absolute left-0 top-1/2 z-20 flex items-center gap-2 transition-all duration-base motion-reduce:transition-none"
                onMouseEnter={() => setHoveredItemId(item.id)}
                onMouseLeave={() =>
                  setHoveredItemId((curr) => (curr === item.id ? null : curr))
                }
              >
                {item.action === 'search' ? (
                  <button
                    type="button"
                    aria-label={item.label}
                    tabIndex={desktopOpen ? 0 : -1}
                    onClick={() => {
                      setDesktopOpen(false);
                      onOpenSearch();
                    }}
                    onFocus={() => setHoveredItemId(item.id)}
                    className={pillClasses}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ) : item.action === 'sidebar' ? (
                  <button
                    type="button"
                    aria-label={item.label}
                    tabIndex={desktopOpen ? 0 : -1}
                    onClick={() => {
                      setDesktopOpen(false);
                      onSwitchToSidebar?.();
                    }}
                    onFocus={() => setHoveredItemId(item.id)}
                    className={pillClasses}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ) : (
                  <Link
                    href={item.href!}
                    aria-current={isActive ? 'page' : undefined}
                    tabIndex={desktopOpen ? 0 : -1}
                    onClick={() => setDesktopOpen(false)}
                    onFocus={() => setHoveredItemId(item.id)}
                    className={pillClasses}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                )}

                {desktopOpen && showSubtitle ? (
                  <div
                    role="status"
                    className="fdk-tooltip-pop pointer-events-none whitespace-nowrap rounded-tokenLg border border-border bg-surfaceGlass px-3 py-1.5 text-left shadow-tokenGlass backdrop-blur-xl"
                  >
                    <p className="text-[11px] font-semibold text-accentText">{item.label}</p>
                    <p className="text-[11px] text-inkMuted">{item.subtitle}</p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Optional Mobile Floating Hub (disabled by default when Bottom Tab Bar is active) */}
      {showMobileFab ? (
        <div className="md:hidden">
          {mobileOpen ? (
            <div
              aria-hidden="true"
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-[var(--color-surface-overlay)] backdrop-blur-sm transition-opacity duration-base ease-expo"
            />
          ) : null}

          {mobileOpen ? (
            <nav
              id="orbital-mobile-nav"
              aria-label="Mobile orbital hub"
              className="fixed bottom-20 left-4 right-4 z-50 mx-auto max-w-sm space-y-2 rounded-tokenLg border border-border bg-surfaceGlass p-4 text-ink shadow-tokenGlass backdrop-blur-xl"
            >
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-accentText">
                  Quick Navigation
                </span>
                <button
                  type="button"
                  aria-label="Close navigation hub"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-tokenFull bg-surfaceRaised text-ink hover:bg-accentSoft"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ul className="space-y-1.5">
                {ORBITAL_ITEMS.filter((i) => i.action !== 'sidebar').map((item) => {
                  const Icon = item.icon;
                  const isActive = Boolean(
                    item.href &&
                      (pathname === item.href || pathname.startsWith(`${item.href}/`)),
                  );
                  const rowClass = `flex min-h-[44px] w-full items-center gap-3 rounded-tokenMd px-3 py-2 text-left transition-colors duration-fast ease-expo ${
                    isActive
                      ? 'bg-accentSolid text-accentFg'
                      : 'bg-surfaceRaised text-ink hover:bg-accentSoft'
                  }`;

                  return (
                    <li key={item.id}>
                      {item.action === 'search' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileOpen(false);
                            onOpenSearch();
                          }}
                          className={rowClass}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold leading-tight">{item.label}</p>
                            <p className={`text-[11px] leading-snug ${isActive ? 'text-accentFg/80' : 'text-inkMuted'}`}>
                              {item.subtitle}
                            </p>
                          </div>
                        </button>
                      ) : (
                        <Link
                          href={item.href!}
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => setMobileOpen(false)}
                          className={rowClass}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold leading-tight">{item.label}</p>
                            <p className={`text-[11px] leading-snug ${isActive ? 'text-accentFg/80' : 'text-inkMuted'}`}>
                              {item.subtitle}
                            </p>
                          </div>
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>
          ) : null}

          <div className="fixed bottom-4 right-4 z-40 flex flex-col items-center gap-1">
            <button
              type="button"
              aria-label="Open mobile navigation hub"
              aria-expanded={mobileOpen}
              aria-controls="orbital-mobile-nav"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="flex h-14 w-14 items-center justify-center rounded-tokenFull border border-accent bg-surface text-accentText shadow-tokenGlass transition-transform duration-fast ease-expo active:scale-95"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ActiveIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
            <span className="rounded-tokenFull border border-border bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink shadow-tokenCard">
              Menu
            </span>
          </div>
        </div>
      ) : null}
    </>
  );
}

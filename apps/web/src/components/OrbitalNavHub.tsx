'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  Compass,
  FlaskConical,
  FolderKanban,
  Layers,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface OrbitalNavHubProps {
  onOpenSearch: () => void;
}

interface OrbitalItemConfig {
  id: string;
  label: string;
  subtitle: string;
  href?: string;
  action?: 'search';
  angleDeg: number;
  icon: typeof FlaskConical;
}

const ORBITAL_ITEMS: ReadonlyArray<OrbitalItemConfig> = [
  {
    id: 'validate',
    label: 'Validate',
    subtitle: 'Get real feedback on your product',
    href: '/validate',
    angleDeg: -72,
    icon: FlaskConical,
  },
  {
    id: 'discover',
    label: 'Discover',
    subtitle: 'Find builders & projects to connect with',
    href: '/discover',
    angleDeg: -48,
    icon: Compass,
  },
  {
    id: 'projects',
    label: 'My Projects',
    subtitle: 'Manage your product & track fixes',
    href: '/workspace',
    angleDeg: -24,
    icon: FolderKanban,
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    subtitle: 'Top trusted testers & builders',
    href: '/leaderboard',
    angleDeg: 0,
    icon: Award,
  },
  {
    id: 'profile',
    label: 'Profile',
    subtitle: 'Your trust score, proof card & settings',
    href: '/profile',
    angleDeg: 24,
    icon: User,
  },
  {
    id: 'cohorts',
    label: 'Cohorts',
    subtitle: 'Hackathons, college E-Cells & batches',
    href: '/cohorts',
    angleDeg: 48,
    icon: Layers,
  },
  {
    id: 'search',
    label: 'Search',
    subtitle: 'Quick search & jump (Ctrl+K)',
    action: 'search',
    angleDeg: 72,
    icon: Search,
  },
];

const ARC_RADIUS_PX = 148;

export function OrbitalNavHub({ onOpenSearch }: OrbitalNavHubProps) {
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
      {/* Desktop Signature Circular Orbital Hover Hub (md+) */}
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
        {/* Invisible Hover Bridge preventing accidental collapse moving from center to outer arc */}
        {desktopOpen ? (
          <div
            aria-hidden="true"
            className="absolute -left-3 -top-[190px] h-[380px] w-[340px] rounded-r-full bg-transparent"
          />
        ) : null}

        {/* Center Obsidian + Electric Lime Orbital Trigger */}
        <div className="relative z-10 flex flex-col items-center gap-1">
          <button
            type="button"
            aria-label="Open navigation hub"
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
            style={{ transitionTimingFunction: 'var(--ease-spring)' }}
            className={`group relative flex h-14 w-14 items-center justify-center rounded-full border-2 bg-[#111318] text-white transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111318] focus-visible:ring-offset-2 motion-reduce:transition-none ${
              desktopOpen
                ? 'scale-105 border-[#C8F352] shadow-[0_14px_34px_rgba(17,19,24,0.34)] ring-4 ring-[#C8F352]/35'
                : 'fdk-hub-pulse border-[#C8F352] hover:scale-105'
            }`}
          >
            <span
              style={{ transitionTimingFunction: 'var(--ease-spring)' }}
              className={`inline-flex transition-transform duration-200 motion-reduce:transition-none ${
                desktopOpen ? 'rotate-90' : 'rotate-0'
              }`}
            >
              {desktopOpen ? (
                <X className="h-5 w-5 text-[#C8F352]" aria-hidden="true" />
              ) : (
                <ActiveIcon className="h-5 w-5 text-[#C8F352]" aria-hidden="true" />
              )}
            </span>
          </button>
          <span
            className={`rounded-full border border-zinc-200/80 bg-white/95 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#111318] shadow-sm backdrop-blur-sm transition-all duration-150 motion-reduce:transition-none ${
              desktopOpen ? '-translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
            }`}
          >
            Menu
          </span>
        </div>

        {/* Fanned Arc Navigation Items */}
        <nav
          id="orbital-desktop-nav"
          aria-label="Primary navigation"
          aria-hidden={!desktopOpen}
          className={
            desktopOpen
              ? 'pointer-events-auto visible absolute left-0 top-0 h-14 w-14'
              : 'pointer-events-none invisible absolute left-0 top-0 h-14 w-14'
          }
        >
          {ORBITAL_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const isActive = Boolean(
              item.href &&
                (pathname === item.href || pathname.startsWith(`${item.href}/`)),
            );
            const rad = (item.angleDeg * Math.PI) / 180;
            const tx = Math.round(Math.cos(rad) * ARC_RADIUS_PX) + 22;
            const ty = Math.round(Math.sin(rad) * ARC_RADIUS_PX) - 22;
            const showSubtitle = hoveredItemId === item.id;

            const pillClasses = `fdk-btn-tactile inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-[0_10px_24px_rgba(17,19,24,0.20)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111318] ${
              isActive
                ? 'border-[#111318] bg-[#C8F352] text-[#111318] ring-2 ring-[#C8F352]/40'
                : 'border-[#1B1F27] bg-[#111318]/95 text-white backdrop-blur-md hover:border-[#C8F352] hover:bg-[#1B1F27] hover:text-[#C8F352]'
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
                  transitionDelay: desktopOpen ? `${idx * 26}ms` : `${reverseDelay}ms`,
                  transitionTimingFunction: 'var(--ease-spring)',
                }}
                className="absolute left-0 top-1/2 z-20 flex items-center gap-2 transition-all duration-200 motion-reduce:transition-none"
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
                    className="fdk-tooltip-pop pointer-events-none whitespace-nowrap rounded-xl border border-[#C8F352]/50 bg-[#111318]/95 px-3 py-1.5 text-left shadow-xl backdrop-blur-md"
                  >
                    <p className="text-[11px] font-bold text-[#C8F352]">{item.label}</p>
                    <p className="text-[11px] font-medium text-zinc-200">{item.subtitle}</p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Mobile Circular Tap-to-Expand Hub (< md) */}
      <div className="md:hidden">
        {mobileOpen ? (
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-40 bg-[#111318]/45 backdrop-blur-xs transition-opacity duration-200"
          />
        ) : null}

        {mobileOpen ? (
          <nav
            id="orbital-mobile-nav"
            aria-label="Mobile navigation hub"
            className="fdk-tooltip-pop fixed bottom-20 left-4 right-4 z-50 mx-auto max-w-sm space-y-2 rounded-3xl border border-[#C8F352]/40 bg-[#111318]/95 p-4 text-white shadow-[0_18px_48px_rgba(17,19,24,0.45)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#C8F352]">
                Where would you like to go?
              </span>
              <button
                type="button"
                aria-label="Close navigation hub"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="space-y-1.5">
              {ORBITAL_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = Boolean(
                  item.href &&
                    (pathname === item.href || pathname.startsWith(`${item.href}/`)),
                );
                const rowClass = `flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${
                  isActive
                    ? 'bg-[#C8F352] text-[#111318]'
                    : 'bg-white/5 text-white hover:bg-white/10'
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
                          <p
                            className={`text-[11px] leading-snug ${
                              isActive ? 'text-[#111318]/80' : 'text-zinc-300'
                            }`}
                          >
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
                          <p
                            className={`text-[11px] leading-snug ${
                              isActive ? 'text-[#111318]/80' : 'text-zinc-300'
                            }`}
                          >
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
            className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#C8F352] bg-[#111318] text-[#C8F352] shadow-[0_14px_34px_rgba(17,19,24,0.34)] transition-transform active:scale-95"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ActiveIcon className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
          <span className="rounded-full border border-[#111318]/15 bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-[#111318] shadow-sm">
            Menu
          </span>
        </div>
      </div>
    </>
  );
}

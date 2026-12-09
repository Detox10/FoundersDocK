import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Button } from '@innovanta/ui';
import { LandingHero } from '../components/landing/LandingHero';
import { TrustStrip } from '../components/landing/TrustStrip';
import { ThemeToggle } from '../components/ThemeToggle';

const FiveStageBento = dynamic(
  () => import('../components/landing/FiveStageBento').then((m) => m.FiveStageBento),
  { ssr: true },
);
const CohortsPreviewSection = dynamic(
  () => import('../components/landing/CohortsPreviewSection').then((m) => m.CohortsPreviewSection),
  { ssr: true },
);
const LandingFooter = dynamic(
  () => import('../components/landing/LandingFooter').then((m) => m.LandingFooter),
  { ssr: true },
);

const HEADER_LINKS = [
  ['/feed', 'Feed'],
  ['/discover', 'Discover'],
  ['/validate', 'Validate'],
  ['/workspace', 'Workspace'],
  ['/showcase', 'Showcase'],
] as const;

export default function HomePage() {
  return (
    <div className="fdk-ambient-canvas min-h-screen bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-tokenFull focus:bg-accentSolid focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accentFg focus:shadow-tokenLift"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-20 border-b border-border bg-surfaceGlass backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 md:px-8">
          <Link
            href="/"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-tokenFull px-1 font-semibold tracking-tight text-ink sm:gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-tokenMd bg-accentSolid text-accentFg shadow-tokenCard">
              <svg viewBox="0 0 16 16" width="14" height="14" shapeRendering="crispEdges" aria-hidden="true">
                <rect x="2" y="10" width="4" height="4" fill="currentColor" />
                <rect x="6" y="6" width="4" height="4" fill="currentColor" fillOpacity="0.6" />
                <rect x="10" y="2" width="4" height="4" fill="currentColor" />
              </svg>
            </span>
            <span className="text-sm sm:text-base">FoundersDocK</span>
          </Link>

          <nav aria-label="Primary landing navigation" className="hidden items-center gap-1 md:flex">
            {HEADER_LINKS.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-[36px] items-center rounded-tokenFull px-3 text-sm font-medium text-inkMuted transition-colors duration-fast ease-expo hover:bg-surfaceRaised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link
              href="/auth"
              className="inline-flex min-h-[36px] items-center whitespace-nowrap rounded-tokenFull px-2.5 text-xs font-medium text-inkMuted transition-colors duration-fast ease-expo hover:bg-surfaceRaised hover:text-ink sm:px-3 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Sign in
            </Link>
            <Link href="/validate" className="shrink-0">
              <Button size="sm" variant="primary" className="whitespace-nowrap px-3 sm:px-4">
                <span className="sm:hidden">Validate</span>
                <span className="hidden sm:inline">Start Validating</span>
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-[1200px] space-y-8 px-4 py-6 sm:space-y-10 sm:px-6 sm:py-8 md:px-8">
        <LandingHero />
        <TrustStrip />
        <FiveStageBento />
        <CohortsPreviewSection />
        <LandingFooter />
      </main>
    </div>
  );
}

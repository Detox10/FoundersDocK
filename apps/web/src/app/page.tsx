import type { CSSProperties } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  FlaskConical,
  FolderKanban,
  Lightbulb,
  Rocket,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge, Button, Card } from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { HeroValidationSandbox } from '../components/home/HeroValidationSandbox';
import { CalmReveal, InteractiveSurface, JourneyStageRibbon } from '../components/motion/MotionSystem';
import { ThemeToggle } from '../components/ThemeToggle';

const STAGES: {
  stage: JourneyStage;
  title: string;
  summary: string;
  href: string;
  icon: typeof Lightbulb;
  tintClass: string;
}[] = [
  {
    stage: 'IDEA',
    title: 'Capture Ideas',
    summary: 'Publish problem statements and spark candid peer critique.',
    href: '/feed',
    icon: Lightbulb,
    tintClass: 'border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]',
  },
  {
    stage: 'CONNECT',
    title: 'Find Builders',
    summary: 'Discover teammates matched by real skills and location.',
    href: '/discover',
    icon: Users,
    tintClass: 'border border-[#E5E7EB] bg-[#F6F7F8] text-[#111318]',
  },
  {
    stage: 'BUILD',
    title: 'Ship in Workspaces',
    summary: 'Track structured tasks, milestones, and team momentum.',
    href: '/workspace',
    icon: FolderKanban,
    tintClass: 'bg-[#C8F352] text-[#111318]',
  },
  {
    stage: 'LAUNCH',
    title: 'Show Impact',
    summary: 'Publish shipped outcomes with verifiable repository links.',
    href: '/showcase',
    icon: Rocket,
    tintClass: 'bg-[#111318] text-white',
  },
  {
    stage: 'GROW',
    title: 'Prove Reputation',
    summary: 'Build a public Proof-of-Impact profile backed by tested fixes.',
    href: '/profile',
    icon: Compass,
    tintClass: 'border border-[#E5E7EB] bg-white text-[#111318]',
  },
];

function HeroPixelEmblem() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 84 84"
      width="72"
      height="72"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0 rounded-2xl bg-[#111318] p-2"
    >
      <rect width="84" height="84" rx="12" fill="#111318" />
      <rect x="12" y="54" width="12" height="12" fill="#E5E7EB" />
      <rect x="28" y="58" width="8" height="4" fill="#6B7280" />
      <rect x="40" y="38" width="12" height="12" fill="#C8F352" />
      <rect x="56" y="42" width="6" height="4" fill="#6B7280" />
      <rect x="64" y="18" width="12" height="12" fill="#FFFFFF" />
      <rect x="12" y="18" width="6" height="6" fill="#374151" />
      <rect x="24" y="18" width="6" height="6" fill="#374151" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <div className="fdk-ambient-canvas min-h-screen text-[#111318]">
      <header className="fdk-glass-light sticky top-0 z-20 border-b border-border">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 md:px-8">
          <Link
            href="/"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-full px-1 font-semibold tracking-tight text-ink sm:gap-2.5"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#111318] text-[#C8F352]">
              <svg viewBox="0 0 16 16" width="14" height="14" shapeRendering="crispEdges" aria-hidden="true">
                <rect x="2" y="10" width="4" height="4" fill="#C8F352" />
                <rect x="6" y="6" width="4" height="4" fill="#FFFFFF" />
                <rect x="10" y="2" width="4" height="4" fill="#C8F352" />
              </svg>
            </span>
            <span>FoundersDocK</span>
          </Link>

          <nav aria-label="Primary landing navigation" className="hidden items-center gap-1 md:flex">
            {(
              [
                ['/feed', 'Feed'],
                ['/discover', 'Discover'],
                ['/validate', 'Validate'],
                ['/workspace', 'Workspace'],
                ['/showcase', 'Showcase'],
              ] as const
            ).map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-[38px] items-center rounded-full px-3.5 text-sm font-medium text-[#4B5563] transition-colors hover:bg-white hover:text-[#111318]"
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Link
              href="/auth"
              className="inline-flex min-h-[38px] items-center whitespace-nowrap rounded-full px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface sm:px-3 sm:text-sm"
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

      <main className="fdk-page-enter mx-auto max-w-[1200px] space-y-5 px-4 py-5 sm:px-6 md:px-8">
        {/* Focused Single-Hero Section paired with Interactive 3D Glass Preview */}
        <CalmReveal>
          <section aria-label="Hero overview">
            <Card className="fdk-glass-light rounded-[24px] p-6 sm:p-7">
              <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
                <div className="flex flex-col justify-between gap-5">
                  <div className="space-y-3.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Badge tone="lime" dot>
                        Launch → Get Tested → Build Proof
                      </Badge>
                      <span className="hidden sm:inline-flex">
                        <HeroPixelEmblem />
                      </span>
                    </div>
                    <h1 className="text-3xl font-semibold tracking-tight text-[#111318] sm:text-[42px] sm:leading-[1.08]">
                      Build something that matters.
                    </h1>
                    <p className="max-w-xl text-base leading-relaxed text-[#525866] sm:text-lg">
                      Get real people to test your idea, fix what&apos;s broken, and share verified
                      proof — no coding jargon required.
                    </p>
                  </div>

                  <div className="space-y-3 border-t border-zinc-200/80 pt-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <Link href="/validate" className="fdk-btn-tactile rounded-full">
                        <Button size="lg" variant="primary" className="fdk-shimmer-border">
                          <span>Start Validating</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </Link>
                      <Link href="/discover" className="fdk-btn-tactile rounded-full">
                        <Button size="lg" variant="secondary">
                          Explore Builders
                        </Button>
                      </Link>
                    </div>

                    <div className="inline-flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl bg-[#111318] px-4 py-2 text-xs font-medium text-white shadow-sm sm:text-sm">
                      <span className="inline-flex items-center gap-1.5 text-[#C8F352]">
                        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Server-enforced trust:</span>
                      </span>
                      <span className="text-zinc-200">No self-testing</span>
                      <span className="text-zinc-200">Verified fixes (+10 / +5 Rep)</span>
                    </div>
                  </div>
                </div>

                <HeroValidationSandbox />
              </div>
            </Card>
          </section>
        </CalmReveal>

        {/* Five-Stage Bento Strip */}
        <CalmReveal delay={0.06}>
          <section aria-label="Product journey" className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                <h2 className="text-xl font-semibold tracking-tight text-[#111318]">
                  Five-Stage Ecosystem
                </h2>
              </div>
              <span className="text-xs font-medium text-[#4B5563]">
                IDEA → CONNECT → BUILD → LAUNCH → GROW
              </span>
            </div>

            <JourneyStageRibbon activeStage="IDEA" />

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
              {STAGES.map(({ stage, title, summary, href, icon: Icon, tintClass }, idx) => (
                <InteractiveSurface key={stage}>
                  <Link
                    href={href}
                    style={{ '--stagger-index': idx } as CSSProperties}
                    className="fdk-stagger-item block h-full rounded-[22px]"
                  >
                    <Card className="fdk-card-surface fdk-card-interactive flex h-full flex-col justify-between gap-3.5 p-4.5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-2xl ${tintClass}`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] text-[#111318]">
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
                            {stage}
                          </p>
                          <h3 className="mt-0.5 text-base font-semibold text-[#111318]">{title}</h3>
                        </div>
                      </div>
                      <p className="line-clamp-3 text-sm leading-relaxed text-[#525866]">{summary}</p>
                    </Card>
                  </Link>
                </InteractiveSurface>
              ))}
            </div>
          </section>
        </CalmReveal>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 text-xs text-[#525866]">
          <span className="font-medium text-[#111318]">
            FoundersDocK · Build. Validate. Prove.
          </span>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
            <Link href="/validate" className="hover:text-[#111318] hover:underline">
              Validation Lab
            </Link>
            <Link href="/leaderboard" className="hover:text-[#111318] hover:underline">
              Leaderboard
            </Link>
            <Link href="/cohorts" className="font-medium text-[#111318] hover:underline">
              Cohorts &amp; Hackathons
            </Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}

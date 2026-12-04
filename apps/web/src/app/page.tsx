import Link from 'next/link';
import {
  ArrowRight,
  Compass,
  FlaskConical,
  FolderKanban,
  Lightbulb,
  Rocket,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { Badge, Button, Card } from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { CalmReveal, InteractiveSurface, JourneyStageRibbon } from '../components/motion/MotionSystem';

const VALUE_PILLARS = [
  {
    key: 'BUILD',
    tone: 'blue' as const,
    eyebrow: '01 · BUILD',
    title: 'Ship with real builders',
    description:
      'Turn raw concepts into active workspaces with role-aligned collaborators, scoped tasks, and milestone tracking.',
    ctaLabel: 'Open Workspace',
    href: '/workspace',
    statusLabel: 'Live in Beta',
    icon: FolderKanban,
  },
  {
    key: 'VALIDATE',
    tone: 'lavender' as const,
    eyebrow: '02 · VALIDATE',
    title: 'Stress-test with honest users',
    description:
      'Launch structured user testing campaigns with concrete missions, earn verified reputation on helpful findings, and trace shipped fixes.',
    ctaLabel: 'Open Validation Lab',
    href: '/validate',
    statusLabel: 'Live in Validation Lab',
    icon: FlaskConical,
  },
  {
    key: 'PROVE',
    tone: 'cyan' as const,
    eyebrow: '03 · PROVE',
    title: 'Turn shipped work into proof',
    description:
      'Publish live demos to the Launch Showcase and connect every shipped artifact to your verifiable builder profile.',
    ctaLabel: 'View Showcase',
    href: '/showcase',
    statusLabel: 'Live in Beta',
    icon: ShieldCheck,
  },
];

const STAGES: { stage: JourneyStage; summary: string; href: string; icon: typeof Lightbulb }[] = [
  { stage: 'IDEA', summary: 'Capture ideas and spark candid discussion.', href: '/feed', icon: Lightbulb },
  { stage: 'CONNECT', summary: 'Discover builders, mentors, and collaborators.', href: '/discover', icon: Users },
  { stage: 'BUILD', summary: 'Execute in shared project workspaces.', href: '/workspace', icon: FolderKanban },
  { stage: 'LAUNCH', summary: 'Showcase shipped outcomes and demos.', href: '/showcase', icon: Rocket },
  { stage: 'GROW', summary: 'Build verifiable proof on your profile.', href: '/profile', icon: Compass },
];

function HeroPixelAccent() {
  return (
    <div
      className="hidden shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur-md lg:flex"
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 180 180"
        width="164"
        height="164"
        shapeRendering="crispEdges"
        className="block"
      >
        <rect width="180" height="180" rx="14" fill="#F8FAFC" />
        <rect x="16" y="16" width="148" height="148" rx="8" fill="#EFF6FF" />
        {/* 5 connected builder nodes representing IDEA -> CONNECT -> BUILD -> LAUNCH -> GROW */}
        <rect x="28" y="116" width="20" height="20" fill="#7C3AED" />
        <rect x="32" y="120" width="12" height="12" fill="#EDE9FE" />
        <rect x="52" y="124" width="12" height="4" fill="#CBD5E1" />

        <rect x="68" y="96" width="20" height="20" fill="#0284C7" />
        <rect x="72" y="100" width="12" height="12" fill="#E0F2FE" />
        <rect x="92" y="104" width="12" height="4" fill="#CBD5E1" />

        <rect x="108" y="76" width="20" height="20" fill="#2563EB" />
        <rect x="112" y="80" width="12" height="12" fill="#DBEAFE" />
        <rect x="116" y="60" width="4" height="12" fill="#94A3B8" />

        <rect x="108" y="36" width="20" height="20" fill="#06B6D4" />
        <rect x="112" y="40" width="12" height="12" fill="#CFFAFE" />
        <rect x="132" y="44" width="12" height="4" fill="#94A3B8" />

        <rect x="136" y="36" width="16" height="16" fill="#0F172A" />
        <rect x="140" y="40" width="8" height="8" fill="#38BDF8" />

        {/* Calm architectural horizon grid dots */}
        <rect x="28" y="32" width="4" height="4" fill="#CBD5E1" />
        <rect x="44" y="32" width="4" height="4" fill="#CBD5E1" />
        <rect x="60" y="32" width="4" height="4" fill="#CBD5E1" />
        <rect x="28" y="48" width="4" height="4" fill="#CBD5E1" />
        <rect x="44" y="48" width="4" height="4" fill="#CBD5E1" />
        <rect x="136" y="132" width="16" height="4" fill="#0284C7" />
        <rect x="104" y="132" width="24" height="4" fill="#CBD5E1" />
      </svg>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[36px] items-center gap-2 rounded-lg px-1 font-semibold tracking-tight text-slate-900"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-sky-600 via-violet-500 to-cyan-500" />
            <span>INNOVANTA 2.0</span>
          </Link>

          <nav aria-label="Primary landing navigation" className="hidden items-center gap-6 md:flex">
            <Link
              href="/feed"
              className="inline-flex min-h-[36px] items-center text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              Feed
            </Link>
            <Link
              href="/discover"
              className="inline-flex min-h-[36px] items-center text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              Discover
            </Link>
            <Link
              href="/workspace"
              className="inline-flex min-h-[36px] items-center text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              Workspace
            </Link>
            <Link
              href="/validate"
              className="inline-flex min-h-[36px] items-center text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              Validate
            </Link>
            <Link
              href="/showcase"
              className="inline-flex min-h-[36px] items-center text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              Showcase
            </Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/auth"
              className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              Sign in
            </Link>
            <Link href="/feed">
              <Button size="sm">Open Feed</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6 sm:py-14">
        <CalmReveal>
          <Card tone="accent" className="p-6 sm:p-10">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 max-w-2xl space-y-5">
                <Badge tone="blue">INNOVANTA 2.0 · Builder Ecosystem</Badge>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.08]">
                  Build something that matters.
                </h1>
                <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
                  Find builders. Collaborate on real projects. Validate with honest users. Prove
                  your impact.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link href="/feed">
                    <Button size="lg">
                      Start Building
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link href="/discover">
                    <Button size="lg" variant="outline">
                      Browse Discover
                    </Button>
                  </Link>
                  <Link href="/auth">
                    <Button size="lg" variant="ghost">
                      Create Account
                    </Button>
                  </Link>
                </div>
              </div>

              <HeroPixelAccent />
            </div>
          </Card>
        </CalmReveal>

        <CalmReveal delay={0.05}>
          <section aria-label="Build validate prove" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                  Built for real outcomes
                </h2>
                <p className="text-sm text-slate-600">
                  One continuous loop from first concept to verifiable shipped work.
                </p>
              </div>
              <Badge tone="neutral">BUILD · VALIDATE · PROVE</Badge>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {VALUE_PILLARS.map(
                ({ key, tone, eyebrow, title, description, ctaLabel, href, statusLabel, icon: Icon }) => (
                  <Card key={key} className="flex h-full flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone={tone}>{eyebrow}</Badge>
                        <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      </div>
                      <h3 className="text-lg font-semibold tracking-tight text-slate-900">
                        {title}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-600">{description}</p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="text-xs font-medium text-slate-500">{statusLabel}</span>
                      <Link
                        href={href}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-50 hover:text-sky-900"
                      >
                        <span>{ctaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </Card>
                ),
              )}
            </div>
          </section>
        </CalmReveal>

        <CalmReveal delay={0.08}>
          <section aria-label="Product journey" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                  Five-Stage Ecosystem
                </h2>
              </div>
              <span className="text-xs font-medium text-slate-500">
                IDEA → CONNECT → BUILD → LAUNCH → GROW
              </span>
            </div>

            <JourneyStageRibbon activeStage="IDEA" />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STAGES.map(({ stage, summary, href, icon: Icon }, idx) => (
                <InteractiveSurface key={stage}>
                  <Link href={href} className="block h-full rounded-2xl">
                    <Card
                      tone="default"
                      className="flex h-full flex-col justify-between gap-3 transition-colors hover:border-sky-200"
                    >
                      <div className="flex items-center justify-between">
                        <Badge tone={idx % 2 === 0 ? 'blue' : 'lavender'}>{stage}</Badge>
                        <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      </div>
                      <p className="text-sm leading-relaxed text-slate-600">{summary}</p>
                    </Card>
                  </Link>
                </InteractiveSurface>
              ))}
            </div>
          </section>
        </CalmReveal>
      </main>
    </div>
  );
}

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
import { CalmReveal, InteractiveSurface, JourneyStageRibbon } from '../components/motion/MotionSystem';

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
    <div className="min-h-screen bg-[#F6F7F8] text-[#111318]">
      <header className="sticky top-0 z-20 border-b border-[#E5E7EB] bg-[#F6F7F8]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-2.5 rounded-full px-1 font-semibold tracking-tight text-[#111318]"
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

          <div className="flex items-center gap-2">
            <Link
              href="/auth"
              className="inline-flex min-h-[38px] items-center rounded-full px-3 text-sm font-medium text-[#111318] transition-colors hover:bg-white"
            >
              Sign in
            </Link>
            <Link href="/feed">
              <Button size="sm" variant="primary">
                Start Building
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        {/* Asymmetric Bento Hero Grid */}
        <CalmReveal>
          <section aria-label="Hero overview" className="grid gap-5 lg:grid-cols-12">
            <Card className="flex flex-col justify-between gap-8 rounded-[28px] p-7 sm:p-10 lg:col-span-7">
              <div className="space-y-5">
                <Badge tone="lime" dot>
                  Launch → Get Tested → Build Proof
                </Badge>
                <h1 className="text-3xl font-semibold tracking-tight text-[#111318] sm:text-5xl sm:leading-[1.06]">
                  Build something that matters.
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-[#525866] sm:text-lg">
                  Ship your product, get structured task-based feedback from real testers, fix what
                  breaks, and earn public Proof-of-Impact reputation.
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2.5 text-xs font-medium text-[#525866]">
                  <span className="inline-flex items-center gap-1.5 text-[#111318]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#111318]" aria-hidden="true" />
                    Server-enforced trust:
                  </span>
                  <span>No self-testing</span>
                  <span>No self-reviews</span>
                  <span>One finding per task</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link href="/validate">
                  <Button size="lg" variant="primary">
                    <span>Start Testing</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link href="/discover">
                  <Button size="lg" variant="secondary">
                    Explore Projects
                  </Button>
                </Link>
                <Link href="/auth">
                  <Button size="lg" variant="ghost">
                    Create Account
                  </Button>
                </Link>
              </div>
            </Card>

            <div className="flex flex-col gap-5 lg:col-span-5">
              {/* Electric Lime Highlight Bento Tile */}
              <Card tone="lime" className="flex flex-1 flex-col justify-between gap-5 rounded-[28px] p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2">
                    <Badge tone="obsidian" dot>
                      BUILD · VALIDATE · PROVE
                    </Badge>
                    <h2 className="text-xl font-semibold tracking-tight text-[#111318]">
                      Stress-test with honest users in Validation Lab
                    </h2>
                  </div>
                  <Link
                    href="/validate"
                    aria-label="Open Validation Lab"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#111318] text-white transition-transform hover:scale-105"
                  >
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <p className="text-xs font-medium leading-relaxed text-[#111318]/90">
                    Launch task-driven test sprints, review actionable findings, and award
                    verifiable reputation only on proven fixes.
                  </p>
                  <HeroPixelEmblem />
                </div>
              </Card>

              {/* Dark Obsidian Proof-of-Impact Graph Preview Tile */}
              <Card tone="obsidian" className="flex flex-col justify-between gap-4 rounded-[28px] p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#C8F352]" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-white">Proof-of-Impact Graph</h2>
                  </div>
                  <Badge tone="lime" dot>
                    Live
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  {['Project', 'Task', 'Verified +10', 'Retest +5'].map((step) => (
                    <div
                      key={step}
                      className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-[#1B1F27] px-2.5 py-2 font-medium text-white"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C8F352]" aria-hidden="true" />
                      <span className="truncate">{step}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <span className="text-xs text-slate-300">
                    Zero synthetic scores — earned from real builder verification.
                  </span>
                  <Link
                    href="/validate"
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-[#C8F352] px-3 text-xs font-semibold text-[#111318] hover:bg-[#B8E63E]"
                  >
                    <span>Explore</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </Card>
            </div>
          </section>
        </CalmReveal>

        {/* Five-Stage Bento Strip */}
        <CalmReveal delay={0.06}>
          <section aria-label="Product journey" className="space-y-4">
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

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STAGES.map(({ stage, title, summary, href, icon: Icon, tintClass }) => (
                <InteractiveSurface key={stage}>
                  <Link href={href} className="block h-full rounded-[24px]">
                    <Card className="flex h-full flex-col justify-between gap-4 transition-colors hover:border-[#111318]/25">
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
                      <p className="text-xs leading-relaxed text-[#4B5563]">{summary}</p>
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

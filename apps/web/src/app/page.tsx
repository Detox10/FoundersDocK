import Link from 'next/link';
import { ArrowRight, Compass, FolderKanban, Lightbulb, Sparkles, Users } from 'lucide-react';
import { Badge, Button, Card } from '@innovanta/ui';
import type { JourneyStage } from '@innovanta/types';
import { CalmReveal, InteractiveSurface, JourneyStageRibbon } from '../components/motion/MotionSystem';

const STAGES: { stage: JourneyStage; summary: string; href: string; icon: typeof Lightbulb }[] = [
  { stage: 'IDEA', summary: 'Capture and validate ideas and problem statements.', href: '/feed', icon: Lightbulb },
  { stage: 'CONNECT', summary: 'Discover people, mentors, co-founders, and teams.', href: '/discover', icon: Users },
  { stage: 'BUILD', summary: 'Collaborate in project workspaces with tasks and milestones.', href: '/workspace', icon: FolderKanban },
  { stage: 'LAUNCH', summary: 'Showcase and publish verifiable project outcomes.', href: '/showcase', icon: Sparkles },
  { stage: 'GROW', summary: 'Develop opportunities, hiring connections, and impact.', href: '/opportunities', icon: Compass },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 font-semibold tracking-tight text-slate-900">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-sky-600 via-violet-500 to-cyan-500" />
            <span>INNOVANTA 2.0</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/auth" className="text-sm font-medium text-slate-600 hover:text-slate-900">
              Sign in
            </Link>
            <Link href="/feed">
              <Button size="sm">Open Workspace</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6">
        <CalmReveal>
          <Card tone="accent" className="p-8 sm:p-10">
            <Badge tone="blue">Manifest. Build. Impact.</Badge>
            <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
              From idea to verifiable impact in one calm, connected ecosystem.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
              INNOVANTA 2.0 unifies idea discovery, skill-aware team formation, project
              collaboration, product showcases, and opportunities with zero synthetic data.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/feed">
                <Button size="lg">
                  Explore Ideas Feed
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link href="/discover">
                <Button size="lg" variant="outline">
                  Browse Discover
                </Button>
              </Link>
            </div>
          </Card>
        </CalmReveal>

        <CalmReveal delay={0.08}>
          <section aria-label="Product journey" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                Product Journey
              </h2>
              <span className="text-xs font-medium text-slate-500">
                IDEA → CONNECT → BUILD → LAUNCH → GROW
              </span>
            </div>

            <JourneyStageRibbon activeStage="IDEA" />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STAGES.map(({ stage, summary, href, icon: Icon }, idx) => (
                <InteractiveSurface key={stage}>
                  <Link href={href} className="block h-full">
                    <Card tone="default" className="flex h-full flex-col justify-between gap-3 transition-colors hover:border-sky-200">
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

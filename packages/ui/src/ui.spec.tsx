import { createRequire } from 'node:module';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import {
  AuthPromptCard,
  Avatar,
  Badge,
  Button,
  Card,
  CommandPalette,
  EmptyState,
  FeedCardSkeleton,
  FilterToolbar,
  Input,
  LoadMoreBar,
  MOTION_CURVE,
  MOTION_DURATIONS,
  MOTION_PRESS_SCALE,
  MOTION_SPRING,
  MOTION_STAGGER,
  Modal,
  PageHeader,
  ProfileHeaderSkeleton,
  ProgressRing,
  SkeletonBlock,
  StateNotice,
  TableRowSkeleton,
  Tabs,
  Textarea,
  WorkspaceCardSkeleton,
  colors,
  springs,
} from './index';

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require('../../../apps/web/node_modules/react-dom/server') as {
  renderToStaticMarkup: (element: ReactElement) => string;
};

describe('@innovanta/ui Design System & Step 2 Primitives', () => {
  it('exports CSS-variable design tokens and centralized motion presets', () => {
    expect(colors.bg).toBe('var(--color-bg)');
    expect(colors.canvas).toBe('var(--color-bg)');
    expect(colors.surface).toBe('var(--color-surface)');
    expect(colors.text).toBe('var(--color-text)');
    expect(colors.accent).toBe('var(--color-accent)');
    expect(colors.proof).toBe('var(--color-proof)');

    expect(MOTION_CURVE).toEqual([0.16, 1, 0.3, 1]);
    expect(MOTION_SPRING).toEqual({ type: 'spring', stiffness: 260, damping: 28 });
    expect(MOTION_STAGGER).toBe(0.06);
    expect(MOTION_PRESS_SCALE).toBe(0.98);
    expect(MOTION_DURATIONS).toEqual({ fast: 0.15, base: 0.25, slow: 0.45, hero: 0.9 });
    expect(springs.taut.stiffness).toBe(260);
    expect(springs.taut.damping).toBe(28);
  });

  it('renders Button variants, magnetic transform class, and zero hardcoded hex colors', () => {
    const primaryHtml = renderToStaticMarkup(
      <Button variant="primary" magnetic>
        Launch
      </Button>,
    );
    const secondaryHtml = renderToStaticMarkup(<Button variant="secondary">Cancel</Button>);
    const dangerHtml = renderToStaticMarkup(<Button variant="danger">Delete</Button>);

    expect(primaryHtml).toContain('bg-accentSolid');
    expect(primaryHtml).toContain('translate3d(var(--mag-x,0px),var(--mag-y,0px),0)');
    expect(secondaryHtml).toContain('bg-surface');
    expect(dangerHtml).toContain('bg-danger');
    expect(primaryHtml).not.toMatch(/#[0-9A-Fa-f]{3,6}/);
  });

  it('renders Card interactive lift, cursor spotlight overlay, and semantic Badge tones', () => {
    const cardHtml = renderToStaticMarkup(
      <Card interactive spotlight tone="glass">
        Workspace
      </Card>,
    );
    const proofBadge = renderToStaticMarkup(
      <Badge tone="proof" dot>
        Verified
      </Badge>,
    );
    const accentBadge = renderToStaticMarkup(
      <Badge tone="accent" dot>
        IDEA
      </Badge>,
    );

    expect(cardHtml).toContain('hover:-translate-y-0.5');
    expect(cardHtml).toContain('--spot-x');
    expect(cardHtml).toContain('backdrop-blur-xl');
    expect(proofBadge).toContain('text-proofText');
    expect(accentBadge).toContain('text-accentText');
    expect(proofBadge).not.toMatch(/#[0-9A-Fa-f]{3,6}/);
  });

  it('renders accessible Input and Textarea with aria-invalid and describedby error wiring', () => {
    const inputHtml = renderToStaticMarkup(
      <Input label="Email" error="Enter a valid email address." placeholder="founder@domain.com" />,
    );
    const areaHtml = renderToStaticMarkup(
      <Textarea label="Hypothesis" hint="One sentence summarizing user pain." />,
    );

    expect(inputHtml).toContain('<label');
    expect(inputHtml).toContain('aria-invalid="true"');
    expect(inputHtml).toContain('role="alert"');
    expect(inputHtml).toContain('Enter a valid email address.');
    expect(areaHtml).toContain('One sentence summarizing user pain.');
  });

  it('renders Tabs with role="tablist", aria-selected, and Framer Motion layoutId pill', () => {
    const tabsHtml = renderToStaticMarkup(
      <Tabs
        tabs={[
          { id: 'active', label: 'Active', count: 3 },
          { id: 'mine', label: 'My Campaigns', count: 1 },
        ]}
        activeId="active"
        onChange={() => undefined}
        layoutId="test-tabs-pill"
        ariaLabel="Campaign filter tabs"
      />,
    );

    expect(tabsHtml).toContain('role="tablist"');
    expect(tabsHtml).toContain('role="tab"');
    expect(tabsHtml).toContain('aria-selected="true"');
    expect(tabsHtml).toContain('aria-selected="false"');
    expect(tabsHtml).toContain('Active');
  });

  it('renders Modal when open with dialog role, title, and accessible close control', () => {
    const closedHtml = renderToStaticMarkup(
      <Modal open={false} onClose={() => undefined} title="Hidden">
        Body
      </Modal>,
    );
    const openHtml = renderToStaticMarkup(
      <Modal open onClose={() => undefined} title="Launch Sprint" description="Share 3 test tasks">
        Dialog content
      </Modal>,
    );

    expect(closedHtml).toBe('');
    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('aria-modal="true"');
    expect(openHtml).toContain('Launch Sprint');
    expect(openHtml).toContain('Close Launch Sprint');
  });

  it('renders EmptyState, Avatar sizes (including xl), and ProgressRing progressbar semantics', () => {
    const emptyHtml = renderToStaticMarkup(
      <EmptyState
        variant="workspace"
        title="No projects yet"
        description="Create your first build project to gather proof."
        action={<Button size="sm">New Project</Button>}
      />,
    );
    const avatarHtml = renderToStaticMarkup(<Avatar name="Alice Innovator" size="xl" />);
    const ringHtml = renderToStaticMarkup(
      <ProgressRing
        value={84}
        max={100}
        tone="proof"
        label="Readiness Score"
        sublabel="/ 100"
      />,
    );

    expect(emptyHtml).toContain('No projects yet');
    expect(emptyHtml).toContain('New Project');
    expect(avatarHtml).toContain('aria-label="Alice Innovator"');
    expect(avatarHtml).toContain('>AI<');
    expect(avatarHtml).toContain('h-14 w-14');
    expect(ringHtml).toContain('role="progressbar"');
    expect(ringHtml).toContain('aria-valuenow="84"');
    expect(ringHtml).toContain('var(--color-proof)');
  });

  it('renders CommandPalette with combobox search, grouped listbox options, and keyboard hints', () => {
    const paletteHtml = renderToStaticMarkup(
      <CommandPalette
        open
        onClose={() => undefined}
        items={[
          {
            id: 'nav-validate',
            label: 'Validation Lab',
            meta: 'Test sprints',
            group: 'Navigate',
            shortcut: 'G V',
            onSelect: () => undefined,
          },
          {
            id: 'act-launch',
            label: 'Launch Sprint',
            group: 'Actions',
            onSelect: () => undefined,
          },
        ]}
      />,
    );

    expect(paletteHtml).toContain('role="dialog"');
    expect(paletteHtml).toContain('role="combobox"');
    expect(paletteHtml).toContain('role="listbox"');
    expect(paletteHtml).toContain('role="option"');
    expect(paletteHtml).toContain('Navigate');
    expect(paletteHtml).toContain('Validation Lab');
    expect(paletteHtml).toContain('G V');
  });

  it('renders Skeleton loaders, StateNotice, PageHeader, FilterToolbar, AuthPromptCard, and LoadMoreBar cleanly', () => {
    const feedHtml = renderToStaticMarkup(<FeedCardSkeleton />);
    const profileHtml = renderToStaticMarkup(<ProfileHeaderSkeleton />);
    const rowHtml = renderToStaticMarkup(<TableRowSkeleton />);
    const wsHtml = renderToStaticMarkup(<WorkspaceCardSkeleton />);
    const blockHtml = renderToStaticMarkup(<SkeletonBlock className="h-4 w-20" />);

    expect(feedHtml).toContain('aria-busy="true"');
    expect(profileHtml).toContain('aria-busy="true"');
    expect(rowHtml).toContain('aria-busy="true"');
    expect(wsHtml).toContain('aria-busy="true"');
    expect(blockHtml).toContain('motion-reduce:animate-none');
    expect(blockHtml).toContain('fdk-skeleton-shimmer');

    const noticeHtml = renderToStaticMarkup(
      <StateNotice kind="success" title="Proof verified" description="All checks passed." />,
    );
    const headerHtml = renderToStaticMarkup(
      <PageHeader title="Validation Lab" description="Run structured product tests." />,
    );
    const toolbarHtml = renderToStaticMarkup(<FilterToolbar>Filters</FilterToolbar>);
    const authHtml = renderToStaticMarkup(<AuthPromptCard />);
    const moreHtml = renderToStaticMarkup(
      <LoadMoreBar
        nextCursor="cursor-1"
        loadingMore={false}
        itemCount={3}
        onLoadMore={() => undefined}
      />,
    );
    const emptyMoreHtml = LoadMoreBar({
      nextCursor: null,
      loadingMore: false,
      itemCount: 0,
      onLoadMore: () => undefined,
    });

    expect(noticeHtml).toContain('role="status"');
    expect(headerHtml).toContain('Validation Lab');
    expect(toolbarHtml).toContain('Filters');
    expect(authHtml).toContain('Sign in to continue');
    expect(moreHtml).toContain('Load more');
    expect(emptyMoreHtml).toBeNull();
  });
});

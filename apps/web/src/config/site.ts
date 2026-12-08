import type { JourneyStage } from '@innovanta/types';

export interface PrimaryNavConfig {
  href: string;
  label: string;
  mobileLabel: string;
  stage: JourneyStage;
  iconKey:
    | 'test'
    | 'discover'
    | 'feed'
    | 'projects'
    | 'leaderboard'
    | 'cohorts'
    | 'profile'
    | 'showcase'
    | 'network'
    | 'opportunities'
    | 'organizations'
    | 'messages'
    | 'notifications';
}

export interface CommandActionConfig {
  id: string;
  label: string;
  hint: string;
  href: string;
  keywords: string[];
}

export const siteConfig = {
  brand: {
    name: 'FoundersDocK',
    tagline: 'Build. Validate. Prove.',
    description:
      'Focused builder ecosystem: launch structured tests, earn verified reputation, and turn real feedback into shipped proof.',
  },
  theme: {
    canvas: 'var(--color-bg)',
    surface: 'var(--color-surface)',
    obsidian: 'var(--color-surface-raised)',
    accent: 'var(--color-accent)',
    accentSoft: 'var(--color-accent-soft)',
    border: 'var(--color-border)',
    mutedText: 'var(--color-text-muted)',
  },
  primaryNav: [
    { href: '/validate', label: 'Validate', mobileLabel: 'Validate', stage: 'BUILD', iconKey: 'test' },
    { href: '/discover', label: 'Discover', mobileLabel: 'Discover', stage: 'CONNECT', iconKey: 'discover' },
    { href: '/feed', label: 'Feed', mobileLabel: 'Feed', stage: 'IDEA', iconKey: 'feed' },
    { href: '/workspace', label: 'My Projects', mobileLabel: 'Workspace', stage: 'BUILD', iconKey: 'projects' },
    { href: '/leaderboard', label: 'Leaderboard', mobileLabel: 'Ranks', stage: 'GROW', iconKey: 'leaderboard' },
    { href: '/cohorts', label: 'Cohorts', mobileLabel: 'Cohorts', stage: 'LAUNCH', iconKey: 'cohorts' },
    { href: '/profile', label: 'Profile', mobileLabel: 'Profile', stage: 'GROW', iconKey: 'profile' },
  ] satisfies ReadonlyArray<PrimaryNavConfig>,
  secondaryNav: [
    { href: '/showcase', label: 'Showcase', mobileLabel: 'Showcase', stage: 'LAUNCH', iconKey: 'showcase' },
    { href: '/network', label: 'Network', mobileLabel: 'Network', stage: 'CONNECT', iconKey: 'network' },
    { href: '/opportunities', label: 'Opportunities', mobileLabel: 'Opportunities', stage: 'GROW', iconKey: 'opportunities' },
    { href: '/organizations', label: 'Organizations', mobileLabel: 'Organizations', stage: 'GROW', iconKey: 'organizations' },
  ] satisfies ReadonlyArray<PrimaryNavConfig>,
  mobileNav: [
    { href: '/validate', label: 'Validate', iconKey: 'test' },
    { href: '/discover', label: 'Discover', iconKey: 'discover' },
    { href: '/workspace', label: 'Workspace', iconKey: 'projects' },
    { href: '/profile', label: 'Profile', iconKey: 'profile' },
  ] as const,
  mobileMoreNav: [
    { href: '/feed', label: 'Feed', iconKey: 'feed' },
    { href: '/leaderboard', label: 'Leaderboard', iconKey: 'leaderboard' },
    { href: '/cohorts', label: 'Cohorts', iconKey: 'cohorts' },
    { href: '/showcase', label: 'Showcase', iconKey: 'showcase' },
    { href: '/network', label: 'Network', iconKey: 'network' },
    { href: '/opportunities', label: 'Opportunities', iconKey: 'opportunities' },
    { href: '/organizations', label: 'Organizations', iconKey: 'organizations' },
    { href: '/messages', label: 'Messages', iconKey: 'messages' },
    { href: '/notifications', label: 'Notifications', iconKey: 'notifications' },
  ] as const,
  commandActions: [
    {
      id: 'launch-test',
      label: 'Launch Sprint',
      hint: 'Validation Lab',
      href: '/validate?launch=1',
      keywords: ['launch', 'sprint', 'test', 'campaign', 'validate', 'task'],
    },
    {
      id: 'open-tasks',
      label: 'Open Validation Lab',
      hint: 'Validation Lab',
      href: '/validate',
      keywords: ['tasks', 'test', 'validate', 'sprint', 'findings', 'retest'],
    },
    {
      id: 'create-project',
      label: 'Create project',
      hint: 'My Projects',
      href: '/workspace?new=1',
      keywords: ['project', 'workspace', 'create', 'new', 'milestone'],
    },
    {
      id: 'view-leaderboard',
      label: 'View leaderboard',
      hint: 'Reputation',
      href: '/leaderboard',
      keywords: ['leaderboard', 'rank', 'reputation', 'rep', 'top'],
    },
    {
      id: 'open-cohorts',
      label: 'Cohorts & Hackathons',
      hint: 'Batch Sprints',
      href: '/cohorts',
      keywords: ['cohort', 'cohorts', 'hackathon', 'e-cell', 'incubator', 'batch', 'judge'],
    },
    {
      id: 'edit-profile',
      label: 'Edit my profile',
      hint: 'Builder Card',
      href: '/profile',
      keywords: ['profile', 'username', 'skills', 'badges'],
    },
    {
      id: 'open-messages',
      label: 'Messages',
      hint: 'Realtime DM',
      href: '/messages',
      keywords: ['messages', 'chat', 'dm', 'inbox'],
    },
  ] satisfies ReadonlyArray<CommandActionConfig>,
  lasso: {
    strokeColor: 'var(--color-text)',
    strokeAccentColor: 'var(--color-accent)',
    fillColor: 'var(--color-accent-soft)',
    selectedRingColor: 'var(--color-accent)',
    selectedBgColor: 'var(--color-accent-soft)',
    selectedScale: 1.08,
    driftDistancePx: 5,
    driftDurationSec: 4,
    minPolygonPoints: 8,
    mobileBreakpointPx: 480,
    chipFields: ['stage', 'need', 'city'] as const,
    storageKeyPrefix: 'foundersdock:discover-lasso-positions:',
  },
} as const;

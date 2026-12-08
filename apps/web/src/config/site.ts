import type { JourneyStage } from '@innovanta/types';

export interface PrimaryNavConfig {
  href: string;
  label: string;
  mobileLabel: string;
  stage: JourneyStage;
  iconKey: 'test' | 'discover' | 'projects' | 'leaderboard' | 'profile';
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
    canvas: '#F6F7F8',
    surface: '#FFFFFF',
    obsidian: '#111318',
    accent: '#C8F352',
    accentSoft: '#EBFAC2',
    border: '#E5E7EB',
    mutedText: '#525866',
  },
  primaryNav: [
    { href: '/validate', label: 'Validate', mobileLabel: 'Validate', stage: 'BUILD', iconKey: 'test' },
    {
      href: '/discover',
      label: 'Discover',
      mobileLabel: 'Discover',
      stage: 'CONNECT',
      iconKey: 'discover',
    },
    {
      href: '/workspace',
      label: 'My Projects',
      mobileLabel: 'Projects',
      stage: 'BUILD',
      iconKey: 'projects',
    },
    {
      href: '/leaderboard',
      label: 'Leaderboard',
      mobileLabel: 'Ranks',
      stage: 'GROW',
      iconKey: 'leaderboard',
    },
    { href: '/profile', label: 'Profile', mobileLabel: 'Profile', stage: 'GROW', iconKey: 'profile' },
  ] satisfies ReadonlyArray<PrimaryNavConfig>,
  mobileNav: [
    { href: '/validate', label: 'Validate', iconKey: 'test' },
    { href: '/discover', label: 'Discover', iconKey: 'discover' },
    { href: '/workspace', label: 'Projects', iconKey: 'projects' },
    { href: '/profile', label: 'Profile', iconKey: 'profile' },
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
    strokeColor: '#111318',
    strokeAccentColor: '#65A30D',
    fillColor: 'rgba(200, 243, 82, 0.22)',
    selectedRingColor: '#111318',
    selectedBgColor: '#EBFAC2',
    selectedScale: 1.08,
    driftDistancePx: 5,
    driftDurationSec: 4,
    minPolygonPoints: 8,
    mobileBreakpointPx: 480,
    chipFields: ['stage', 'need', 'city'] as const,
    storageKeyPrefix: 'foundersdock:discover-lasso-positions:',
  },
} as const;

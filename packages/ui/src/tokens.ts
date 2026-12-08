/**
 * FoundersDocK Design Tokens — Single-Source CSS Variable References.
 * All concrete color, radius, spacing, shadow, duration, and easing values live
 * in `apps/web/src/styles/tokens.css`.
 */

export const colors = {
  bg: 'var(--color-bg)',
  surface: 'var(--color-surface)',
  surfaceRaised: 'var(--color-surface-raised)',
  surfaceGlass: 'var(--color-surface-glass)',
  border: 'var(--color-border)',
  borderStrong: 'var(--color-border-strong)',
  text: 'var(--color-text)',
  textMuted: 'var(--color-text-muted)',
  accent: 'var(--color-accent)',
  accentHover: 'var(--color-accent-hover)',
  accentSolid: 'var(--color-accent-solid)',
  accentText: 'var(--color-accent-text)',
  accentFg: 'var(--color-accent-fg)',
  accentSoft: 'var(--color-accent-soft)',
  accentGlow: 'var(--color-accent-glow)',
  proof: 'var(--color-proof)',
  proofText: 'var(--color-proof-text)',
  proofSoft: 'var(--color-proof-soft)',
  warning: 'var(--color-warning)',
  warningSoft: 'var(--color-warning-soft)',
  danger: 'var(--color-danger)',
  dangerText: 'var(--color-danger-text)',
  dangerSoft: 'var(--color-danger-soft)',

  // Legacy semantic aliases mapped strictly to CSS variables (zero hex duplication)
  canvas: 'var(--color-bg)',
  surfaceMuted: 'var(--color-surface-raised)',
  textPrimary: 'var(--color-text)',
  textSecondary: 'var(--color-text-muted)',
  obsidian: 'var(--color-surface-raised)',
  obsidianSoft: 'var(--color-surface)',
  lime: 'var(--color-accent)',
  limeSoft: 'var(--color-accent-soft)',
  success: 'var(--color-proof)',
  error: 'var(--color-danger)',
} as const;

export const radii = {
  md: 'var(--radius-md)',
  lg: 'var(--radius-lg)',
  full: 'var(--radius-full)',
} as const;

export const spacing = {
  1: 'var(--space-1)',
  2: 'var(--space-2)',
  3: 'var(--space-3)',
  4: 'var(--space-4)',
  5: 'var(--space-5)',
  6: 'var(--space-6)',
  8: 'var(--space-8)',
  12: 'var(--space-12)',
} as const;

export const shadows = {
  hairline: 'var(--shadow-hairline)',
  card: 'var(--shadow-card)',
  lift: 'var(--shadow-lift)',
  glass: 'var(--shadow-glass)',
} as const;

export const motion = {
  easing: 'var(--ease-out-expo)',
  durations: {
    fast: 'var(--duration-fast)',
    base: 'var(--duration-base)',
    slow: 'var(--duration-slow)',
    hero: 'var(--duration-hero)',
  },
  stagger: 'var(--motion-stagger)',
  pressScale: 0.98,
} as const;

export const springs = {
  taut: { type: 'spring' as const, stiffness: 260, damping: 28, mass: 0.9 },
  snappy: { type: 'spring' as const, stiffness: 260, damping: 28, mass: 0.75 },
  gentle: { type: 'spring' as const, stiffness: 260, damping: 28, mass: 1 },
} as const;

export const journeyStageLabels = {
  IDEA: 'Idea',
  CONNECT: 'Connect',
  BUILD: 'Build',
  LAUNCH: 'Launch',
  GROW: 'Grow',
} as const;

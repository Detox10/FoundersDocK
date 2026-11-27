/**
 * INNOVANTA 2.0 Design Tokens — Apple-inspired calm precision:
 * crisp architectural light surfaces, hairline borders, high-legibility dark slate ink,
 * and restrained electric blue, soft lavender, and crisp cyan accents.
 */

export const colors = {
  canvas: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  border: '#E2E8F0',
  brandBlue: '#0284C7',
  brandBlueVibrant: '#2563EB',
  brandLavender: '#7C3AED',
  brandCyan: '#06B6D4',
  success: '#0F766E',
  warning: '#B45309',
  error: '#B91C1C',
} as const;

export const springs = {
  taut: { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.8 },
  snappy: { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.7 },
  gentle: { type: 'spring' as const, stiffness: 280, damping: 30, mass: 1 },
} as const;

export const journeyStageLabels = {
  IDEA: 'Idea',
  CONNECT: 'Connect',
  BUILD: 'Build',
  LAUNCH: 'Launch',
  GROW: 'Grow',
} as const;

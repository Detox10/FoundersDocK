/**
 * INNOVANTA 2.0 Design Tokens — Modern Bento SaaS Aesthetic:
 * crisp off-white canvas (#F5F6F8), pure-white rounded-[24px] cards (#FFFFFF),
 * deep obsidian primary pills/panels (#111318), electric lime hero accent (#C8F352),
 * and restrained pastel KPI surfaces paired with high-contrast #111318 ink.
 */

export const colors = {
  canvas: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF0F4',
  textPrimary: '#111318',
  textSecondary: '#4B5563',
  border: '#E5E7EB',
  obsidian: '#111318',
  obsidianSoft: '#1B1F27',
  lime: '#C8F352',
  limeSoft: '#E3FA9C',
  pastelLavender: '#EAE4FF',
  pastelSky: '#DFF2FF',
  pastelBlush: '#FDE7EF',
  pastelSand: '#FEF0D7',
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

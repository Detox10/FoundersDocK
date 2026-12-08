'use client';

import { motion, MotionConfig, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import type { JourneyStage } from '@innovanta/types';
import {
  MOTION_CURVE,
  MOTION_DURATIONS,
  MOTION_PRESS_SCALE,
  MOTION_SPRING,
  MOTION_STAGGER,
} from '@innovanta/ui';

/**
 * Root MotionConfig respecting OS prefers-reduced-motion across all animations.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/**
 * Calm architectural reveal transition for sections and cards.
 */
export function CalmReveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...MOTION_SPRING, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Subtle tactile press/hover container for interactive cards.
 */
export function InteractiveSurface({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      whileTap={{ scale: MOTION_PRESS_SCALE }}
      transition={MOTION_SPRING}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Tactile container adding subtle -2px hover lift, token shadow lift, and reduced-motion guard.
 */
export function InteractiveBentoCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      whileHover={prefersReduced ? undefined : { y: -2 }}
      whileTap={prefersReduced ? undefined : { scale: MOTION_PRESS_SCALE }}
      transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
      className={`group rounded-tokenLg transition-shadow duration-base ease-expo hover:shadow-tokenLift ${className}`.trim()}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered container & item primitives for crisp architectural list entrances.
 */
export function StaggerGroup({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: MOTION_STAGGER } },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 8 },
        visible: { opacity: 1, y: 0, transition: MOTION_SPRING },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Shared layoutId active pill indicator for tabs, filters, and floating dock navigation.
 */
export function SharedActivePill({
  layoutId,
  className = '',
}: {
  layoutId: string;
  className?: string;
}) {
  return (
    <motion.span
      layoutId={layoutId}
      transition={MOTION_SPRING}
      className={`bg-accentSoft ring-accent/30 absolute inset-0 rounded-tokenMd ring-1 ${className}`.trim()}
      aria-hidden="true"
    />
  );
}

const STAGES: JourneyStage[] = ['IDEA', 'CONNECT', 'BUILD', 'LAUNCH', 'GROW'];

/**
 * Animated vector motion graphic illustrating IDEA -> CONNECT -> BUILD -> LAUNCH -> GROW.
 */
export function JourneyStageRibbon({
  activeStage,
  compact = false,
}: {
  activeStage?: JourneyStage;
  compact?: boolean;
}) {
  const activeIdx = activeStage ? STAGES.indexOf(activeStage) : -1;

  return (
    <div
      className={`relative flex items-center ${
        compact
          ? 'border-border bg-surfaceRaised text-ink shadow-tokenCard gap-1 rounded-tokenFull border p-1'
          : 'border-border bg-surface shadow-tokenCard w-full flex-wrap justify-center gap-2 rounded-tokenLg border px-4 py-3 sm:justify-between'
      }`}
      aria-label="Innovation journey stage progression"
    >
      {!compact && (
        <svg
          className="pointer-events-none absolute inset-x-8 top-1/2 hidden h-1 -translate-y-1/2 sm:block"
          viewBox="0 0 400 4"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line
            x1="0"
            y1="2"
            x2="400"
            y2="2"
            stroke="var(--color-border-strong)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <motion.line
            x1="0"
            y1="2"
            x2="400"
            y2="2"
            stroke="var(--color-accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: MOTION_DURATIONS.hero, ease: MOTION_CURVE }}
          />
        </svg>
      )}

      {STAGES.map((stage, idx) => {
        const isActive = activeStage === stage;
        const isReached = activeIdx >= idx;
        return (
          <div key={stage} className="relative z-10 flex items-center gap-1">
            <motion.span
              initial={false}
              animate={{
                scale: isActive ? 1.03 : 1,
              }}
              transition={MOTION_SPRING}
              className={`inline-flex items-center gap-1.5 rounded-tokenFull border px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors duration-fast ease-expo ${
                isActive
                  ? 'border-transparent bg-accentSolid text-accentFg shadow-tokenCard'
                  : isReached
                    ? 'border-accent/30 bg-accentSoft text-accentText'
                    : 'border-border bg-surfaceRaised text-inkMuted'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isActive
                    ? 'bg-accentFg'
                    : isReached
                      ? 'bg-accent'
                      : 'bg-inkMuted'
                }`}
              />
              {stage}
            </motion.span>
          </div>
        );
      })}
    </div>
  );
}

'use client';

import { motion, MotionConfig, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import type { JourneyStage } from '@innovanta/types';
import { springs } from '@innovanta/ui';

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
      transition={{ ...springs.taut, delay }}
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
      whileTap={{ scale: 0.992 }}
      transition={springs.snappy}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Tactile Bento card wrapper adding subtle -2px hover lift, soft shadow expansion,
 * and reduced-motion guard while exposing CSS group hover for arrow nudges.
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
      whileTap={prefersReduced ? undefined : { scale: 0.994 }}
      transition={prefersReduced ? { duration: 0 } : springs.snappy}
      className={`group rounded-[24px] transition-shadow hover:shadow-[0_12px_28px_rgba(17,19,24,0.08)] ${className}`.trim()}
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
        visible: { transition: { staggerChildren: 0.035 } },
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
        visible: { opacity: 1, y: 0, transition: springs.taut },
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
      transition={springs.taut}
      className={`absolute inset-0 rounded-xl bg-gradient-to-r from-sky-500/12 via-blue-500/10 to-violet-500/12 ring-1 ring-sky-500/25 ${className}`.trim()}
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
          ? 'gap-1 rounded-full bg-[#111318] p-1 text-white shadow-sm'
          : 'w-full flex-wrap justify-center gap-2 rounded-[20px] border border-[#E6E8EC] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(17,19,24,0.03)] sm:justify-between'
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
          <line x1="0" y1="2" x2="400" y2="2" stroke="#E5E7EB" strokeWidth="2" strokeLinecap="round" />
          <motion.line
            x1="0"
            y1="2"
            x2="400"
            y2="2"
            stroke="#111318"
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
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
              transition={springs.snappy}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors ${
                compact
                  ? isActive
                    ? 'bg-[#C8F352] text-[#111318] shadow-sm'
                    : isReached
                      ? 'bg-[#1B1F27] text-white'
                      : 'text-slate-300'
                  : isActive
                    ? 'border border-[#B6E13D] bg-[#C8F352] text-[#111318] shadow-sm'
                    : isReached
                      ? 'border border-[#111318] bg-[#111318] text-white'
                      : 'border border-[#E5E7EB] bg-[#F5F6F8] text-[#4B5563]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  compact
                    ? isActive
                      ? 'bg-[#111318]'
                      : isReached
                        ? 'bg-[#C8F352]'
                        : 'bg-slate-500'
                    : isActive
                      ? 'bg-[#111318]'
                      : isReached
                        ? 'bg-[#C8F352]'
                        : 'bg-slate-400'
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

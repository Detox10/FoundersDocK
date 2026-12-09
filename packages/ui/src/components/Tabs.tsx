'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useRef } from 'react';
import { MOTION_SPRING } from '../motion';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface TabsProps<T extends string = string> {
  tabs: ReadonlyArray<TabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  layoutId: string;
  ariaLabel: string;
  variant?: 'pill' | 'underline';
  className?: string;
}

/**
 * Accessible animated Tabs using Framer Motion shared `layoutId` active indicator,
 * proper WAI-ARIA tablist roles, and Left/Right/Home/End keyboard navigation.
 */
export function Tabs<T extends string>({
  tabs,
  activeId,
  onChange,
  layoutId,
  ariaLabel,
  variant = 'pill',
  className = '',
}: TabsProps<T>) {
  const prefersReduced = useReducedMotion();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(currentIndex: number, key: string) {
    if (tabs.length === 0) return;
    let nextIdx = -1;
    if (key === 'ArrowRight') nextIdx = (currentIndex + 1) % tabs.length;
    else if (key === 'ArrowLeft') nextIdx = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (key === 'Home') nextIdx = 0;
    else if (key === 'End') nextIdx = tabs.length - 1;
    else return;

    const nextTab = tabs[nextIdx];
    if (nextTab) {
      onChange(nextTab.id);
      tabRefs.current[nextIdx]?.focus();
    }
  }

  const containerStyle =
    variant === 'underline'
      ? 'inline-flex w-fit max-w-full flex-wrap items-center gap-1 border-b border-border'
      : 'inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-tokenFull border border-border bg-surfaceRaised p-1';

  return (
    <div role="tablist" aria-label={ariaLabel} className={`${containerStyle} ${className}`.trim()}>
      {tabs.map((tab, idx) => {
        const selected = activeId === tab.id;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(idx, e.key)}
            className={`relative inline-flex min-h-[38px] items-center gap-1.5 px-4 py-1.5 text-xs font-medium transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:ring-offset-bg ${
              variant === 'underline' ? 'rounded-t-tokenMd pb-2.5' : 'rounded-tokenFull'
            } ${
              selected
                ? variant === 'underline'
                  ? 'text-ink'
                  : 'text-accentFg'
                : 'text-inkMuted hover:text-ink'
            }`}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                transition={prefersReduced ? { duration: 0 } : MOTION_SPRING}
                aria-hidden="true"
                className={
                  variant === 'underline'
                    ? 'absolute inset-x-2 bottom-0 h-0.5 rounded-tokenFull bg-accent'
                    : 'shadow-tokenCard absolute inset-0 rounded-tokenFull bg-accentSolid'
                }
              />
            ) : null}
            <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
            {typeof tab.count === 'number' ? (
              <span
                className={`relative z-10 rounded-tokenFull px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  selected && variant === 'pill'
                    ? 'bg-accentFg/20 text-accentFg'
                    : selected
                      ? 'bg-accentSoft text-accentText'
                      : 'bg-surface text-inkMuted'
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

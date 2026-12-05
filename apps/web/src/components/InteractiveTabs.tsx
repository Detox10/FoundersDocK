'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { springs } from '@innovanta/ui';

export interface InteractiveTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface InteractiveTabsProps<T extends string = string> {
  tabs: ReadonlyArray<InteractiveTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  layoutId: string;
  ariaLabel: string;
  className?: string;
}

/**
 * Accessible animated segmented pill tabs using Framer Motion shared layoutId
 * with automatic instant fallback when prefers-reduced-motion is active.
 */
export function InteractiveTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  layoutId,
  ariaLabel,
  className = '',
}: InteractiveTabsProps<T>) {
  const prefersReduced = useReducedMotion();

  function handleKeyDown(currentIndex: number, key: string) {
    if (tabs.length === 0) return;
    let nextIdx = -1;
    if (key === 'ArrowRight') nextIdx = (currentIndex + 1) % tabs.length;
    else if (key === 'ArrowLeft') nextIdx = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (key === 'Home') nextIdx = 0;
    else if (key === 'End') nextIdx = tabs.length - 1;
    const nextTab = nextIdx >= 0 ? tabs[nextIdx] : undefined;
    if (nextTab) {
      onChange(nextTab.id);
    }
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F5F6F8] p-1 ${className}`.trim()}
    >
      {tabs.map((tab, idx) => {
        const selected = activeId === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(idx, e.key)}
            className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111318] focus-visible:ring-offset-1 ${
              selected ? 'text-white' : 'text-[#4B5563] hover:text-[#111318]'
            }`}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                transition={prefersReduced ? { duration: 0 } : springs.taut}
                className="absolute inset-0 rounded-full bg-[#111318] shadow-sm"
                aria-hidden="true"
              />
            ) : null}
            <span className="relative z-10 whitespace-nowrap">{tab.label}</span>
            {typeof tab.count === 'number' ? (
              <span
                className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                  selected
                    ? 'bg-[#C8F352] text-[#111318]'
                    : 'bg-white text-[#4B5563]'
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

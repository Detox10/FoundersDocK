'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CornerDownLeft, Search, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { modalBackdropVariants, modalPanelVariants } from '../motion';

export interface CommandPaletteItem {
  id: string;
  label: string;
  meta?: string;
  group?: string;
  shortcut?: string;
  keywords?: ReadonlyArray<string>;
  icon?: ReactNode;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: ReadonlyArray<CommandPaletteItem>;
  title?: string;
  placeholder?: string;
  emptyLabel?: string;
  query?: string;
  onQueryChange?: (query: string) => void;
  statusText?: string | null;
}

function fuzzyScore(item: CommandPaletteItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const haystack = [item.label, item.meta ?? '', item.group ?? '', ...(item.keywords ?? [])]
    .join(' ')
    .toLowerCase();

  if (haystack.includes(q)) {
    return haystack.startsWith(q) ? 4 : 3;
  }

  let qi = 0;
  for (let i = 0; i < haystack.length && qi < q.length; i += 1) {
    if (haystack[i] === q[qi]) qi += 1;
  }
  return qi === q.length ? 2 : 0;
}

/**
 * Reusable frosted-glass CommandPalette modal with fuzzy search, grouped commands,
 * ArrowUp/ArrowDown/Home/End/Enter/Escape keyboard navigation, and focus restoration.
 */
export function CommandPalette({
  open,
  onClose,
  items,
  title = 'Command Palette',
  placeholder = 'Search pages, actions, and projects...',
  emptyLabel = 'No matching commands.',
  query: controlledQuery,
  onQueryChange,
  statusText,
}: CommandPaletteProps) {
  const prefersReduced = useReducedMotion();
  const [internalQuery, setInternalQuery] = useState('');
  const query = controlledQuery ?? internalQuery;
  const setQuery = useCallback(
    (next: string) => {
      if (controlledQuery === undefined) {
        setInternalQuery(next);
      }
      onQueryChange?.(next);
    },
    [controlledQuery, onQueryChange],
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const listboxId = useId();

  const filtered = useMemo(() => {
    const scored = items
      .map((item) => ({ item, score: fuzzyScore(item, query) }))
      .filter((entry) => entry.score > 0);
    if (query.trim()) {
      scored.sort((a, b) => b.score - a.score);
    }
    return scored.map((entry) => entry.item);
  }, [items, query]);

  const grouped = useMemo(() => {
    const groups: Array<{ group: string; entries: Array<{ item: CommandPaletteItem; index: number }> }> = [];
    const indexMap = new Map<string, number>();

    filtered.forEach((item, index) => {
      const groupName = item.group ?? 'Actions';
      let bucketIdx = indexMap.get(groupName);
      if (bucketIdx === undefined) {
        bucketIdx = groups.length;
        indexMap.set(groupName, bucketIdx);
        groups.push({ group: groupName, entries: [] });
      }
      groups[bucketIdx]?.entries.push({ item, index });
    });

    return groups;
  }, [filtered]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    if (controlledQuery === undefined) {
      setInternalQuery('');
    } else {
      onQueryChange?.('');
    }
    setActiveIndex(0);
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const rafId = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    return () => {
      cancelAnimationFrame(rafId);
      previousFocusRef.current?.focus();
    };
  }, [open, controlledQuery, onQueryChange]);

  const executeItem = useCallback(
    (item: CommandPaletteItem | undefined) => {
      if (!item) return;
      onClose();
      item.onSelect();
    },
    [onClose],
  );

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (filtered.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filtered.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(filtered[activeIndex]);
    }
  };

  const activeItem = filtered[activeIndex];
  const activeOptionId = activeItem ? `${listboxId}-${activeItem.id}` : undefined;

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 pb-8 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onKeyDown={handleKeyDown}
        >
          <motion.div
            variants={prefersReduced ? undefined : modalBackdropVariants}
            initial={prefersReduced ? false : 'hidden'}
            animate="visible"
            exit="exit"
            className="fixed inset-0 bg-[var(--color-surface-overlay)] backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            variants={prefersReduced ? undefined : modalPanelVariants}
            initial={prefersReduced ? false : 'hidden'}
            animate="visible"
            exit="exit"
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-tokenLg border border-border bg-surfaceGlass text-ink shadow-tokenGlass backdrop-blur-xl"
          >
            <h2 id={titleId} className="sr-only">
              {title}
            </h2>

            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-inkMuted" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                role="combobox"
                aria-expanded="true"
                aria-controls={listboxId}
                aria-activedescendant={activeOptionId}
                aria-label={title}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                className="w-full min-w-0 bg-transparent text-sm text-ink placeholder:text-inkMuted focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-tokenMd text-inkMuted transition-colors duration-fast ease-expo hover:bg-surfaceRaised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div id={listboxId} role="listbox" aria-label={title} className="max-h-80 overflow-y-auto p-2">
              {statusText ? (
                <p className="px-2.5 py-1.5 text-xs text-inkMuted">{statusText}</p>
              ) : null}
              {grouped.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-inkMuted">{emptyLabel}</p>
              ) : (
                grouped.map(({ group, entries }) => (
                  <div key={group} className="mb-2 last:mb-0">
                    <div className="px-2.5 py-1 text-[11px] font-medium tracking-wide text-inkMuted uppercase">
                      {group}
                    </div>
                    <div className="space-y-0.5">
                      {entries.map(({ item, index }) => {
                        const isActive = index === activeIndex;
                        return (
                          <button
                            key={item.id}
                            id={`${listboxId}-${item.id}`}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={() => executeItem(item)}
                            className={`flex w-full items-center justify-between gap-3 rounded-tokenMd px-2.5 py-2 text-left text-sm transition-colors duration-fast ease-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                              isActive
                                ? 'bg-accentSoft text-ink'
                                : 'text-inkMuted hover:bg-surfaceRaised hover:text-ink'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              {item.icon ? (
                                <span className="inline-flex shrink-0 text-accentText" aria-hidden="true">
                                  {item.icon}
                                </span>
                              ) : null}
                              <span className="truncate font-medium text-ink">{item.label}</span>
                              {item.meta ? (
                                <span className="truncate text-xs text-inkMuted">{item.meta}</span>
                              ) : null}
                            </span>

                            <span className="flex shrink-0 items-center gap-1.5">
                              {item.shortcut ? (
                                <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-inkMuted">
                                  {item.shortcut}
                                </kbd>
                              ) : null}
                              {isActive ? (
                                <CornerDownLeft className="h-3.5 w-3.5 text-accentText" aria-hidden="true" />
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-border bg-surface/60 px-4 py-2 text-[11px] text-inkMuted">
              <span>Navigate with ↑ ↓ • Select with Enter</span>
              <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-inkMuted">
                Esc
              </kbd>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

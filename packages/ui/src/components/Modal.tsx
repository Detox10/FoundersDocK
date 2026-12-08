'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { modalBackdropVariants, modalPanelVariants } from '../motion';
import { Button } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidthClass?: string;
  panelClassName?: string;
}

/**
 * Accessible Framer Motion dialog Modal with backdrop fade, 8px rise entrance,
 * Escape/backdrop dismissal, and focus restoration on close.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-xl',
  panelClassName = '',
}: ModalProps) {
  const prefersReduced = useReducedMotion();
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const rafId = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (panel && !panel.contains(document.activeElement)) {
        panel.focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-4 pt-16 pb-8 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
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
            ref={panelRef}
            tabIndex={-1}
            variants={prefersReduced ? undefined : modalPanelVariants}
            initial={prefersReduced ? false : 'hidden'}
            animate="visible"
            exit="exit"
            className={`relative z-10 w-full ${maxWidthClass} rounded-tokenLg border border-border bg-surfaceGlass p-5 text-ink shadow-tokenGlass backdrop-blur-xl focus:outline-none ${panelClassName}`.trim()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id={titleId} className="text-sm font-semibold tracking-tight text-ink">
                  {title}
                </h2>
                {description ? (
                  <p id={descId} className="mt-1 text-xs text-inkMuted">
                    {description}
                  </p>
                ) : null}
              </div>
              <Button variant="ghost" size="sm" aria-label={`Close ${title}`} onClick={onClose}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

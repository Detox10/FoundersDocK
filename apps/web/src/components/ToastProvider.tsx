'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { toastSlideVariants } from '@innovanta/ui';

export type ToastTone = 'default' | 'accent' | 'proof' | 'error' | 'obsidian' | 'lime';

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => undefined,
});

export function useToast() {
  return useContext(ToastContext);
}

const TONE_BORDER_CLASSES: Record<ToastTone, string> = {
  default: 'border-border',
  obsidian: 'border-borderStrong',
  accent: 'border-accent/40',
  lime: 'border-proof/40',
  proof: 'border-proof/40',
  error: 'border-danger/45',
};

/**
 * Global Action Toast provider rendering top-sliding frosted glass notifications
 * with AnimatePresence, `aria-live="polite"`, and reduced-motion safety.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const prefersReduced = useReducedMotion();

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tone: ToastTone = input.tone ?? 'default';
      setToasts((prev) => [...prev.slice(-2), { ...input, id, tone }]);
      const timer = setTimeout(() => {
        dismiss(id);
      }, 3500);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        className="pointer-events-none fixed top-4 right-4 z-50 flex w-[min(calc(100vw-2rem),22rem)] flex-col gap-2"
        aria-live="polite"
        aria-atomic="false"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              role="status"
              variants={prefersReduced ? undefined : toastSlideVariants}
              initial={prefersReduced ? false : 'hidden'}
              animate="visible"
              exit="exit"
              className={`pointer-events-auto flex items-start justify-between gap-2.5 rounded-tokenLg border bg-surfaceGlass px-4 py-3 text-ink shadow-tokenGlass backdrop-blur-xl ${TONE_BORDER_CLASSES[toast.tone]}`}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {toast.tone === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-dangerText" aria-hidden="true" />
                ) : toast.tone === 'proof' || toast.tone === 'lime' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-proofText" aria-hidden="true" />
                ) : (
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accentText" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-snug text-ink">{toast.title}</p>
                  {toast.description ? (
                    <p className="mt-0.5 text-[11px] leading-snug text-inkMuted">
                      {toast.description}
                    </p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
                className="inline-flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-tokenFull text-inkMuted transition-colors duration-fast ease-expo hover:bg-surfaceRaised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

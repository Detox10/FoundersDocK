'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { springs } from '@innovanta/ui';

export type ToastTone = 'obsidian' | 'lime' | 'error';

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

/**
 * Lightweight global Action Toast provider rendering crisp obsidian/lime pills
 * on high-value user actions without blocking navigation or mobile dock targets.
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
      const tone: ToastTone = input.tone ?? 'obsidian';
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
        className="pointer-events-none fixed right-4 bottom-24 z-50 flex w-[min(calc(100vw-2rem),22rem)] flex-col gap-2 md:bottom-6"
        aria-live="polite"
        aria-atomic="false"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const toneClass =
              toast.tone === 'lime'
                ? 'border-[#111318]/20 bg-[#C8F352] text-[#111318]'
                : toast.tone === 'error'
                  ? 'border-red-400/40 bg-red-950 text-white'
                  : 'border-[#C8F352]/40 bg-[#111318] text-white';
            return (
              <motion.div
                key={toast.id}
                role="status"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
                transition={prefersReduced ? { duration: 0 } : springs.taut}
                className={`pointer-events-auto flex items-start justify-between gap-2.5 rounded-2xl border px-4 py-3 shadow-[0_14px_34px_rgba(17,19,24,0.22)] ${toneClass}`}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  {toast.tone === 'error' ? (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
                  ) : (
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        toast.tone === 'lime' ? 'text-[#111318]' : 'text-[#C8F352]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-snug">{toast.title}</p>
                    {toast.description ? (
                      <p
                        className={`mt-0.5 text-[11px] leading-snug ${
                          toast.tone === 'lime' ? 'text-[#111318]/80' : 'text-white/75'
                        }`}
                      >
                        {toast.description}
                      </p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismiss(toast.id)}
                  className={`inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-full transition-colors ${
                    toast.tone === 'lime'
                      ? 'text-[#111318]/75 hover:bg-black/10 hover:text-[#111318]'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

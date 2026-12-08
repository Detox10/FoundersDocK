'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

export interface InfoTooltipProps {
  topic: string;
  explanation: string;
  tip?: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  triggerText?: string;
}

export function InfoTooltip({
  topic,
  explanation,
  tip,
  position = 'bottom',
  triggerText,
}: InfoTooltipProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [nudgeX, setNudgeX] = useState(0);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  const open = hovered || focused || pinned;

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeAll = useCallback(() => {
    clearCloseTimer();
    setHovered(false);
    setFocused(false);
    setPinned(false);
  }, [clearCloseTimer]);

  const scheduleUnhover = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setHovered(false);
    }, 150);
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(e: MouseEvent | TouchEvent) {
      const target = e.target as Node | null;
      if (wrapperRef.current && target && !wrapperRef.current.contains(target)) {
        closeAll();
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        closeAll();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closeAll]);

  useLayoutEffect(() => {
    if (!open || !popoverRef.current || typeof window === 'undefined') {
      setNudgeX(0);
      return;
    }
    const rect = popoverRef.current.getBoundingClientRect();
    let shift = 0;
    const margin = 12;
    if (rect.left < margin) {
      shift = margin - rect.left;
    } else if (rect.right > window.innerWidth - margin) {
      shift = window.innerWidth - margin - rect.right;
    }
    if (shift !== 0) {
      setNudgeX((prev) => prev + shift);
    }
  }, [open]);

  const positionClass =
    position === 'top'
      ? 'bottom-full left-1/2 mb-2 -translate-x-1/2'
      : position === 'left'
        ? 'right-full top-1/2 mr-2 -translate-y-1/2'
        : position === 'right'
          ? 'left-full top-1/2 ml-2 -translate-y-1/2'
          : 'top-full left-1/2 mt-2 -translate-x-1/2';

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center align-middle leading-none"
      onMouseEnter={() => {
        clearCloseTimer();
        setHovered(true);
      }}
      onMouseLeave={scheduleUnhover}
    >
      <button
        type="button"
        aria-label={`Learn more about ${topic}`}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearCloseTimer();
          if (pinned) {
            closeAll();
          } else {
            setPinned(true);
          }
        }}
        onFocus={() => {
          clearCloseTimer();
          setFocused(true);
        }}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (!next || !wrapperRef.current?.contains(next)) {
            setFocused(false);
          }
        }}
        className={
          triggerText
            ? 'inline-flex items-center gap-1 rounded-sm border-b border-dotted border-[#525866] text-inherit transition-colors hover:border-[#111318] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111318]'
            : 'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D1D5DB] bg-white text-[11px] font-bold leading-none text-[#111318] transition-colors hover:border-[#111318] hover:bg-[#EBFAC2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111318]'
        }
      >
        {triggerText ? (
          <>
            <span>{triggerText}</span>
            <span
              aria-hidden="true"
              className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#111318]/10 text-[10px] font-bold text-[#111318]"
            >
              ?
            </span>
          </>
        ) : (
          <span aria-hidden="true">?</span>
        )}
      </button>

      {open ? (
        <div
          ref={popoverRef}
          id={tooltipId}
          role="tooltip"
          style={nudgeX !== 0 ? { marginLeft: `${nudgeX}px` } : undefined}
          className={`fdk-tooltip-pop absolute z-50 w-[min(260px,calc(100vw-1.5rem))] rounded-2xl border border-[#C8F352]/45 bg-[#111318]/95 p-3.5 text-left ring-1 ring-[#C8F352]/25 shadow-[0_14px_34px_rgba(17,19,24,0.34)] backdrop-blur-md ${positionClass}`}
        >
          <p className="text-xs font-bold tracking-tight text-white">{topic}</p>
          <p className="mt-1 text-[13px] leading-snug text-zinc-200">{explanation}</p>
          {tip ? (
            <p className="mt-2 border-t border-white/10 pt-1.5 text-xs font-medium text-[#C8F352]">
              {tip}
            </p>
          ) : null}
        </div>
      ) : null}
    </span>
  );
}

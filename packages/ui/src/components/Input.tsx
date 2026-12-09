'use client';

import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailingSlot?: ReactNode;
  containerClassName?: string;
}

/**
 * Token-styled accessible text Input with label, optional slots, hint, and error state.
 */
export function Input({
  id,
  label,
  hint,
  error,
  leadingIcon,
  trailingSlot,
  containerClassName = '',
  className = '',
  'aria-describedby': ariaDescribedBy,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? `fdk-input-${generatedId}`;
  const errorId = error ? `${inputId}-error` : undefined;
  const hintId = !error && hint ? `${inputId}-hint` : undefined;
  const describedBy =
    [ariaDescribedBy, errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`space-y-1.5 ${containerClassName}`.trim()}>
      {label ? (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium tracking-[-0.01em] text-ink"
        >
          {label}
        </label>
      ) : null}

      <div
        className={`flex min-h-[40px] items-center gap-2 rounded-tokenMd border bg-surface px-3 transition-colors duration-fast ease-expo focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-offset-bg ${
          error
            ? 'border-danger focus-within:border-danger focus-within:ring-danger'
            : 'border-border focus-within:border-accent focus-within:ring-accent'
        }`}
      >
        {leadingIcon ? (
          <span className="inline-flex shrink-0 items-center text-inkMuted" aria-hidden="true">
            {leadingIcon}
          </span>
        ) : null}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full min-w-0 bg-transparent py-2 text-sm text-ink placeholder:text-inkMuted focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${className}`.trim()}
          {...props}
        />
        {trailingSlot ? (
          <div className="inline-flex shrink-0 items-center">{trailingSlot}</div>
        ) : null}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-dangerText">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-inkMuted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

/**
 * Token-styled accessible Textarea with label, hint, and validation feedback.
 */
export function Textarea({
  id,
  label,
  hint,
  error,
  containerClassName = '',
  className = '',
  rows = 4,
  'aria-describedby': ariaDescribedBy,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? `fdk-textarea-${generatedId}`;
  const errorId = error ? `${textareaId}-error` : undefined;
  const hintId = !error && hint ? `${textareaId}-hint` : undefined;
  const describedBy =
    [ariaDescribedBy, errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`space-y-1.5 ${containerClassName}`.trim()}>
      {label ? (
        <label
          htmlFor={textareaId}
          className="block text-xs font-medium tracking-[-0.01em] text-ink"
        >
          {label}
        </label>
      ) : null}

      <textarea
        id={textareaId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full rounded-tokenMd border bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-inkMuted transition-colors duration-fast ease-expo focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50 ${
          error
            ? 'border-danger focus:border-danger focus:ring-danger'
            : 'border-border focus:border-accent focus:ring-accent'
        } ${className}`.trim()}
        {...props}
      />

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-dangerText">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-inkMuted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

import type { HTMLAttributes } from 'react';
import { Card } from './Card';

export interface SkeletonBlockProps extends HTMLAttributes<HTMLDivElement> {
  rounded?: 'sm' | 'md' | 'lg' | 'full';
}

const ROUNDED_CLASSES = {
  sm: 'rounded',
  md: 'rounded-tokenMd',
  lg: 'rounded-tokenLg',
  full: 'rounded-tokenFull',
} as const;

/**
 * Token-aware skeleton block with restrained shimmer and reduced-motion safety.
 */
export function SkeletonBlock({
  rounded = 'md',
  className = '',
  ...props
}: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={`fdk-skeleton-shimmer bg-surfaceRaised motion-reduce:animate-none ${ROUNDED_CLASSES[rounded]} ${className}`.trim()}
      {...props}
    />
  );
}

/**
 * 1:1 structural skeleton matching FeedPage idea cards.
 */
export function FeedCardSkeleton() {
  return (
    <Card className="space-y-3" aria-busy="true" aria-label="Loading idea">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <SkeletonBlock rounded="full" className="h-9 w-9 shrink-0" />
          <div className="space-y-1.5">
            <SkeletonBlock className="h-4 w-44 sm:w-64" />
            <SkeletonBlock className="h-3 w-36" />
          </div>
        </div>
        <SkeletonBlock rounded="full" className="h-5 w-16 shrink-0" />
      </div>
      <div className="space-y-2 pt-1">
        <SkeletonBlock className="h-3.5 w-full" />
        <SkeletonBlock className="h-3.5 w-5/6" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex gap-1.5">
          <SkeletonBlock rounded="full" className="h-5 w-14" />
          <SkeletonBlock rounded="full" className="h-5 w-16" />
        </div>
        <SkeletonBlock className="h-8 w-28" />
      </div>
    </Card>
  );
}

/**
 * 1:1 structural skeleton matching Discover / Profile cards.
 */
export function ProfileHeaderSkeleton() {
  return (
    <Card className="flex flex-col justify-between gap-4" aria-busy="true" aria-label="Loading profile">
      <div className="flex items-start gap-3">
        <SkeletonBlock rounded="full" className="h-11 w-11 shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-3.5 w-52 max-w-full" />
          <SkeletonBlock className="h-3 w-24" />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <SkeletonBlock rounded="full" className="h-5 w-14" />
        <SkeletonBlock rounded="full" className="h-5 w-16" />
        <SkeletonBlock rounded="full" className="h-5 w-12" />
      </div>
      <SkeletonBlock className="h-8 w-full" />
    </Card>
  );
}

/**
 * 1:1 structural skeleton matching Network connection / list rows.
 */
export function TableRowSkeleton() {
  return (
    <Card className="flex items-center justify-between gap-3 overflow-hidden py-4" aria-busy="true" aria-label="Loading row">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <SkeletonBlock rounded="full" className="h-9 w-9 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <SkeletonBlock className="h-4 w-28 max-w-full sm:w-36" />
          <SkeletonBlock className="h-3 w-20 max-w-full sm:w-28" />
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <SkeletonBlock className="h-8 w-14 sm:w-16" />
        <SkeletonBlock className="hidden h-8 w-16 sm:block" />
      </div>
    </Card>
  );
}

/**
 * 1:1 structural skeleton matching Workspace project cards.
 */
export function WorkspaceCardSkeleton() {
  return (
    <Card className="space-y-3" aria-busy="true" aria-label="Loading workspace project">
      <div className="flex items-center justify-between gap-2">
        <SkeletonBlock className="h-4 w-40" />
        <SkeletonBlock rounded="full" className="h-5 w-14" />
      </div>
      <SkeletonBlock className="h-3.5 w-full" />
      <SkeletonBlock className="h-3.5 w-4/5" />
      <div className="flex items-center justify-between pt-1">
        <SkeletonBlock className="h-3 w-24" />
        <SkeletonBlock className="h-8 w-24" />
      </div>
    </Card>
  );
}

import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from './Button';

export interface LoadMoreBarProps {
  nextCursor: string | null | undefined;
  loadingMore: boolean;
  itemCount: number;
  onLoadMore: () => void;
  label?: string;
  endLabel?: string;
  skeleton?: ReactNode;
}

/**
 * Accessible cursor-pagination footer with appending skeleton support and
 * deterministic end-of-list state.
 */
export function LoadMoreBar({
  nextCursor,
  loadingMore,
  itemCount,
  onLoadMore,
  label = 'Load more',
  endLabel = 'All items loaded',
  skeleton,
}: LoadMoreBarProps) {
  if (itemCount === 0 && !loadingMore) return null;

  return (
    <div className="space-y-3 pt-2">
      {loadingMore && skeleton ? skeleton : null}
      <div className="flex items-center justify-center">
        {nextCursor ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadMore}
            disabled={loadingMore}
            aria-busy={loadingMore}
          >
            {loadingMore ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>Loading...</span>
              </>
            ) : (
              label
            )}
          </Button>
        ) : (
          <p className="text-xs font-medium text-slate-400">{endLabel}</p>
        )}
      </div>
    </div>
  );
}

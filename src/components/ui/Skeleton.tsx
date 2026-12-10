interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer rounded-lg ${className}`}
    />
  );
}

export function StatSkeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`glass-panel rounded-2xl p-5 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-9 w-9 rounded-xl" />
      </div>
      <Skeleton className="mt-4 h-7 w-28 rounded-lg" />
      <Skeleton className="mt-2.5 h-3 w-36 rounded-md" />
    </div>
  );
}

export function CardSkeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`glass-panel rounded-2xl p-5 sm:p-6 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-28 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="mt-4 h-5 w-3/4 rounded-lg" />
      <Skeleton className="mt-2.5 h-3.5 w-full rounded-md" />
      <Skeleton className="mt-1.5 h-3.5 w-2/3 rounded-md" />
      <div className="mt-5 flex items-center justify-between border-t border-slate-200/60 pt-4">
        <Skeleton className="h-5 w-20 rounded-md" />
        <Skeleton className="h-8 w-24 rounded-xl" />
      </div>
    </div>
  );
}

interface TableRowSkeletonProps {
  columns?: number;
  className?: string;
}

export function TableRowSkeleton({
  columns = 5,
  className = '',
}: TableRowSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-between gap-4 border-b border-slate-200/60 px-4 py-3.5 ${className}`}
    >
      {Array.from({ length: columns }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={`h-4 rounded-md ${
            idx === 0
              ? 'w-24'
              : idx === columns - 1
                ? 'w-20'
                : 'flex-1 max-w-[140px]'
          }`}
        />
      ))}
    </div>
  );
}

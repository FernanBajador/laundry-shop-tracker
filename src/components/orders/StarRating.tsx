import { Star } from 'lucide-react';

export const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

interface StarRatingDisplayProps {
  rating: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
};

export function StarRatingDisplay({
  rating,
  size = 'md',
  className = '',
}: StarRatingDisplayProps) {
  const clamped = Math.max(0, Math.min(5, Number(rating) || 0));
  const sizeClass = SIZE_CLASSES[size];

  return (
    <span
      className={`inline-flex items-center gap-0.5 ${className}`}
      role="img"
      aria-label={`${Number.isInteger(clamped) ? clamped : clamped.toFixed(2)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((starIndex) => {
        const fillFraction = Math.max(0, Math.min(1, clamped - (starIndex - 1)));

        if (fillFraction >= 1) {
          return (
            <Star
              key={starIndex}
              className={`${sizeClass} shrink-0 fill-amber-400 text-amber-400`}
              aria-hidden="true"
            />
          );
        }

        if (fillFraction <= 0) {
          return (
            <Star
              key={starIndex}
              className={`${sizeClass} shrink-0 text-slate-300`}
              aria-hidden="true"
            />
          );
        }

        return (
          <span
            key={starIndex}
            className={`relative inline-block shrink-0 ${sizeClass}`}
            aria-hidden="true"
          >
            <Star className={`${sizeClass} text-slate-300`} />
            <span
              className="absolute inset-0 overflow-hidden"
              style={{ width: `${Math.round(fillFraction * 100)}%` }}
            >
              <Star className={`${sizeClass} fill-amber-400 text-amber-400`} />
            </span>
          </span>
        );
      })}
    </span>
  );
}

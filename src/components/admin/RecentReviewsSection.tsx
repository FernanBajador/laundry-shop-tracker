import { Link } from 'react-router-dom';
import { ArrowUpRight, MessageSquareText, Star } from 'lucide-react';
import { formatDateTime } from '../../utils/orders';
import { RATING_LABELS, StarRatingDisplay } from '../orders/StarRating';
import { CardSkeleton } from '../ui/Skeleton';

export interface RecentCustomerReview {
  id: string;
  order_id: string;
  trackingCode: string;
  customerName: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

interface RecentReviewsSectionProps {
  averageRating: number;
  totalReviewCount: number;
  reviews: RecentCustomerReview[];
  loading: boolean;
}

export default function RecentReviewsSection({
  averageRating,
  totalReviewCount,
  reviews,
  loading,
}: RecentReviewsSectionProps) {
  const hasReviews = totalReviewCount > 0;

  return (
    <section
      aria-label="Recent Customer Reviews"
      className="glass-panel mt-6 min-w-0 rounded-3xl p-5 sm:p-6"
    >
      {/* Header + Shop Rating Summary */}
      <div className="flex flex-col gap-4 border-b border-slate-200/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-500">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
              Recent Customer Reviews
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6E73]">
              Latest verified feedback from completed laundry orders
            </p>
          </div>
        </div>

        {/* Average Star Rating & Total Review Count Summary */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <StarRatingDisplay
              rating={hasReviews ? averageRating : 0}
              size="md"
            />
            <span className="font-sans text-base font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
              {hasReviews ? averageRating.toFixed(2) : '—'}
            </span>
            <span className="font-sans text-xs font-medium text-[#6E6E73] tabular-nums">
              / 5
            </span>
          </div>

          <span
            aria-hidden="true"
            className="hidden h-4 w-px bg-amber-200 sm:inline-block"
          />

          <span className="inline-flex items-center rounded-full bg-white/90 px-2.5 py-0.5 font-sans text-xs font-bold text-amber-800 tabular-nums ring-1 ring-inset ring-amber-300/70">
            {totalReviewCount}{' '}
            {totalReviewCount === 1 ? 'review' : 'reviews'}
          </span>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <CardSkeleton className="rounded-2xl" />
          <CardSkeleton className="rounded-2xl" />
        </div>
      ) : reviews.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300/80 bg-white/55 px-4 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200/70 text-[#6E6E73]">
            <MessageSquareText className="h-5 w-5" />
          </div>
          <p className="font-display mt-3 text-sm font-bold text-[#1D1D1F]">
            No customer reviews yet.
          </p>
          <p className="mt-1 text-xs text-[#6E6E73]">
            Customer ratings and comments will appear here once completed orders
            are reviewed.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {reviews.map((review) => {
            const ratingLabel = RATING_LABELS[review.rating] ?? '';

            return (
              <article
                key={review.id}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/75 bg-white/75 p-4 transition hover:border-slate-300/85 hover:bg-white sm:p-5"
              >
                <div className="min-w-0">
                  {/* Top Row: Order Code & Star Rating */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/orders/${review.order_id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#1D1D1F] shadow-2xs transition hover:border-[#007AFF]/35 hover:text-[#007AFF] active:scale-[0.97]"
                    >
                      {review.trackingCode}
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <StarRatingDisplay rating={review.rating} size="sm" />
                      <span className="font-sans text-xs font-bold text-[#1D1D1F] tabular-nums">
                        {review.rating}/5
                      </span>
                      {ratingLabel && (
                        <span className="hidden rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20 sm:inline-flex">
                          {ratingLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Customer Name */}
                  <p className="mt-3 truncate text-sm font-bold text-[#1D1D1F]">
                    {review.customerName}
                  </p>

                  {/* Comment */}
                  {review.comment?.trim() ? (
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#3A3A3C] sm:text-sm">
                      &ldquo;{review.comment.trim()}&rdquo;
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs italic text-[#6E6E73]">
                      No written comment provided.
                    </p>
                  )}
                </div>

                {/* Footer: Timestamp & Order Link */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-[11px] text-[#6E6E73]">
                  <time dateTime={review.created_at} className="font-sans tabular-nums">
                    {formatDateTime(review.created_at)}
                  </time>
                  <Link
                    to={`/orders/${review.order_id}`}
                    className="font-semibold text-[#007AFF] transition hover:text-[#0066D6] active:scale-[0.97]"
                  >
                    View order &rarr;
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

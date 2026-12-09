import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  Send,
  Star,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Order, OrderReview } from '../../types/database';
import { formatDateTime } from '../../utils/orders';
import { RATING_LABELS, StarRatingDisplay } from './StarRating';

interface OrderReviewCardProps {
  order: Order;
  review: OrderReview | null;
  currentUserId: string | null;
  isAdmin: boolean;
  customerName: string | null;
  onReviewSubmitted: (review: OrderReview) => void;
}

const MAX_COMMENT_LENGTH = 1000;

export default function OrderReviewCard({
  order,
  review,
  currentUserId,
  isAdmin,
  customerName,
  onReviewSubmitted,
}: OrderReviewCardProps) {
  const [selectedRating, setSelectedRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  // Reset local form state if navigating between different orders
  useEffect(() => {
    setSelectedRating(0);
    setHoveredRating(0);
    setComment('');
    setValidationError(null);
    setSubmitError(null);
    setJustSubmitted(false);
  }, [order.id]);

  const isCompleted = order.status === 'completed';
  const isOwningCustomer =
    !isAdmin && currentUserId !== null && currentUserId === order.customer_id;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    if (!currentUserId || !isOwningCustomer || !isCompleted) {
      setSubmitError('Only the customer who owns this completed order can submit a review.');
      return;
    }

    if (!Number.isInteger(selectedRating) || selectedRating < 1 || selectedRating > 5) {
      setValidationError('Please select a star rating from 1 to 5 before submitting.');
      return;
    }

    const trimmedComment = comment.trim();
    setSubmitting(true);

    const { data, error } = await supabase
      .from('order_reviews')
      .insert({
        order_id: order.id,
        customer_id: currentUserId,
        rating: selectedRating,
        comment: trimmedComment.length > 0 ? trimmedComment : null,
      })
      .select('id, order_id, customer_id, rating, comment, created_at')
      .single();

    if (error) {
      // Handle UNIQUE(order_id) conflict gracefully if already submitted in another tab
      if (error.code === '23505') {
        const existingRes = await supabase
          .from('order_reviews')
          .select('id, order_id, customer_id, rating, comment, created_at')
          .eq('order_id', order.id)
          .maybeSingle();

        setSubmitting(false);
        if (existingRes.data) {
          onReviewSubmitted(existingRes.data);
          return;
        }
        setSubmitError('A review has already been submitted for this order.');
        return;
      }

      setSubmitting(false);
      setSubmitError(`Unable to submit review: ${error.message}`);
      return;
    }

    setSubmitting(false);
    setJustSubmitted(true);
    onReviewSubmitted(data);
  };

  // ---------------------------------------------------------------------------
  // Case 1: Review already exists -> Read-only display (Customer & Admin)
  // ---------------------------------------------------------------------------
  if (review) {
    const ratingLabel = RATING_LABELS[review.rating] ?? '';

    return (
      <section
        aria-label={isAdmin ? 'Customer Review' : 'Your Order Review'}
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 print:hidden"
      >
        {justSubmitted && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Thank you for your feedback! Your review has been submitted.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                {isAdmin ? 'Customer Review' : 'Your Order Review'}
              </h2>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? customerName
                    ? `Feedback submitted by ${customerName}`
                    : 'Verified customer feedback for this order'
                  : 'Submitted feedback for this completed laundry order'}
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Reviewed
          </span>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <StarRatingDisplay rating={review.rating} size="lg" />
              <span className="font-mono text-sm font-bold text-slate-900">
                {review.rating} / 5
              </span>
              {ratingLabel && (
                <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                  {ratingLabel}
                </span>
              )}
            </div>

            <time
              dateTime={review.created_at}
              className="text-xs font-medium text-slate-500"
            >
              Submitted {formatDateTime(review.created_at)}
            </time>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <MessageSquareText className="h-3.5 w-3.5 text-slate-400" />
              Comment
            </div>
            {review.comment?.trim() ? (
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                {review.comment.trim()}
              </p>
            ) : (
              <p className="mt-2 text-sm italic text-slate-400">
                No written comment provided.
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  // ---------------------------------------------------------------------------
  // Case 2: No review yet + Owning Customer + Completed order -> Review Form
  // ---------------------------------------------------------------------------
  if (isOwningCustomer && isCompleted) {
    const activeStars = hoveredRating || selectedRating;
    const activeLabel = activeStars > 0 ? RATING_LABELS[activeStars] : null;

    return (
      <section
        aria-label="Rate Your Laundry Experience"
        className="mt-6 rounded-2xl border border-amber-200/80 bg-white p-5 shadow-xs sm:p-6 print:hidden"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              Rate Your Laundry Experience
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              Your order is complete! Let us know how our garment care and
              service went.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* Star Rating Selector */}
            <div className="min-w-0 lg:col-span-5">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                Overall Rating <span className="text-rose-500">*</span>
              </label>

              <div
                role="group"
                aria-label="Select a star rating from 1 to 5"
                onMouseLeave={() => setHoveredRating(0)}
                className="mt-2.5 flex flex-wrap items-center gap-1.5"
              >
                {[1, 2, 3, 4, 5].map((starValue) => {
                  const isActive = starValue <= activeStars;
                  const isSelected = starValue === selectedRating;

                  return (
                    <button
                      key={starValue}
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setSelectedRating(starValue);
                        setValidationError(null);
                        setSubmitError(null);
                      }}
                      onMouseEnter={() => setHoveredRating(starValue)}
                      onFocus={() => setHoveredRating(starValue)}
                      onBlur={() => setHoveredRating(0)}
                      aria-label={`Rate ${starValue} out of 5 stars (${RATING_LABELS[starValue]})`}
                      aria-pressed={isSelected}
                      className={`flex h-11 w-11 items-center justify-center rounded-xl border transition focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${
                        isActive
                          ? 'border-amber-300 bg-amber-50 text-amber-500 shadow-2xs'
                          : 'border-slate-200 bg-slate-50/70 text-slate-300 hover:border-amber-200 hover:bg-amber-50/50 hover:text-amber-400'
                      }`}
                    >
                      <Star
                        className={`h-6 w-6 transition-transform ${
                          isActive
                            ? 'scale-105 fill-amber-400 text-amber-400'
                            : 'text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 min-h-5">
                {activeLabel ? (
                  <p className="text-xs font-semibold text-amber-700">
                    {activeStars} / 5 &middot; {activeLabel}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Tap a star from 1 (Poor) to 5 (Excellent).
                  </p>
                )}
              </div>

              {validationError && (
                <p
                  role="alert"
                  className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-rose-600"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{validationError}</span>
                </p>
              )}
            </div>

            {/* Optional Comment & Submit Button */}
            <div className="min-w-0 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="order-review-comment"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-600"
                >
                  Your Feedback{' '}
                  <span className="font-normal normal-case text-slate-400">
                    (optional)
                  </span>
                </label>
                <span className="font-mono text-[11px] text-slate-400">
                  {comment.length}/{MAX_COMMENT_LENGTH}
                </span>
              </div>

              <textarea
                id="order-review-comment"
                rows={3}
                maxLength={MAX_COMMENT_LENGTH}
                disabled={submitting}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share what you liked about the wash quality, folding, or rider service..."
                className="mt-2 block w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:cursor-not-allowed disabled:opacity-60"
              />

              {submitError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500">
                  Reviews can be submitted once per completed order.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting Review...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Submit Review
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      </section>
    );
  }

  // ---------------------------------------------------------------------------
  // Case 3: Admin viewing a completed order with no customer review yet
  // ---------------------------------------------------------------------------
  if (isAdmin && isCompleted) {
    return (
      <section
        aria-label="Customer Review"
        className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white/80 p-5 print:hidden"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
            <Star className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-800">
              Customer Review
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              No review has been submitted by the customer for this completed
              order yet.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // Do not show review UI while order is in progress or cancelled
  return null;
}

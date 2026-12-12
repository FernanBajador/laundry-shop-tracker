import { useEffect, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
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
import { SPRING_SNAPPY } from '../../utils/motion';
import { formatDateTime } from '../../utils/orders';
import { useToast } from '../ui/ToastProvider';
import { RATING_LABELS, StarRatingDisplay } from './StarRating';

interface OrderReviewCardProps {
  order: Order;
  review: OrderReview | null;
  currentUserId: string | null;
  isAdmin: boolean;
  isGuest?: boolean;
  onGuestAction?: (actionLabel: string) => void;
  customerName: string | null;
  onReviewSubmitted: (review: OrderReview) => void;
}

const MAX_COMMENT_LENGTH = 1000;

export default function OrderReviewCard({
  order,
  review,
  currentUserId,
  isAdmin,
  isGuest = false,
  onGuestAction,
  customerName,
  onReviewSubmitted,
}: OrderReviewCardProps) {
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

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
    !isAdmin &&
    (Boolean(isGuest) ||
      (currentUserId !== null && currentUserId === order.customer_id));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);
    setSubmitError(null);

    if (isGuest) {
      onGuestAction?.('Submit Order Rating');
      return;
    }

    if (!currentUserId || !isOwningCustomer || !isCompleted) {
      const msg =
        'Only the customer who owns this completed order can submit a review.';
      setSubmitError(msg);
      toast.error('Cannot Submit Review', msg);
      return;
    }

    if (
      !Number.isInteger(selectedRating) ||
      selectedRating < 1 ||
      selectedRating > 5
    ) {
      setValidationError(
        'Please select a star rating from 1 to 5 before submitting.',
      );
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
          toast.info(
            'Review Already Submitted',
            'Loaded your existing feedback for this order.',
          );
          onReviewSubmitted(existingRes.data);
          return;
        }
        const conflictMsg =
          'A review has already been submitted for this order.';
        setSubmitError(conflictMsg);
        toast.error('Review Already Exists', conflictMsg);
        return;
      }

      setSubmitting(false);
      const errMsg = `Unable to submit review: ${error.message}`;
      setSubmitError(errMsg);
      toast.error('Review Submission Failed', error.message);
      return;
    }

    setSubmitting(false);
    setJustSubmitted(true);
    toast.success(
      'Review Submitted',
      'Thank you for rating your FreshPress laundry experience!',
    );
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
        className="glass-panel rounded-[24px] p-5 sm:p-6 lg:p-7 print:hidden"
      >
        {justSubmitted && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200/90 bg-emerald-50/85 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              Thank you for your feedback! Your review has been recorded.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/70 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-500 ring-1 ring-amber-500/20">
              <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                {isAdmin ? 'Customer Review' : 'Your Order Review'}
              </h2>
              <p className="text-xs text-[#6E6E73]">
                {isAdmin
                  ? customerName
                    ? `Feedback submitted by ${customerName}`
                    : 'Verified customer feedback for this order'
                  : 'Submitted feedback for this completed laundry order'}
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Reviewed
          </span>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <StarRatingDisplay rating={review.rating} size="lg" />
              <span className="font-mono text-sm font-bold text-[#1D1D1F]">
                {review.rating} / 5
              </span>
              {ratingLabel && (
                <span className="inline-flex rounded-full bg-amber-500/12 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                  {ratingLabel}
                </span>
              )}
            </div>

            <time
              dateTime={review.created_at}
              className="font-mono text-[11px] font-medium text-[#6E6E73]"
            >
              Submitted {formatDateTime(review.created_at)}
            </time>
          </div>

          <div className="rounded-2xl border border-slate-200/75 bg-white/75 p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
              <MessageSquareText className="h-3.5 w-3.5 text-[#0071E3]" />
              Comment
            </div>
            {review.comment?.trim() ? (
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#3A3A3C]">
                {review.comment.trim()}
              </p>
            ) : (
              <p className="mt-2 text-sm italic text-[#6E6E73]">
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
        className="glass-panel rounded-[24px] border-amber-200/80 p-5 sm:p-6 lg:p-7 print:hidden"
      >
        <div className="flex items-start gap-3 border-b border-slate-200/70 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-500 ring-1 ring-amber-500/20">
            <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg">
              Rate Your Laundry Experience
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#3A3A3C] sm:text-sm">
              Your order is complete! Share how our garment care and delivery
              went.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-start">
            {/* Star Rating Selector */}
            <div className="min-w-0 md:col-span-5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#3A3A3C]">
                Overall Rating <span className="text-rose-500">*</span>
              </label>

              <div
                role="group"
                aria-label="Select a star rating from 1 to 5"
                onMouseLeave={() => setHoveredRating(0)}
                className="mt-2.5 flex flex-wrap items-center gap-2"
              >
                {[1, 2, 3, 4, 5].map((starValue) => {
                  const isActive = starValue <= activeStars;
                  const isSelected = starValue === selectedRating;

                  return (
                    <motion.button
                      key={starValue}
                      type="button"
                      disabled={submitting}
                      whileHover={
                        prefersReducedMotion || submitting
                          ? undefined
                          : { scale: 1.12, y: -2 }
                      }
                      whileTap={
                        prefersReducedMotion || submitting
                          ? undefined
                          : { scale: 0.9 }
                      }
                      transition={SPRING_SNAPPY}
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
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition-colors focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30 focus:border-[#0071E3] disabled:cursor-not-allowed disabled:opacity-60 ${
                        isActive
                          ? 'border-amber-300/90 bg-amber-50/90 text-amber-500 shadow-[0_6px_16px_rgba(245,158,11,0.16)]'
                          : 'border-slate-200/85 bg-white/80 text-slate-300 hover:border-amber-200 hover:bg-amber-50/50 hover:text-amber-400'
                      }`}
                    >
                      <Star
                        className={`h-5 w-5 transition-colors ${
                          isActive
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                    </motion.button>
                  );
                })}
              </div>

              <div className="mt-2.5 min-h-5">
                {activeLabel ? (
                  <p className="font-mono text-xs font-semibold text-amber-700">
                    {activeStars} / 5 &middot;{' '}
                    <span className="font-sans">{activeLabel}</span>
                  </p>
                ) : (
                  <p className="text-xs text-[#6E6E73]">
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
            <div className="min-w-0 md:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="order-review-comment"
                  className="block text-xs font-bold uppercase tracking-wider text-[#3A3A3C]"
                >
                  Your Feedback{' '}
                  <span className="font-normal normal-case text-[#6E6E73]">
                    (optional)
                  </span>
                </label>
                <span className="font-mono text-[11px] text-[#6E6E73]">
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
                className="mt-2 block w-full resize-y rounded-2xl border border-slate-200/90 bg-white/85 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30 disabled:cursor-not-allowed disabled:opacity-60"
              />

              {submitError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-200/90 bg-rose-50/85 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[#6E6E73]">
                  Reviews can be submitted once per completed order.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-apple-blue inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0071E3]/40 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting...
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
        className="glass-panel rounded-[24px] border-dashed border-slate-300/80 p-5 sm:p-6 print:hidden"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900/[0.05] text-[#6E6E73]">
            <Star className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-[#1D1D1F]">
              Customer Review
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">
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

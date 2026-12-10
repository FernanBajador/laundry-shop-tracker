import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  Droplets,
  LayoutDashboard,
  Plus,
  Scale,
  Shirt,
  Smartphone,
  Star,
  Truck,
  Wallet,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import InteractiveWasherHero from '../components/landing/InteractiveWasherHero';
import LandingRatesSection from '../components/landing/LandingRatesSection';
import WhyFreshPressSection from '../components/landing/WhyFreshPressSection';
import LandingFaqSection from '../components/landing/LandingFaqSection';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';
import { FADE_UP_ITEM, STAGGER_CONTAINER } from '../utils/motion';

const TRUST_BADGES = [
  { label: 'GCash', icon: Smartphone },
  { label: 'COD (Cash on Delivery)', icon: Wallet },
] as const;

const TRUST_RIBBON_HIGHLIGHTS = [
  { label: 'Per-Kg Shop Scale Pricing', icon: Scale },
  { label: '6-Stage Live Tracking', icon: Activity },
  { label: 'Doorstep Pick-Up & Delivery', icon: Truck },
  { label: 'GCash & COD Accepted', icon: Wallet },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Book Online',
    description:
      'Choose per-kg wash, express, or bulky services, enter your estimated weight, and select your preferred pick-up schedule.',
    icon: CalendarCheck,
  },
  {
    number: '02',
    title: 'Rider Pick-Up & Shop Weigh-In',
    description:
      'Our rider collects from your saved address and our shop verifies the exact load on our calibrated scale with instant updates.',
    icon: Truck,
  },
  {
    number: '03',
    title: 'Live 6-Stage Tracking',
    description:
      'Track Picked Up, Washing, Drying, Folding, and Out for Delivery in real time with timestamped facility audit logs.',
    icon: Droplets,
  },
  {
    number: '04',
    title: 'Doorstep Delivery & Confirmation',
    description:
      'Receive crisp, folded garments at your door with a digital claim stub and two-way delivery confirmation.',
    icon: ClipboardCheck,
  },
] as const;

interface CustomerTestimonial {
  id: string;
  rating: number;
  quote: string;
  author: string;
  roleOrArea: string;
  serviceTag: string;
}

const FALLBACK_TESTIMONIALS: readonly CustomerTestimonial[] = [
  {
    id: 'fallback-1',
    rating: 5,
    quote:
      'Our rider arrived right on the 9:00 AM slot, and I watched every stage move from Washing to Folding on my phone. Clothes came back crisp, neatly packed, and smelled fresh.',
    author: 'Camille Mendoza',
    roleOrArea: 'Brgy. Kapitolyo • Verified Customer',
    serviceTag: 'Wash & Fold • Pick-Up & Delivery',
  },
  {
    id: 'fallback-2',
    rating: 5,
    quote:
      'Combining per-kg weekly laundry with two dry-cleaned blazers in one booking with clear PHP pricing saved me so much guesswork. Paying via GCash on delivery was seamless.',
    author: 'Marco Villanueva',
    roleOrArea: 'Makati CBD • Weekly Subscriber',
    serviceTag: 'Dry Cleaning • Same-Day Express',
  },
  {
    id: 'fallback-3',
    rating: 5,
    quote:
      'Even our heavy king-size comforter and bedsheet bundles came back spotless and folded with a clear digital claim stub. Easily the most organized laundry tracker in town.',
    author: 'Patricia Soriano',
    roleOrArea: 'Brgy. San Antonio • Household Member',
    serviceTag: 'Bulky Items • Pick-Up & Delivery',
  },
];

export default function LandingPage() {
  const { user, profile, loading } = useAuth();
  const { theme } = useTheme();
  const [testimonials, setTestimonials] = useState<
    readonly CustomerTestimonial[]
  >(FALLBACK_TESTIMONIALS);

  const isLoggedIn = !loading && Boolean(user);
  const isAdmin = profile?.role === 'admin';
  const dashboardRoute = isAdmin ? '/admin' : '/customer';
  const ratesBookRoute = isLoggedIn
    ? isAdmin
      ? '/admin/services'
      : '/customer/book'
    : '/login';
  const bottomCtaRoute = isLoggedIn
    ? isAdmin
      ? '/admin/orders'
      : '/customer/book'
    : '/register';

  // Fetch live top-rated reviews only when the authenticated user has admin read access
  // (order_reviews RLS is authenticated-only, avoiding 401/403 console errors for public visitors)
  useEffect(() => {
    if (!isAdmin) {
      setTestimonials(FALLBACK_TESTIMONIALS);
      return;
    }

    let cancelled = false;
    const loadAdminReviews = async () => {
      const { data, error } = await supabase
        .from('order_reviews')
        .select(
          `
          id,
          rating,
          comment,
          profiles:customer_id ( full_name ),
          orders:order_id ( service_mode )
        `,
        )
        .gte('rating', 4)
        .not('comment', 'is', null)
        .order('created_at', { ascending: false })
        .limit(3);

      if (cancelled || error || !data) return;

      const liveItems: CustomerTestimonial[] = data
        .filter((row) => Boolean(row.comment?.trim()))
        .map((row) => {
          const profileRel = row.profiles as unknown as
            | { full_name: string }
            | Array<{ full_name: string }>
            | null;
          const profileObj = Array.isArray(profileRel)
            ? profileRel[0]
            : profileRel;

          const orderRel = row.orders as unknown as
            | { service_mode: 'pickup_delivery' | 'walk_in' }
            | Array<{ service_mode: 'pickup_delivery' | 'walk_in' }>
            | null;
          const orderObj = Array.isArray(orderRel) ? orderRel[0] : orderRel;

          return {
            id: row.id,
            rating: Math.max(1, Math.min(5, Number(row.rating) || 5)),
            quote: row.comment?.trim() ?? '',
            author: profileObj?.full_name ?? 'FreshPress Customer',
            roleOrArea: 'Verified FreshPress Customer',
            serviceTag:
              orderObj?.service_mode === 'walk_in'
                ? 'Laundry Care • Walk-In Drop-Off'
                : 'Wash & Fold • Pick-Up & Delivery',
          };
        });

      if (liveItems.length >= 3) {
        setTestimonials(liveItems);
      }
    };

    void loadAdminReviews();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-[#1D1D1F]">
      {/* ====================================================================
          FULL-VIEWPORT HERO + ANCHORED HORIZONTAL TRUST RIBBON
      ==================================================================== */}
      <section className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-transparent">
        {/* Subtle Studio Ambient Glow Behind Right Hero Stage (Glass & Dark only; hidden in Light Mode) */}
        {theme !== 'light' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                theme === 'dark'
                  ? 'radial-gradient(circle at 70% 52%, rgba(10, 132, 255, 0.08), rgba(99, 102, 241, 0.05) 38%, transparent 68%)'
                  : 'radial-gradient(circle at 70% 52%, rgba(99, 102, 241, 0.06), rgba(0, 122, 255, 0.06) 38%, transparent 68%)',
            }}
          />
        )}

        {/* Wide Floating Frosted-Glass Navbar */}
        <Navbar />

        {/* Wide Hero 12-Column Grid */}
        <div className="relative mx-auto grid w-[calc(100%-32px)] max-w-[1600px] flex-1 grid-cols-1 items-center gap-6 px-2 py-6 lg:w-[92%] lg:grid-cols-12 lg:gap-8 lg:px-4 lg:py-4">
          {/* Left Hero Column */}
          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            animate="visible"
            className="flex min-w-0 max-w-2xl flex-col items-start justify-center pl-0 lg:col-span-6 lg:pl-10 xl:pl-16"
          >
            {/* Top Status Badge */}
            <motion.div variants={FADE_UP_ITEM}>
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13.5px] font-medium text-[#1D1D1F] sm:text-[14px]">
                <Shirt className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                <span>Door-to-Door Pick-Up &bull; Wash, Dry &amp; Fold</span>
              </span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              variants={FADE_UP_ITEM}
              className="font-display mt-6 max-w-2xl text-balance text-[40px] leading-[1.08] font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-[50px] lg:text-[52px] xl:text-[60px]"
            >
              Fresh Clothes,{' '}
              <span className="bg-gradient-to-r from-[#1A8BFF] to-[#007AFF] bg-clip-text text-transparent dark:from-[#389BFF] dark:to-[#0A84FF]">
                Picked Up &amp; Delivered
              </span>{' '}
              &mdash; Tracked&nbsp;Live.
            </motion.h1>

            {/* Subheadline */}
            <motion.p
              variants={FADE_UP_ITEM}
              className="mt-6 max-w-2xl text-[16.5px] leading-[1.6] font-normal text-[#2C2C2E] xl:text-[18.5px]"
            >
              Book a doorstep pick-up in seconds. We weigh on our shop scale,
              wash, dry, and fold your garments, and return them fresh to your
              door &mdash; all tracked live in real time.
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              variants={FADE_UP_ITEM}
              className="mt-8 flex flex-wrap items-center gap-4"
            >
              {isLoggedIn ? (
                <>
                  <Link
                    to={dashboardRoute}
                    className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold active:scale-[0.97]"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    <span>Go to Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to={isAdmin ? '/admin/orders' : '/customer/book'}
                    className="glass-pill inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                  >
                    <span>
                      {isAdmin ? 'Open Order Queue' : 'Book Laundry'}
                    </span>
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold active:scale-[0.97]"
                  >
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/register"
                    className="glass-pill inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                  >
                    <Plus className="h-4 w-4 text-[#1D1D1F]" />
                    <span>Create Account</span>
                  </Link>
                </>
              )}
            </motion.div>

            {/* Trust Badges (ONLY GCash & COD on one clean row) */}
            <motion.div
              variants={FADE_UP_ITEM}
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              {TRUST_BADGES.map((badge) => {
                const Icon = badge.icon;
                return (
                  <span
                    key={badge.label}
                    className="glass-pill inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#1D1D1F]"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-[#007AFF]" />
                    <span>{badge.label}</span>
                  </span>
                );
              })}
            </motion.div>
          </motion.div>

          {/* Right Hero Column: Clean Transparent 3D FreshPress Laundry Basket Artwork */}
          <div className="relative flex w-full min-w-0 items-center justify-center lg:col-span-6 lg:justify-start">
            <InteractiveWasherHero />
          </div>
        </div>

        {/* 1. Horizontal Trust Ribbon (Anchoring the First Viewport) */}
        <div
          aria-label="Service highlights"
          className="relative z-10 w-full border-y border-[var(--divider-color)] bg-[var(--surface-bg)] transition-colors duration-200"
          style={{
            backdropFilter: 'var(--surface-backdrop)',
            WebkitBackdropFilter: 'var(--surface-backdrop)',
          }}
        >
          <div className="mx-auto grid w-[calc(100%-32px)] max-w-[1600px] grid-cols-2 gap-x-4 gap-y-3.5 py-4 lg:w-[92%] lg:grid-cols-4 lg:gap-6 lg:py-4.5">
            {TRUST_RIBBON_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex min-w-0 items-center gap-2.5 lg:justify-center"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/10 text-[#007AFF] sm:h-9 sm:w-9">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-[12.5px] leading-snug font-semibold text-[#1D1D1F] sm:text-[13.5px]">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ====================================================================
          BELOW THE FOLD: RATES, WHY FRESHPRESS, HOW IT WORKS, TESTIMONIALS,
          FAQ & BOTTOM APPLE-BLUE CTA BANNER
      ==================================================================== */}
      <main>
        {/* 2. Transparent Per-Kilo Rates (#rates, Live Supabase-Backed) */}
        <LandingRatesSection bookRoute={ratesBookRoute} />

        {/* 3. Why FreshPress Bento Grid */}
        <WhyFreshPressSection />

        {/* 4A. How It Works (#how-it-works) */}
        <section
          id="how-it-works"
          aria-labelledby="how-it-works-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 py-16 lg:w-[92%] lg:py-22"
        >
          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
          >
            <motion.div
              variants={FADE_UP_ITEM}
              className="mx-auto max-w-2xl text-center"
            >
              <span className="glass-pill inline-flex items-center rounded-full px-3.5 py-1 text-xs font-semibold text-[#007AFF]">
                How It Works
              </span>
              <h2
                id="how-it-works-heading"
                className="font-display mt-3.5 text-3xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-4xl"
              >
                Precision Care in Four Steps
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#3A3A3C]">
                From online booking to freshly folded delivery, every touchpoint
                is logged in real time.
              </p>
            </motion.div>

            <ol className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <motion.li
                    key={step.number}
                    variants={FADE_UP_ITEM}
                    className="glass-panel group flex min-w-0 flex-col justify-between rounded-3xl p-6 transition duration-300 hover:-translate-y-0.5 hover:bg-white/85"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] transition group-hover:bg-[#007AFF] group-hover:text-white">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="font-sans text-xs font-semibold tracking-wider text-slate-400 tabular-nums">
                          STEP {step.number}
                        </span>
                      </div>

                      <h3 className="font-display mt-5 text-base font-bold tracking-tight text-[#1D1D1F]">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                        {step.description}
                      </p>
                    </div>
                  </motion.li>
                );
              })}
            </ol>
          </motion.div>
        </section>

        {/* 4B. Customer Testimonials (#testimonials) */}
        <section
          id="testimonials"
          aria-labelledby="testimonials-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 py-16 lg:w-[92%] lg:py-22"
        >
          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
          >
            <motion.div
              variants={FADE_UP_ITEM}
              className="mx-auto max-w-2xl text-center"
            >
              <span className="glass-pill inline-flex items-center rounded-full px-3.5 py-1 text-xs font-semibold text-[#007AFF]">
                Customer Reviews
              </span>
              <h2
                id="testimonials-heading"
                className="font-display mt-3.5 text-3xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-4xl"
              >
                Trusted by Busy Households
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#3A3A3C]">
                Hear from customers who rely on FreshPress for punctual
                pick-ups, live cycle visibility, and spotless folding.
              </p>
            </motion.div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {testimonials.map((item) => (
                <motion.article
                  key={item.id}
                  variants={FADE_UP_ITEM}
                  className="glass-panel flex min-w-0 flex-col justify-between rounded-3xl p-6 transition duration-300 hover:-translate-y-0.5 hover:bg-white/90 sm:p-7"
                >
                  <div>
                    {/* 5 Crisp Star Icons */}
                    <div
                      className="flex items-center gap-1"
                      role="img"
                      aria-label={`${item.rating} out of 5 stars`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-4 w-4 shrink-0 ${
                            idx < item.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>

                    {/* Customer Quote */}
                    <p className="mt-4 break-words text-[15px] leading-relaxed text-[#2C2C2E]">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>

                  {/* Reviewer Metadata & Service Tag */}
                  <div className="mt-6 border-t border-slate-200/70 pt-4">
                    <p className="font-display truncate text-sm font-bold text-[#1D1D1F]">
                      {item.author}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                      {item.roleOrArea}
                    </p>
                    <span className="mt-3 inline-flex max-w-full items-center rounded-full bg-[#007AFF]/[0.09] px-3 py-1 text-[11.5px] font-semibold text-[#007AFF]">
                      <span className="truncate">{item.serviceTag}</span>
                    </span>
                  </div>
                </motion.article>
              ))}
            </div>
          </motion.div>
        </section>

        {/* 5. Frequently Asked Questions Accordion (#faq) */}
        <LandingFaqSection />

        {/* 6. Bottom Apple-Blue Call-to-Action Banner */}
        <section
          aria-labelledby="bottom-cta-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-6 pb-20 lg:w-[92%] lg:pb-24"
        >
          <motion.div
            variants={FADE_UP_ITEM}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#007AFF] via-[#0A84FF] to-[#38BDF8] px-6 py-12 text-center shadow-[0_24px_60px_rgba(0,122,255,0.28)] ring-1 ring-inset ring-white/25 sm:px-12 sm:py-16"
          >
            {/* Subtle Floating Translucent Bubble Accents (Right Side, CSS-only) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-14 -right-12 h-56 w-56 rounded-full bg-white/15 blur-xs"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-10 right-14 h-24 w-24 rounded-full border border-white/25 bg-white/12"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-6 -bottom-16 h-44 w-44 rounded-full border border-white/20 bg-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-36 bottom-8 hidden h-12 w-12 rounded-full border border-white/30 bg-white/14 sm:block"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-sky-300/20 blur-2xl"
            />

            <div className="relative z-10 mx-auto max-w-2xl">
              <h2
                id="bottom-cta-heading"
                className="font-display text-balance text-2xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl"
              >
                Ready for Fresh, Neatly Folded Clothes?
              </h2>
              <p className="mx-auto mt-3.5 max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">
                Schedule your doorstep pick-up today and experience seamless,
                live-tracked laundry care.
              </p>

              <div className="mt-8 flex justify-center">
                <Link
                  to={bottomCtaRoute}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] px-7 py-3.5 text-[15px] font-semibold text-[#0062CC] shadow-[0_12px_28px_rgba(15,23,42,0.18)] transition-all hover:bg-[#F2F7FF] hover:shadow-[0_16px_34px_rgba(15,23,42,0.22)] active:scale-[0.97]"
                >
                  <span>Book Pick-Up Now</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        </section>
      </main>

      {/* ====================================================================
          7. CLEAN 3-COLUMN FOOTER
      ==================================================================== */}
      <footer
        className="border-t border-[var(--divider-color)] bg-[var(--surface-bg)] transition-colors duration-200"
        style={{
          backdropFilter: 'var(--nav-backdrop)',
          WebkitBackdropFilter: 'var(--nav-backdrop)',
        }}
      >
        <div className="mx-auto w-[calc(100%-32px)] max-w-[1600px] lg:w-[92%]">
          <div className="grid grid-cols-1 gap-10 py-12 md:grid-cols-12 lg:py-14">
            {/* Column 1: Brand, Hours & Payment Badges */}
            <div className="md:col-span-5">
              <Link
                to="/"
                className="inline-flex items-center gap-3 focus:outline-none"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.25)]">
                  <Shirt className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    FreshPress Laundry Tracker
                  </p>
                  <p className="text-xs font-medium text-[#6E6E73]">
                    Door-to-Door Pick-Up &amp; Live Tracking
                  </p>
                </div>
              </Link>

              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#3A3A3C]">
                Full-service laundry pick-up and delivery with calibrated shop
                scale per-kilogram billing, live 6-stage tracking, and two-way
                delivery verification.
              </p>

              <div className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#2C2C2E]">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                <span>Mon &ndash; Sun: 8:00 AM &ndash; 8:00 PM</span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <Smartphone className="h-3.5 w-3.5 text-[#007AFF]" />
                  <span>GCash</span>
                </span>
                <span className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <Wallet className="h-3.5 w-3.5 text-[#007AFF]" />
                  <span>COD</span>
                </span>
              </div>
            </div>

            {/* Column 2: Services */}
            <div className="md:col-span-3">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                Services
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm font-medium text-[#3A3A3C]">
                <li>
                  <a
                    href="#rates"
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    Wash, Dry &amp; Fold
                  </a>
                </li>
                <li>
                  <a
                    href="#rates"
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    Express Same-Day
                  </a>
                </li>
                <li>
                  <a
                    href="#rates"
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    Comforters &amp; Bedding
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <a
                    href="#rates"
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    Rates
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Support & Quick Access */}
            <div className="md:col-span-4">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                Support &amp; Quick Access
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm font-medium text-[#3A3A3C]">
                <li>
                  <Link
                    to={isAdmin ? '/admin/orders' : '/customer'}
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    Track My Order
                  </Link>
                </li>
                <li>
                  <Link
                    to={isAdmin ? '/admin/services' : '/customer/book'}
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    Book Laundry
                  </Link>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="transition-colors hover:text-[#007AFF]"
                  >
                    FAQ
                  </a>
                </li>
                <li>
                  {isLoggedIn ? (
                    <Link
                      to={dashboardRoute}
                      className="font-semibold text-[#007AFF] transition-colors hover:underline"
                    >
                      Go to Dashboard
                    </Link>
                  ) : (
                    <Link
                      to="/login"
                      className="transition-colors hover:text-[#007AFF]"
                    >
                      Sign In
                    </Link>
                  )}
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom Copyright Line */}
          <div className="border-t border-[var(--divider-color)] py-6 text-center">
            <p className="text-xs font-medium text-[#6E6E73]">
              &copy; 2026 FreshPress Laundry Tracker. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

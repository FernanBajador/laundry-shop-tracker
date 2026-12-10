import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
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
import {
  APPLE_EASE,
  AppleGlassCard,
  AppleReveal,
  AppleStaggerGrid,
  AppleStaggerItem,
  ScrollProgressBar,
} from '../components/landing/AppleMotion';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';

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
  const prefersReducedMotion = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  // Gentle Apple scroll-exit depth for left hero text column
  const heroTextY = useTransform(heroScrollProgress, [0, 1], [0, -24]);
  const heroTextOpacity = useTransform(heroScrollProgress, [0, 1], [1, 0.75]);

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
      {/* Razor-Thin 2px Apple-Blue Scroll Progress Hairline */}
      <ScrollProgressBar />

      {/* ====================================================================
          FULL-VIEWPORT HERO + ANCHORED HORIZONTAL TRUST RIBBON
      ==================================================================== */}
      <section
        ref={heroRef}
        className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-transparent"
      >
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
          {/* Left Hero Column with Choreographed Mount & Scroll-Exit Depth */}
          <motion.div
            style={
              prefersReducedMotion
                ? undefined
                : {
                    y: heroTextY,
                    opacity: heroTextOpacity,
                  }
            }
            className="flex min-w-0 max-w-2xl flex-col items-start justify-center pl-0 lg:col-span-6 lg:pl-10 xl:pl-16"
          >
            {/* Top Status Badge (0.05s) */}
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 16, filter: 'blur(4px)' }
              }
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.2 }
                  : { duration: 0.56, delay: 0.05, ease: APPLE_EASE }
              }
            >
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13.5px] font-medium text-[#1D1D1F] sm:text-[14px]">
                <Shirt className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                <span>Door-to-Door Pick-Up &bull; Wash, Dry &amp; Fold</span>
              </span>
            </motion.div>

            {/* Headline (0.14s, smooth mask/slide up) */}
            <div className="mt-6 -mb-1 overflow-hidden pb-1">
              <motion.h1
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 30, filter: 'blur(4px)' }
                }
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.25 }
                    : { duration: 0.74, delay: 0.14, ease: APPLE_EASE }
                }
                className="font-display max-w-2xl text-balance text-[40px] leading-[1.08] font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-[50px] lg:text-[52px] xl:text-[60px]"
              >
                Fresh Clothes,{' '}
                <span className="bg-gradient-to-r from-[#1A8BFF] to-[#007AFF] bg-clip-text text-transparent dark:from-[#389BFF] dark:to-[#0A84FF]">
                  Picked Up &amp; Delivered
                </span>{' '}
                &mdash; Tracked&nbsp;Live.
              </motion.h1>
            </div>

            {/* Subheadline (0.24s) */}
            <motion.p
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 20, filter: 'blur(4px)' }
              }
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.25 }
                  : { duration: 0.66, delay: 0.24, ease: APPLE_EASE }
              }
              className="mt-6 max-w-2xl text-[16.5px] leading-[1.6] font-normal text-[#2C2C2E] xl:text-[18.5px]"
            >
              Book a doorstep pick-up in seconds. We weigh on our shop scale,
              wash, dry, and fold your garments, and return them fresh to your
              door &mdash; all tracked live in real time.
            </motion.p>

            {/* CTA Buttons (0.32s) */}
            <motion.div
              initial={
                prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.25 }
                  : { duration: 0.6, delay: 0.32, ease: APPLE_EASE }
              }
              className="mt-8 flex flex-wrap items-center gap-4"
            >
              {isLoggedIn ? (
                <>
                  <Link
                    to={dashboardRoute}
                    className="group btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_12px_28px_-6px_rgba(0,122,255,0.45)] active:scale-[0.97]"
                  >
                    <LayoutDashboard className="h-4 w-4 transition-transform duration-200 group-hover:scale-105" />
                    <span>Go to Dashboard</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
                  </Link>
                  <Link
                    to={isAdmin ? '/admin/orders' : '/customer/book'}
                    className="group glass-pill inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold text-[#1D1D1F] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#007AFF]/40 hover:bg-white hover:shadow-[0_12px_26px_-8px_rgba(0,122,255,0.16)] dark:hover:border-[#0A84FF]/50 dark:hover:shadow-[0_12px_26px_-8px_rgba(10,132,255,0.24)] active:scale-[0.97]"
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
                    className="group btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_12px_28px_-6px_rgba(0,122,255,0.45)] active:scale-[0.97]"
                  >
                    <span>Sign In</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
                  </Link>
                  <Link
                    to="/register"
                    className="group glass-pill inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[16px] font-semibold text-[#1D1D1F] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#007AFF]/40 hover:bg-white hover:shadow-[0_12px_26px_-8px_rgba(0,122,255,0.16)] dark:hover:border-[#0A84FF]/50 dark:hover:shadow-[0_12px_26px_-8px_rgba(10,132,255,0.24)] active:scale-[0.97]"
                  >
                    <Plus className="h-4 w-4 text-[#1D1D1F] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]" />
                    <span>Create Account</span>
                  </Link>
                </>
              )}
            </motion.div>

            {/* Trust Badges (0.40s — ONLY GCash & COD on one clean row) */}
            <motion.div
              initial={
                prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }
              }
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.25 }
                  : { duration: 0.56, delay: 0.4, ease: APPLE_EASE }
              }
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              {TRUST_BADGES.map((badge) => {
                const Icon = badge.icon;
                const isCod = badge.label.startsWith('COD');
                return (
                  <span
                    key={badge.label}
                    className={`group glass-pill inline-flex cursor-default items-center gap-2 rounded-xl px-4 py-2 text-[13.5px] font-medium text-[#1D1D1F] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                      isCod
                        ? 'hover:border-emerald-500/45 hover:shadow-[0_10px_24px_-8px_rgba(16,185,129,0.24)] dark:hover:border-emerald-400/50 dark:hover:shadow-[0_10px_24px_-8px_rgba(16,185,129,0.30)]'
                        : 'hover:border-[#007AFF]/45 hover:shadow-[0_10px_24px_-8px_rgba(0,122,255,0.24)] dark:hover:border-[#0A84FF]/55 dark:hover:shadow-[0_10px_24px_-8px_rgba(10,132,255,0.32)]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 text-[#007AFF] transition-all duration-200 group-hover:scale-110 ${
                        isCod
                          ? 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                          : 'dark:group-hover:text-[#0A84FF]'
                      }`}
                    />
                    <span>{badge.label}</span>
                  </span>
                );
              })}
            </motion.div>
          </motion.div>

          {/* Right Hero Column: Clean Transparent 3D FreshPress Laundry Basket Artwork */}
          <div className="relative flex w-full min-w-0 items-center justify-center lg:col-span-6 lg:justify-start">
            <InteractiveWasherHero scrollYProgress={heroScrollProgress} />
          </div>
        </div>

        {/* 1. Horizontal Trust Ribbon (Anchoring the First Viewport) */}
        <div
          aria-label="Service highlights"
          className="relative z-10 w-full overflow-x-clip border-y border-[var(--divider-color)] bg-[var(--surface-bg)] transition-colors duration-200"
          style={{
            backdropFilter: 'var(--surface-backdrop)',
            WebkitBackdropFilter: 'var(--surface-backdrop)',
          }}
        >
          <AppleStaggerGrid
            staggerDelay={0.08}
            delayChildren={0.42}
            amount={0.05}
            className="mx-auto grid w-[calc(100%-32px)] max-w-[1600px] grid-cols-2 gap-x-3 gap-y-2 py-2.5 lg:w-[92%] lg:grid-cols-4 lg:gap-4 lg:py-3"
          >
            {TRUST_RIBBON_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <AppleStaggerItem
                  key={item.label}
                  className="group flex min-w-0 cursor-default items-center gap-2.5 rounded-2xl px-2.5 py-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-black/[0.035] dark:hover:bg-white/[0.06] lg:justify-center"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/10 text-[#007AFF] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:bg-[#007AFF]/18 group-hover:text-[#007AFF] group-hover:shadow-[0_6px_16px_-4px_rgba(0,122,255,0.28)] dark:group-hover:bg-[#0A84FF]/22 dark:group-hover:text-[#0A84FF] sm:h-9 sm:w-9">
                    <Icon className="h-4 w-4 transition-transform duration-300 group-hover:scale-110 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]" />
                  </div>
                  <span className="text-[12.5px] leading-snug font-semibold text-[#1D1D1F] transition-colors duration-200 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF] sm:text-[13.5px]">
                    {item.label}
                  </span>
                </AppleStaggerItem>
              );
            })}
          </AppleStaggerGrid>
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
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 overflow-x-clip py-16 lg:w-[92%] lg:py-22"
        >
          <AppleReveal className="mx-auto max-w-2xl text-center">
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
          </AppleReveal>

          <div className="relative mt-12">
            {/* Subtle Desktop Connecting Line Drawing Left-to-Right */}
            <motion.div
              aria-hidden="true"
              initial={
                prefersReducedMotion
                  ? { opacity: 1, scaleX: 1 }
                  : { opacity: 0, scaleX: 0 }
              }
              whileInView={{ opacity: 1, scaleX: 1 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.95, delay: 0.2, ease: APPLE_EASE }
              }
              className="pointer-events-none absolute top-[46px] right-[12%] left-[12%] z-0 hidden h-[2px] origin-left rounded-full bg-gradient-to-r from-[#007AFF]/15 via-[#007AFF]/40 to-[#38BDF8]/25 lg:block"
            />

            <AppleStaggerGrid
              as="ol"
              className="relative z-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
            >
              {HOW_IT_WORKS_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <AppleStaggerItem
                    key={step.number}
                    as="li"
                    className="flex min-w-0"
                  >
                    <AppleGlassCard
                      as="div"
                      className="group flex h-full w-full min-w-0 flex-col justify-between rounded-3xl p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-[#007AFF] group-hover:text-white group-hover:shadow-[0_8px_20px_-4px_rgba(0,122,255,0.42)]">
                            <Icon className="h-5 w-5" />
                          </div>
                          <span className="font-sans text-xs font-semibold tracking-wider text-slate-400 tabular-nums transition-colors duration-300 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]">
                            STEP {step.number}
                          </span>
                        </div>

                        <h3 className="font-display mt-5 text-base font-bold tracking-tight text-[#1D1D1F] transition-colors duration-300 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]">
                          {step.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                          {step.description}
                        </p>
                      </div>
                    </AppleGlassCard>
                  </AppleStaggerItem>
                );
              })}
            </AppleStaggerGrid>
          </div>
        </section>

        {/* 4B. Customer Testimonials (#testimonials) */}
        <section
          id="testimonials"
          aria-labelledby="testimonials-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 overflow-x-clip py-16 lg:w-[92%] lg:py-22"
        >
          <AppleReveal className="mx-auto max-w-2xl text-center">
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
              Hear from customers who rely on FreshPress for punctual pick-ups,
              live cycle visibility, and spotless folding.
            </p>
          </AppleReveal>

          <AppleStaggerGrid className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {testimonials.map((item) => (
              <AppleStaggerItem key={item.id} className="flex min-w-0">
                <AppleGlassCard
                  as="article"
                  className="flex h-full w-full min-w-0 flex-col justify-between rounded-3xl p-6 sm:p-7"
                >
                  <div>
                    {/* 5 Crisp Star Icons */}
                    <div
                      className="flex origin-left items-center gap-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                      role="img"
                      aria-label={`${item.rating} out of 5 stars`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-4 w-4 shrink-0 transition-transform duration-300 group-hover:-rotate-3 ${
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
                    <p className="font-display truncate text-sm font-bold text-[#1D1D1F] transition-colors duration-300 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]">
                      {item.author}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                      {item.roleOrArea}
                    </p>
                    <span className="mt-3 inline-flex max-w-full items-center rounded-full bg-[#007AFF]/[0.09] px-3 py-1 text-[11.5px] font-semibold text-[#007AFF] transition-colors duration-300 group-hover:bg-[#007AFF]/[0.15] dark:group-hover:bg-[#0A84FF]/20">
                      <span className="truncate">{item.serviceTag}</span>
                    </span>
                  </div>
                </AppleGlassCard>
              </AppleStaggerItem>
            ))}
          </AppleStaggerGrid>
        </section>

        {/* 5. Frequently Asked Questions Accordion (#faq) */}
        <LandingFaqSection />

        {/* 6. Bottom Apple-Blue Call-to-Action Banner */}
        <section
          aria-labelledby="bottom-cta-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] overflow-x-clip pt-6 pb-20 lg:w-[92%] lg:pb-24"
        >
          <AppleReveal scale={0.97} y={24} blur={4} amount={0.2}>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#007AFF] via-[#0A84FF] to-[#38BDF8] px-6 py-12 text-center shadow-[0_24px_60px_rgba(0,122,255,0.28)] ring-1 ring-inset ring-white/25 sm:px-12 sm:py-16">
              {/* 4 Soft Slow-Floating Translucent Soap-Bubble Accents */}
              <motion.div
                aria-hidden="true"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [0, -14, 0], x: [0, 8, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : { duration: 9, ease: 'easeInOut', repeat: Infinity }
                }
                className="pointer-events-none absolute -top-14 -right-12 h-56 w-56 rounded-full bg-white/15 blur-xs"
              />
              <motion.div
                aria-hidden="true"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [0, -10, 0], x: [0, -7, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 7.2,
                        delay: 0.6,
                        ease: 'easeInOut',
                        repeat: Infinity,
                      }
                }
                className="pointer-events-none absolute top-10 right-14 h-24 w-24 rounded-full border border-white/25 bg-white/12"
              />
              <motion.div
                aria-hidden="true"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [0, 12, 0], x: [0, -9, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 10.5,
                        delay: 1.1,
                        ease: 'easeInOut',
                        repeat: Infinity,
                      }
                }
                className="pointer-events-none absolute -right-6 -bottom-16 h-44 w-44 rounded-full border border-white/20 bg-white/10"
              />
              <motion.div
                aria-hidden="true"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [0, -12, 0], x: [0, 6, 0] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 8.4,
                        delay: 0.3,
                        ease: 'easeInOut',
                        repeat: Infinity,
                      }
                }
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
                    className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#FFFFFF] px-7 py-3.5 text-[15px] font-semibold text-[#0062CC] shadow-[0_12px_28px_rgba(15,23,42,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#F2F7FF] hover:brightness-105 hover:shadow-[0_18px_36px_-6px_rgba(15,23,42,0.26)] active:scale-[0.97]"
                  >
                    <span>Book Pick-Up Now</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
                  </Link>
                </div>
              </div>
            </div>
          </AppleReveal>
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
                className="group inline-flex items-center gap-3 focus:outline-none"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.25)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:shadow-[0_10px_22px_rgba(0,122,255,0.36)]">
                  <Shirt className="h-5 w-5 transition-transform duration-300 group-hover:-rotate-3" />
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
                <span className="group glass-pill inline-flex cursor-default items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#007AFF]/45 hover:shadow-[0_8px_18px_-6px_rgba(0,122,255,0.24)] dark:hover:border-[#0A84FF]/55">
                  <Smartphone className="h-3.5 w-3.5 text-[#007AFF] transition-transform duration-200 group-hover:scale-110" />
                  <span>GCash</span>
                </span>
                <span className="group glass-pill inline-flex cursor-default items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-emerald-500/45 hover:shadow-[0_8px_18px_-6px_rgba(16,185,129,0.24)] dark:hover:border-emerald-400/50">
                  <Wallet className="h-3.5 w-3.5 text-[#007AFF] transition-all duration-200 group-hover:scale-110 group-hover:text-emerald-600 dark:group-hover:text-emerald-400" />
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
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                  >
                    Wash, Dry &amp; Fold
                  </a>
                </li>
                <li>
                  <a
                    href="#rates"
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                  >
                    Express Same-Day
                  </a>
                </li>
                <li>
                  <a
                    href="#rates"
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                  >
                    Comforters &amp; Bedding
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <a
                    href="#rates"
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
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
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                  >
                    Track My Order
                  </Link>
                </li>
                <li>
                  <Link
                    to={isAdmin ? '/admin/services' : '/customer/book'}
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                  >
                    Book Laundry
                  </Link>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
                  >
                    FAQ
                  </a>
                </li>
                <li>
                  {isLoggedIn ? (
                    <Link
                      to={dashboardRoute}
                      className="inline-block font-semibold text-[#007AFF] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:underline dark:text-[#0A84FF]"
                    >
                      Go to Dashboard
                    </Link>
                  ) : (
                    <Link
                      to="/login"
                      className="inline-block transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:text-[#007AFF] dark:hover:text-[#0A84FF]"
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

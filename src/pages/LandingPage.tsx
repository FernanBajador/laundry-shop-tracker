import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Banknote,
  CalendarCheck,
  ClipboardCheck,
  Droplets,
  LayoutDashboard,
  Layers,
  Plus,
  Printer,
  ShieldCheck,
  Shirt,
  Smartphone,
  Sparkles,
  Star,
  Truck,
  Wallet,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import InteractiveWasherHero from '../components/landing/InteractiveWasherHero';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';
import { FADE_UP_ITEM, STAGGER_CONTAINER } from '../utils/motion';

const TRUST_BADGES = [
  { label: 'GCash', icon: Smartphone },
  { label: 'COD (Cash on Delivery)', icon: Wallet },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Book Online',
    description:
      'Select wash, dry-clean, or bulky services, specify weights or piece counts, and pick your preferred schedule.',
    icon: CalendarCheck,
  },
  {
    number: '02',
    title: 'Rider Pick-Up or Drop-Off',
    description:
      'Let an assigned FreshPress rider collect from your saved address or drop your bag at the shop counter.',
    icon: Truck,
  },
  {
    number: '03',
    title: 'Live Wash & Dry Tracking',
    description:
      'Track Picked Up, Washing, Drying, Folding, and Out for Delivery in real time with timestamped audit logs.',
    icon: Droplets,
  },
  {
    number: '04',
    title: 'Doorstep Delivery & Claim Stub',
    description:
      'Receive crisp, folded garments at your door with a print-ready digital claim stub and verified review prompt.',
    icon: ClipboardCheck,
  },
] as const;

const CORE_FEATURES = [
  {
    title: 'Multi-Service Pricing in PHP (₱)',
    description:
      'Combine per-kilogram Wash-Dry-Fold, per-piece Dry Cleaning, per-load Bulky Items, and Same-Day Express in a single cart with live PHP (₱) subtotals.',
    icon: Banknote,
  },
  {
    title: 'Live Garment Stage Telemetry',
    description:
      'Automatic database triggers log every status change with facility bay notes, rider assignment, and estimated completion timestamps.',
    icon: Layers,
  },
  {
    title: 'Printable Digital Claim Stubs',
    description:
      'Instant digital claim stubs preserve locked unit-price snapshots, unique tracking codes, and payment settlement status.',
    icon: Printer,
  },
  {
    title: 'Role-Based Customer & Admin Portals',
    description:
      'Customers manage bookings, default pick-up addresses, and 5-star reviews while admins monitor live SQL KPIs, order queues, and services.',
    icon: ShieldCheck,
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
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const [testimonials, setTestimonials] = useState<
    readonly CustomerTestimonial[]
  >(FALLBACK_TESTIMONIALS);

  const isLoggedIn = !loading && Boolean(user);
  const isAdmin = profile?.role === 'admin';
  const dashboardRoute = isAdmin ? '/admin' : '/customer';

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
          FULL-VIEWPORT HERO LOCK (Navbar + Hero fill 100vh; zero fold peeking)
      ==================================================================== */}
      <section
        ref={heroSectionRef}
        className="relative flex min-h-screen flex-col justify-between overflow-x-clip bg-transparent"
      >
        {/* Subtle Studio Ambient Glow Behind Right Washer Stage (Glass & Dark only; hidden in Light Mode) */}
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
        <div className="relative mx-auto grid w-[calc(100%-32px)] max-w-[1600px] flex-1 grid-cols-1 items-center gap-6 px-2 py-2 lg:w-[92%] lg:grid-cols-12 lg:gap-4 lg:px-4">
          {/* Left Hero Column */}
          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            animate="visible"
            className="flex min-w-0 flex-col items-start justify-center lg:col-span-5 lg:pr-4"
          >
            {/* Top Pill */}
            <motion.div variants={FADE_UP_ITEM}>
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[14px] font-medium text-[#1D1D1F]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                <span>3D Anatomy &amp; Disassembly View</span>
              </span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              variants={FADE_UP_ITEM}
              className="font-display mt-6 text-[44px] leading-[1.05] font-extrabold tracking-[-0.035em] text-[#1D1D1F] sm:text-[54px] lg:text-[58px] xl:text-[66px] 2xl:text-[72px]"
            >
              FreshPress Laundry{' '}
              <br className="hidden sm:inline" />
              Shop —{' '}
              <span className="bg-gradient-to-r from-[#1A8BFF] to-[#007AFF] bg-clip-text text-transparent">
                Pick-Up &amp;
              </span>{' '}
              <br className="hidden sm:inline" />
              <span className="bg-gradient-to-r from-[#1A8BFF] to-[#007AFF] bg-clip-text text-transparent">
                Order Tracker
              </span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              variants={FADE_UP_ITEM}
              className="mt-6 max-w-[540px] text-[17px] leading-[1.58] font-normal text-[#2C2C2E] xl:text-[19px]"
            >
              Schedule pick-ups, track every wash &amp; dry stage live, and get
              doorstep delivery. Manage multi-service laundry loads with
              transparent pricing and digital claim stubs.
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

          {/* Right Hero Column: Large Transparent Washer Stage & Clean Dock */}
          <div className="relative flex w-full min-w-0 flex-col items-center justify-center lg:col-span-7">
            <InteractiveWasherHero heroRef={heroSectionRef} />
          </div>
        </div>
      </section>

      {/* ====================================================================
          BELOW THE FOLD: HOW IT WORKS, FEATURES & CUSTOMER TESTIMONIALS
      ==================================================================== */}
      <main>
        {/* 1. How It Works */}
        <section
          id="how-it-works"
          aria-labelledby="how-it-works-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-12 py-20 lg:w-[92%] lg:py-24"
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

        {/* 2. Core Features */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-12 py-12 lg:w-[92%] lg:py-16"
        >
          <motion.div
            variants={STAGGER_CONTAINER}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
          >
            <motion.div
              variants={FADE_UP_ITEM}
              className="mx-auto max-w-2xl text-center"
            >
              <span className="glass-pill inline-flex items-center rounded-full px-3.5 py-1 text-xs font-semibold text-[#007AFF]">
                Core Features
              </span>
              <h2
                id="features-heading"
                className="font-display mt-3.5 text-3xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-4xl"
              >
                Built for Clarity at Every Cycle
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#3A3A3C]">
                Designed for busy households and laundry operations teams alike.
              </p>
            </motion.div>

            <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {CORE_FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <motion.article
                    key={feature.title}
                    variants={FADE_UP_ITEM}
                    className="glass-panel flex min-w-0 items-start gap-4 rounded-3xl p-6 transition duration-300 hover:bg-white/85 sm:p-7"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg">
                        {feature.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#3A3A3C]">
                        {feature.description}
                      </p>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </motion.div>
        </section>

        {/* 3. Customer Testimonials (#testimonials) */}
        <section
          id="testimonials"
          aria-labelledby="testimonials-heading"
          className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-12 py-20 lg:w-[92%] lg:py-24"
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

            {/* Frosted-Glass Bottom Call-To-Action Panel */}
            <motion.div
              variants={FADE_UP_ITEM}
              className="glass-panel relative mt-14 overflow-hidden rounded-3xl px-6 py-10 text-center sm:px-12 sm:py-12"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 left-1/2 -z-10 h-56 w-96 -translate-x-1/2 rounded-full bg-[#007AFF]/12 blur-3xl"
              />
              <h2 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-3xl">
                Experience Smarter Laundry Pick-Up &amp; Tracking
              </h2>
              <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-[#3A3A3C] sm:text-base">
                {isLoggedIn
                  ? 'Your FreshPress session is active. Head straight to your dashboard to manage orders and live wash progress.'
                  : 'Create your FreshPress account in under a minute or sign in to schedule your next pick-up.'}
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
                {isLoggedIn ? (
                  <Link
                    to={dashboardRoute}
                    className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[15px] font-semibold active:scale-[0.97]"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    <span>Go to Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[15px] font-semibold active:scale-[0.97]"
                    >
                      <span>Sign In</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      to="/register"
                      className="glass-pill inline-flex items-center justify-center gap-2 rounded-xl px-7 py-3.5 text-[15px] font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                    >
                      <Plus className="h-4 w-4 text-[#1D1D1F]" />
                      <span>Create Account</span>
                    </Link>
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        </section>
      </main>

      {/* ====================================================================
          CLEAN MINIMAL FOOTER
      ==================================================================== */}
      <footer className="border-t border-slate-200/75 bg-white/65 backdrop-blur-xl backdrop-saturate-150 dark:border-white/10 dark:bg-[#161B26]/85">
        <div className="mx-auto flex w-[calc(100%-32px)] max-w-[1600px] flex-col items-center justify-between gap-4 py-8 text-center sm:flex-row sm:text-left lg:w-[92%]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white">
              <Shirt className="h-4 w-4" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-tight text-[#1D1D1F]">
                FreshPress Laundry Tracker
              </p>
              <p className="text-xs text-[#6E6E73]">
                Pick-Up, Live Wash Telemetry &amp; Doorstep Delivery
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-[#3A3A3C]">
            <a href="#how-it-works" className="transition hover:text-[#007AFF]">
              How It Works
            </a>
            <a href="#features" className="transition hover:text-[#007AFF]">
              Features
            </a>
            <a href="#testimonials" className="transition hover:text-[#007AFF]">
              Testimonials
            </a>
            {isLoggedIn ? (
              <Link
                to={dashboardRoute}
                className="font-semibold text-[#007AFF] hover:underline"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="transition hover:text-[#007AFF]">
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="transition hover:text-[#007AFF]"
                >
                  Create Account
                </Link>
              </>
            )}
            <span className="text-slate-400">
              &copy; {new Date().getFullYear()} FreshPress
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

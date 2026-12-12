import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  Check,
  Shirt,
  Sparkles,
  Zap,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Skeleton } from '../ui/Skeleton';
import { formatPHP } from '../../utils/orders';
import {
  AppleGlassCard,
  AppleScrollCard,
  AppleScrollRevealRow,
} from './AppleMotion';

interface LandingServiceCard {
  id: string;
  name: string;
  categoryName: string;
  pricePerKg: number;
  description: string;
  features: readonly string[];
  featured: boolean;
  icon: typeof Shirt;
}

interface RawServiceRow {
  id: string;
  name: string;
  unit_type: string;
  price_per_unit: number;
  is_active: boolean;
  service_categories:
    | { name: string; description: string | null }
    | Array<{ name: string; description: string | null }>
    | null;
}

const FALLBACK_SERVICES: readonly LandingServiceCard[] = [
  {
    id: 'fallback-wash-fold',
    name: 'Wash, Dry & Fold',
    categoryName: 'Regular Laundry',
    pricePerKg: 45,
    description:
      'Everyday clothes sorted by fabric and color, gently washed, dried, and neatly folded.',
    features: [
      'Verified on our calibrated shop scale',
      'Premium detergent & fabric softener included',
      '24–48 hour doorstep return window',
    ],
    featured: false,
    icon: Shirt,
  },
  {
    id: 'fallback-express',
    name: 'Same-Day Express Wash & Fold',
    categoryName: 'Express Service',
    pricePerKg: 85,
    description:
      'Priority wash, dry, and fold cycle for urgent loads returned fresh on the very same day.',
    features: [
      'Priority wash & drying bay allocation',
      'Same-day doorstep pick-up & delivery',
      'Live 6-stage tracking updates end to end',
    ],
    featured: true,
    icon: Zap,
  },
  {
    id: 'fallback-comforter',
    name: 'Comforter / Duvet Wash',
    categoryName: 'Bulky Items',
    pricePerKg: 75,
    description:
      'Deep-sanitize heavy-duty wash for comforters, duvets, blankets, and household linens.',
    features: [
      'High-capacity drums for bulky bedding',
      'Thorough multi-cycle tumble drying',
      'Protective breathable storage wrap',
    ],
    featured: false,
    icon: BedDouble,
  },
];

function extractCategory(
  rel: RawServiceRow['service_categories'],
): { name: string; description: string | null } {
  if (!rel) return { name: 'Laundry Care', description: null };
  if (Array.isArray(rel)) {
    return rel[0] ?? { name: 'Laundry Care', description: null };
  }
  return rel;
}

function buildServiceMeta(
  name: string,
  categoryName: string,
  categoryDescription: string | null,
): {
  description: string;
  features: readonly string[];
  icon: typeof Shirt;
  isExpress: boolean;
} {
  const haystack = `${name} ${categoryName}`.toLowerCase();

  if (haystack.includes('express') || haystack.includes('same-day')) {
    return {
      description:
        categoryDescription?.trim() ||
        'Priority wash, dry, and fold cycle for urgent loads returned fresh on the very same day.',
      features: [
        'Priority wash & drying bay allocation',
        'Same-day doorstep pick-up & delivery',
        'Live 6-stage tracking updates end to end',
      ],
      icon: Zap,
      isExpress: true,
    };
  }

  if (
    haystack.includes('comforter') ||
    haystack.includes('duvet') ||
    haystack.includes('bedsheet') ||
    haystack.includes('blanket') ||
    haystack.includes('bulky')
  ) {
    return {
      description:
        categoryDescription?.trim() ||
        'Deep-sanitize heavy-duty wash for comforters, duvets, blankets, and household linens.',
      features: [
        'High-capacity drums for bulky bedding',
        'Thorough multi-cycle tumble drying',
        'Verified shop-scale weight & clear stub',
      ],
      icon: BedDouble,
      isExpress: false,
    };
  }

  if (
    haystack.includes('dry clean') ||
    haystack.includes('suit') ||
    haystack.includes('blazer') ||
    haystack.includes('gown') ||
    haystack.includes('press')
  ) {
    return {
      description:
        categoryDescription?.trim() ||
        'Gentle care and crisp finishing for structured garments, workwear, and delicates.',
      features: [
        'Fabric-safe specialty garment handling',
        'Crisp pressing & hanger-ready finish',
        'Full live stage logs & claim stub',
      ],
      icon: Sparkles,
      isExpress: false,
    };
  }

  return {
    description:
      categoryDescription?.trim() ||
      'Everyday clothes sorted by fabric and color, gently washed, dried, and neatly folded.',
    features: [
      'Verified on our calibrated shop scale',
      'Premium detergent & fabric softener included',
      'Doorstep pick-up, delivery & live tracking',
    ],
    icon: Shirt,
    isExpress: false,
  };
}

function selectFeaturedAndExtra(rows: RawServiceRow[]): {
  featuredCards: LandingServiceCard[];
  extraServices: Array<{ id: string; name: string; pricePerKg: number }>;
} {
  if (rows.length === 0) {
    return { featuredCards: [...FALLBACK_SERVICES], extraServices: [] };
  }

  const enriched = rows.map((row) => {
    const cat = extractCategory(row.service_categories);
    const meta = buildServiceMeta(row.name, cat.name, cat.description);
    return {
      id: row.id,
      name: row.name,
      categoryName: cat.name,
      pricePerKg: Number(row.price_per_unit) || 0,
      description: meta.description,
      features: meta.features,
      icon: meta.icon,
      isExpress: meta.isExpress,
    };
  });

  if (enriched.length <= 3) {
    const expressIdx = enriched.findIndex((item) => item.isExpress);
    const ordered = [...enriched];
    if (ordered.length === 3 && expressIdx !== -1 && expressIdx !== 1) {
      const [expressCard] = ordered.splice(expressIdx, 1);
      ordered.splice(1, 0, expressCard);
    }
    const highlightIdx =
      ordered.length === 3 ? 1 : expressIdx !== -1 ? expressIdx : 0;

    return {
      featuredCards: ordered.map((item, idx) => ({
        id: item.id,
        name: item.name,
        categoryName: item.categoryName,
        pricePerKg: item.pricePerKg,
        description: item.description,
        features: item.features,
        featured: idx === highlightIdx,
        icon: item.icon,
      })),
      extraServices: [],
    };
  }

  const usedIds = new Set<string>();

  const expressMatch =
    enriched.find((item) => item.isExpress) ??
    enriched[Math.floor(enriched.length / 2)];
  usedIds.add(expressMatch.id);

  const everydayMatch =
    enriched.find(
      (item) =>
        !usedIds.has(item.id) &&
        (item.name.toLowerCase().includes('wash, dry & fold') ||
          item.categoryName.toLowerCase().includes('regular')),
    ) ?? enriched.find((item) => !usedIds.has(item.id))!;
  usedIds.add(everydayMatch.id);

  const bulkyMatch =
    enriched.find(
      (item) =>
        !usedIds.has(item.id) &&
        (item.name.toLowerCase().includes('comforter') ||
          item.name.toLowerCase().includes('duvet') ||
          item.categoryName.toLowerCase().includes('bulky')),
    ) ?? enriched.find((item) => !usedIds.has(item.id))!;
  usedIds.add(bulkyMatch.id);

  const featuredCards: LandingServiceCard[] = [
    { ...everydayMatch, featured: false },
    { ...expressMatch, featured: true },
    { ...bulkyMatch, featured: false },
  ];

  const extraServices = enriched
    .filter((item) => !usedIds.has(item.id))
    .map((item) => ({
      id: item.id,
      name: item.name,
      pricePerKg: item.pricePerKg,
    }));

  return { featuredCards, extraServices };
}

interface LandingRatesSectionProps {
  bookRoute: string;
}

export default function LandingRatesSection({
  bookRoute,
}: LandingRatesSectionProps) {
  const [loading, setLoading] = useState(true);
  const [cards, setCards] =
    useState<readonly LandingServiceCard[]>(FALLBACK_SERVICES);
  const [extraServices, setExtraServices] = useState<
    Array<{ id: string; name: string; pricePerKg: number }>
  >([]);

  useEffect(() => {
    let cancelled = false;

    const loadServices = async () => {
      try {
        const { data, error } = await supabase
          .from('services')
          .select(
            'id, name, unit_type, price_per_unit, is_active, service_categories ( name, description )',
          )
          .eq('is_active', true)
          .order('price_per_unit', { ascending: true });

        if (cancelled) return;

        if (!error && data && data.length > 0) {
          const { featuredCards, extraServices: extras } =
            selectFeaturedAndExtra(data as unknown as RawServiceRow[]);
          setCards(featuredCards);
          setExtraServices(extras);
        } else {
          setCards(FALLBACK_SERVICES);
          setExtraServices([]);
        }
      } catch {
        if (!cancelled) {
          setCards(FALLBACK_SERVICES);
          setExtraServices([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadServices();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      id="rates"
      aria-labelledby="rates-heading"
      className="relative z-10 isolate mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 overflow-x-clip pt-10 pb-12 sm:py-16 lg:w-[92%] lg:py-24"
    >
      {/* Header */}
      <AppleScrollRevealRow className="mx-auto max-w-2xl text-center">
        <h2
          id="rates-heading"
          className="font-display text-3xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-4xl"
        >
          Transparent Per-Kilo Rates
        </h2>
        <p className="mt-3 text-base leading-relaxed text-[#3A3A3C]">
          Simple, honest pricing with no hidden fees &mdash; verified on our
          shop scale upon arrival.
        </p>
      </AppleScrollRevealRow>

      {/* Pricing Grid — AppleScrollRevealRow stays ALWAYS mounted so useScroll ref never misses initial hydration */}
      <AppleScrollRevealRow className="mt-8 grid grid-cols-1 gap-5 sm:mt-12 sm:gap-6 md:grid-cols-3">
        {(progress) =>
          loading
            ? [0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="glass-panel flex flex-col justify-between rounded-3xl p-5 sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <Skeleton className="h-11 w-11 rounded-2xl" />
                      <Skeleton className="h-6 w-24 rounded-full" />
                    </div>
                    <Skeleton className="mt-5 h-6 w-2/3 rounded-lg" />
                    <Skeleton className="mt-4 h-10 w-40 rounded-xl" />
                    <Skeleton className="mt-3 h-4 w-full rounded-md" />
                    <Skeleton className="mt-2 h-4 w-5/6 rounded-md" />
                    <div className="mt-6 space-y-3 border-t border-slate-200/70 pt-5">
                      <Skeleton className="h-4 w-4/5 rounded-md" />
                      <Skeleton className="h-4 w-3/4 rounded-md" />
                      <Skeleton className="h-4 w-5/6 rounded-md" />
                    </div>
                  </div>
                  <Skeleton className="mt-8 h-12 w-full rounded-2xl" />
                </div>
              ))
            : cards.map((service, idx) => {
              const Icon = service.icon;
              return (
                <AppleScrollCard
                  key={service.id}
                  index={idx}
                  progress={progress}
                  className="flex min-w-0"
                >
                  <AppleGlassCard
                    as="article"
                    highlightSweep={service.featured}
                    className={`flex h-full w-full min-w-0 flex-col justify-between rounded-3xl p-5 sm:p-7 ${
                      service.featured
                        ? 'ring-1 ring-[#007AFF]/40 shadow-[0_18px_46px_rgba(0,122,255,0.12)]'
                        : ''
                    }`}
                  >
                  <div>
                    {/* Top Icon + Category / Most Popular Badge */}
                    <div className="flex items-center justify-between gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:-rotate-3 ${
                          service.featured
                            ? 'bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.28)]'
                            : 'bg-[#007AFF]/10 text-[#007AFF] group-hover:bg-[#007AFF]/16 dark:group-hover:bg-[#0A84FF]/20'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>

                      {service.featured ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#007AFF] px-3 py-1 text-[11.5px] font-semibold text-white shadow-[0_4px_12px_rgba(0,122,255,0.28)] transition-transform duration-300 group-hover:scale-105">
                          <Sparkles className="h-3 w-3" />
                          <span>Most Popular</span>
                        </span>
                      ) : (
                        <span className="glass-pill inline-flex items-center rounded-full px-3 py-1 text-[11.5px] font-semibold text-[#3A3A3C] transition-colors duration-300 group-hover:border-[#007AFF]/35 group-hover:text-[#007AFF] dark:group-hover:border-[#0A84FF]/45 dark:group-hover:text-[#0A84FF]">
                          {service.categoryName}
                        </span>
                      )}
                    </div>

                    {/* Service Title */}
                    <h3 className="font-display mt-5 text-xl font-bold tracking-tight text-[#1D1D1F] transition-colors duration-300 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]">
                      {service.name}
                    </h3>

                    {/* Bold Price / kg in tabular-nums */}
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className="font-display text-3xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums transition-colors duration-300 sm:text-4xl">
                        {formatPHP(service.pricePerKg)}
                      </span>
                      <span className="text-sm font-semibold text-[#6E6E73] tabular-nums">
                        / kg
                      </span>
                    </div>

                    {/* Short Description */}
                    <p className="mt-3 text-sm leading-relaxed text-[#3A3A3C]">
                      {service.description}
                    </p>

                    {/* 3 Crisp Bullet Features */}
                    <ul className="mt-6 space-y-2.5 border-t border-slate-200/70 pt-5">
                      {service.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-2.5 text-sm text-[#2C2C2E]"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <span className="leading-snug">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Book Now CTA with Tactile Press Physics */}
                  <div className="mt-7">
                    <Link
                      to={bookRoute}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                        service.featured
                          ? 'btn-apple-blue hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_12px_28px_-6px_rgba(0,122,255,0.45)] group-hover:shadow-[0_12px_28px_-6px_rgba(0,122,255,0.38)]'
                          : 'glass-pill text-[#1D1D1F] group-hover:border-[#007AFF]/40 group-hover:text-[#007AFF] dark:group-hover:border-[#0A84FF]/50 dark:group-hover:text-[#0A84FF] hover:-translate-y-0.5 hover:border-[#007AFF]/50 hover:bg-white hover:shadow-[0_10px_24px_-8px_rgba(0,122,255,0.18)] dark:hover:border-[#0A84FF]/60 dark:hover:shadow-[0_10px_24px_-8px_rgba(10,132,255,0.26)]'
                      }`}
                    >
                      <span>Book Now</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1" />
                    </Link>
                  </div>
                  </AppleGlassCard>
                </AppleScrollCard>
              );
            })
        }
      </AppleScrollRevealRow>

      {/* Compact Strip for Additional Active Supabase Services */}
      {!loading && extraServices.length > 0 && (
        <AppleScrollRevealRow className="mt-6">
          <div className="glass-panel flex flex-col items-start justify-between gap-4 rounded-3xl px-5 py-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#007AFF]/40 dark:hover:border-[#0A84FF]/50 sm:px-6 lg:flex-row lg:items-center">
            <div className="shrink-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                More Active Shop Services
              </p>
              <p className="mt-0.5 text-sm font-medium text-[#2C2C2E]">
                Combine any per-kg service in one pick-up booking
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {extraServices.map((svc) => (
                <Link
                  key={svc.id}
                  to={bookRoute}
                  className="glass-pill inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#007AFF]/45 hover:shadow-[0_8px_20px_-6px_rgba(0,122,255,0.18)] dark:hover:border-[#0A84FF]/55 dark:hover:shadow-[0_8px_20px_-6px_rgba(10,132,255,0.25)] active:scale-[0.97]"
                >
                  <span>{svc.name}</span>
                  <span className="text-[#007AFF] tabular-nums">
                    {formatPHP(svc.pricePerKg)} / kg
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </AppleScrollRevealRow>
      )}
    </section>
  );
}

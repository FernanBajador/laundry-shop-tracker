import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ClipboardList,
  Compass,
  Eye,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquareQuote,
  PackageSearch,
  Scale,
  ShieldCheck,
  Shirt,
  Sparkles,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { SPRING_SNAPPY } from '../utils/motion';
import ThemeSwitcher from './ui/ThemeSwitcher';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard },
  { label: 'Order Queue', to: '/admin/orders', icon: ClipboardList },
  { label: 'Services', to: '/admin/services', icon: Sparkles },
  { label: 'Users', to: '/admin/users', icon: Users },
];

const CUSTOMER_NAV_ITEMS: NavItem[] = [
  { label: 'My Orders', to: '/customer', icon: PackageSearch },
  { label: 'Book Laundry', to: '/customer/book', icon: Shirt },
];

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: 'Rates', to: '/#rates', icon: Scale },
  { label: 'How It Works', to: '/#how-it-works', icon: Compass },
  { label: 'Testimonials', to: '/#testimonials', icon: MessageSquareQuote },
  { label: 'FAQ', to: '/#faq', icon: HelpCircle },
];

export default function Navbar() {
  const { profile, user, loading, isGuest, exitGuestMode, signOut } = useAuth();
  const { theme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const lastScrollYRef = useRef(0);
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const isLoggedIn = !loading && Boolean(user);
  const isGuestActive = !loading && !user && isGuest;
  const isAdmin = profile?.role === 'admin';
  const navItems = isLoggedIn
    ? isAdmin
      ? ADMIN_NAV_ITEMS
      : CUSTOMER_NAV_ITEMS
    : isGuestActive
      ? CUSTOMER_NAV_ITEMS
      : PUBLIC_NAV_ITEMS;
  const homeRoute = isLoggedIn ? (isAdmin ? '/admin' : '/customer') : '/';
  const displayName = profile?.full_name || user?.email || 'Account';

  // Close drawer & reset navbar visibility on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setIsVisible(true);
    const y = window.scrollY;
    lastScrollYRef.current = y;
    setIsScrolled(y > 12);
  }, [location.pathname, location.hash]);

  // Scroll-aware header visibility (fade out on scroll down, fade in on scroll up / near top)
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    setIsScrolled(window.scrollY > 12);

    const handleScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      setIsScrolled(currentY > 12);

      if (mobileMenuOpen || currentY <= 40) {
        setIsVisible(true);
        lastScrollYRef.current = currentY;
        return;
      }

      const delta = currentY - lastScrollYRef.current;
      if (Math.abs(delta) < 10) {
        return;
      }

      if (delta > 0 && currentY > 60) {
        setIsVisible(false);
      } else if (delta < 0) {
        setIsVisible(true);
      }

      lastScrollYRef.current = currentY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [mobileMenuOpen]);

  // Escape key & scroll lock while mobile drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const isActiveLink = (to: string) => {
    const [path, hash] = to.split('#');
    if (hash) {
      return location.pathname === (path || '/') && location.hash === `#${hash}`;
    }
    return location.pathname === path && !location.hash;
  };

  const isProfileActive = isActiveLink('/profile');

  const handleNavClick = (to: string) => {
    setMobileMenuOpen(false);
    const [path, hash] = to.split('#');
    if (hash && location.pathname === (path || '/')) {
      const targetEl = document.getElementById(hash);
      if (targetEl) {
        targetEl.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
      }
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
    setMobileMenuOpen(false);
    navigate('/login', { replace: true });
  };

  const handleExitGuest = () => {
    setMobileMenuOpen(false);
    if (location.pathname === '/') {
      exitGuestMode();
      return;
    }
    navigate('/', { replace: true, state: { exitGuest: true } });
  };

  const handleGuestCreateAccount = () => {
    setMobileMenuOpen(false);
    if (location.pathname === '/register') {
      exitGuestMode();
      return;
    }
    navigate('/register', { state: { exitGuest: true } });
  };

  const handleGuestSignIn = () => {
    setMobileMenuOpen(false);
    if (location.pathname === '/login') {
      exitGuestMode();
      return;
    }
    navigate('/login', { state: { exitGuest: true } });
  };

  const navShown = isVisible || mobileMenuOpen;

  const topEdgeMaskStyle =
    theme === 'dark'
      ? {
          background:
            'linear-gradient(to bottom, rgba(6, 11, 22, 0.98) 0%, rgba(6, 11, 22, 0.90) 52%, rgba(6, 11, 22, 0) 100%)',
        }
      : {
          background:
            'linear-gradient(to bottom, rgba(244, 248, 254, 0.95) 0%, rgba(244, 248, 254, 0.80) 54%, rgba(244, 248, 254, 0) 100%)',
        };

  return (
    <>
      {/* In-flow height spacer matching pt-3 (mobile) / pt-6 (sm) / pt-8 (lg) + pill height */}
      <div
        aria-hidden="true"
        className="h-[68px] w-full shrink-0 sm:h-[92px] lg:h-[104px] print:hidden"
      />

      <header
        className={`fixed inset-x-0 top-0 z-40 w-full pt-3 sm:pt-6 lg:pt-8 print:hidden transition-all duration-300 ease-out ${
          navShown
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : '-translate-y-4 opacity-0 pointer-events-none'
        }`}
      >
        {/* Top-Edge Theme-Adaptive Gradient Mask: smoothly hides scrolled cards behind floating pill */}
        <div
          aria-hidden="true"
          style={topEdgeMaskStyle}
          className={`pointer-events-none absolute inset-x-0 top-0 h-20 backdrop-blur-md sm:h-28 lg:h-36 transition-opacity duration-300 ${
            isScrolled && navShown ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <nav
          aria-label="Primary"
          className="nav-glass relative z-10 mx-auto flex h-[54px] w-[calc(100%-24px)] max-w-[1600px] items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2 sm:w-[calc(100%-32px)] md:h-[72px] md:rounded-full md:px-6 md:py-3 lg:w-[92%] lg:gap-4 lg:px-8"
        >
          {/* Left: Brand Logo */}
          <Link
            to={homeRoute}
            className="group flex min-w-0 items-center gap-2.5 md:gap-3 focus:outline-none active:scale-[0.97] transition-transform"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.28),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:shadow-[0_10px_22px_rgba(0,122,255,0.38),inset_0_1px_0_rgba(255,255,255,0.4)] md:h-10 md:w-10 md:rounded-xl">
              <Shirt className="h-4 w-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-3 md:h-5 md:w-5" />
            </div>
            <div className="min-w-0">
              <span className="font-display block truncate text-[15px] font-bold tracking-tight text-[#1D1D1F] sm:hidden">
                FreshPress
              </span>
              <span className="font-display hidden truncate text-[16px] font-bold tracking-tight text-[#1D1D1F] sm:block">
                FreshPress Laundry Tracker
              </span>
              <span className="hidden text-[11.5px] font-medium text-[#6E6E73] sm:block">
                Pick-Up &amp; Order Management
              </span>
            </div>
          </Link>

          {/* Center: Cleanly Spaced Desktop Navigation Links */}
          <LayoutGroup id="navbar-primary-tabs">
            <div className="hidden items-center gap-2 lg:gap-5 md:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActiveLink(item.to);

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => handleNavClick(item.to)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
                      active
                        ? 'text-[#007AFF] font-semibold'
                        : 'text-[#3A3A3C] hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:hover:bg-white/[0.08] dark:hover:text-[#F5F5F7]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="active-nav-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full bg-[#007AFF]/[0.10] ring-1 ring-[#007AFF]/20 dark:bg-[#0A84FF]/[0.16] dark:ring-[#0A84FF]/30"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {(isLoggedIn || isGuestActive) && <Icon className="h-4 w-4" />}
                      <span>{item.label}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </LayoutGroup>

          {/* Right: Desktop 2-Mode Theme Switcher (Glass & Dark) + User Profile/Logout OR Public Auth CTAs */}
          <div className="hidden items-center gap-2.5 md:flex lg:gap-3">
            <ThemeSwitcher layoutId="theme-switcher-pill" />

            {isLoggedIn ? (
              <>
                <Link
                  to="/profile"
                  aria-current={isProfileActive ? 'page' : undefined}
                  title="View and edit profile"
                  className={`flex items-center gap-2.5 rounded-full border py-1.5 pr-3.5 pl-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.97] focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none ${
                    isProfileActive
                      ? 'border-[#007AFF]/35 bg-[#007AFF]/10 ring-2 ring-[#007AFF]/15'
                      : 'border-white/70 bg-white/80 shadow-[0_4px_12px_rgba(15,23,42,0.04)] hover:border-[#007AFF]/40 hover:bg-white hover:shadow-[0_10px_24px_-8px_rgba(0,122,255,0.18)] dark:hover:border-[#0A84FF]/50 dark:hover:shadow-[0_10px_24px_-8px_rgba(10,132,255,0.24)]'
                  }`}
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#007AFF]/10 text-[#007AFF]">
                    {isAdmin ? (
                      <ShieldCheck className="h-4 w-4 text-[#007AFF]" />
                    ) : (
                      <UserIcon className="h-4 w-4 text-[#007AFF]" />
                    )}
                  </div>
                  <span
                    className={`max-w-[145px] truncate text-[13.5px] font-semibold ${
                      isProfileActive ? 'text-[#007AFF]' : 'text-[#1D1D1F]'
                    }`}
                  >
                    {displayName}
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF]">
                    {isAdmin ? 'Admin' : 'Customer'}
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={signingOut}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/70 bg-white/80 px-3.5 py-2 text-[13.5px] font-semibold text-[#1D1D1F] shadow-[0_4px_12px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 hover:shadow-[0_8px_20px_-6px_rgba(244,63,94,0.22)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {signingOut ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                  <span>Logout</span>
                </button>
              </>
            ) : isGuestActive ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:text-amber-300">
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                  <span>Guest Mode</span>
                </span>
                <button
                  type="button"
                  onClick={handleGuestCreateAccount}
                  className="btn-apple-blue inline-flex items-center justify-center rounded-xl px-4 py-2 text-[13.5px] font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_12px_28px_-6px_rgba(0,122,255,0.45)] active:scale-[0.97]"
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={handleExitGuest}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/70 bg-white/80 px-3.5 py-2 text-[13px] font-semibold text-[#3A3A3C] shadow-[0_4px_12px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-slate-300 hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Exit Guest</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center rounded-xl border border-white/70 bg-white/80 px-4 py-2 text-[14px] font-semibold text-[#1D1D1F] shadow-[0_4px_12px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-[#007AFF]/40 hover:bg-white hover:shadow-[0_10px_24px_-8px_rgba(0,122,255,0.16)] dark:hover:border-[#0A84FF]/50 dark:hover:shadow-[0_10px_24px_-8px_rgba(10,132,255,0.24)] active:scale-[0.97]"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="btn-apple-blue inline-flex items-center justify-center rounded-xl px-4 py-2 text-[14px] font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_12px_28px_-6px_rgba(0,122,255,0.45)] active:scale-[0.97]"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>

          {/* Mobile Hamburger Controls (< md) */}
          <div className="flex items-center gap-2 md:hidden">
            {isGuestActive ? (
              <button
                type="button"
                onClick={handleGuestCreateAccount}
                className="btn-apple-blue inline-flex items-center justify-center rounded-xl px-3 py-1.5 text-xs font-semibold active:scale-[0.97]"
              >
                Sign Up
              </button>
            ) : (
              !isLoggedIn &&
              location.pathname !== '/login' && (
                <Link
                  to="/login"
                  className="btn-apple-blue inline-flex items-center justify-center rounded-xl px-3 py-1.5 text-xs font-semibold active:scale-[0.97]"
                >
                  Sign In
                </Link>
              )
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/70 bg-white/80 text-[#1D1D1F] shadow-2xs transition-all hover:bg-white active:scale-[0.97]"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </nav>
      </header>

      {/* Spring-Animated Slide-Over Mobile Frosted-Glass Drawer (< md) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              key="mobile-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
              className={`fixed inset-0 z-50 backdrop-blur-sm md:hidden print:hidden ${
                theme === 'dark' ? 'bg-slate-950/55' : 'bg-sky-950/20'
              }`}
            />

            <motion.aside
              key="mobile-drawer-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              data-testid="mobile-nav-drawer"
              initial={
                prefersReducedMotion ? { opacity: 0 } : { x: '104%', opacity: 0.9 }
              }
              animate={{ x: 0, opacity: 1 }}
              exit={
                prefersReducedMotion ? { opacity: 0 } : { x: '104%', opacity: 0.9 }
              }
              transition={SPRING_SNAPPY}
              className={`fixed inset-y-2.5 right-2.5 z-50 flex w-[min(320px,calc(100vw-20px))] flex-col justify-between overflow-y-auto rounded-3xl p-5 backdrop-blur-2xl backdrop-saturate-150 transition-colors duration-200 md:hidden print:hidden ${
                theme === 'dark'
                  ? 'border border-white/10 bg-[#0B1220]/92 text-white shadow-[0_24px_64px_rgba(0,0,0,0.60)]'
                  : 'border border-white/90 bg-white/82 text-slate-900 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.18)]'
              }`}
            >
              <div className="min-w-0">
                <div
                  className={`flex items-center justify-between gap-2 border-b pb-4 ${
                    theme === 'dark' ? 'border-white/10' : 'border-slate-200/80'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_6px_14px_rgba(0,122,255,0.28)]">
                      <Shirt className="h-4 w-4" />
                    </div>
                    <span
                      className={`font-display truncate text-sm font-bold tracking-tight ${
                        theme === 'dark' ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      FreshPress
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition active:scale-[0.97] ${
                      theme === 'dark'
                        ? 'border-white/12 bg-white/[0.08] text-slate-200 hover:bg-white/[0.14] hover:text-white'
                        : 'border-slate-200/80 bg-white/70 text-slate-800 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Mobile 2-Mode Theme Switcher (Glass & Dark) */}
                <div className="mt-4">
                  <span
                    className={`mb-1.5 block text-[10.5px] font-semibold uppercase tracking-wider ${
                      theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    Appearance
                  </span>
                  <ThemeSwitcher
                    layoutId="theme-switcher-pill-mobile"
                    showLabels
                    className="w-full"
                  />
                </div>

                {isGuestActive && (
                  <div
                    className={`mt-4 flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                      theme === 'dark'
                        ? 'border-amber-400/25 bg-amber-500/12'
                        : 'border-amber-300/75 bg-amber-50/85'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-semibold ${
                          theme === 'dark' ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        Guest Preview
                      </p>
                      <p
                        className={`truncate text-xs ${
                          theme === 'dark' ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        Read-only exploration
                      </p>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <Eye className="h-3 w-3" />
                      Guest Mode
                    </span>
                  </div>
                )}

                {isLoggedIn && (
                  <Link
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isProfileActive ? 'page' : undefined}
                    className={`mt-4 flex items-center justify-between gap-2 rounded-2xl border p-3 transition active:scale-[0.97] ${
                      isProfileActive
                        ? 'border-[#007AFF]/35 bg-[#007AFF]/12 ring-2 ring-[#007AFF]/15'
                        : theme === 'dark'
                          ? 'border-white/10 bg-white/[0.06] hover:bg-white/[0.10]'
                          : 'border-slate-200/80 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-semibold ${
                          theme === 'dark' ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {displayName}
                      </p>
                      {user?.email && (
                        <p
                          className={`truncate text-xs ${
                            theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {user.email}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 inline-flex items-center rounded-full bg-[#007AFF]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#38BDF8]">
                      {isAdmin ? 'Admin' : 'Customer'}
                    </span>
                  </Link>
                )}

                <div className="mt-4 space-y-1.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = isActiveLink(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => handleNavClick(item.to)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition active:scale-[0.97] ${
                          active
                            ? theme === 'dark'
                              ? 'border-[#0A84FF]/35 bg-[#0A84FF]/20 text-[#38BDF8]'
                              : 'border-[#007AFF]/25 bg-[#007AFF]/12 text-[#007AFF]'
                            : theme === 'dark'
                              ? 'border-white/[0.07] bg-white/[0.04] text-slate-100 hover:bg-white/[0.09] hover:text-white'
                              : 'border-slate-200/80 bg-white/70 text-slate-800 hover:bg-white hover:text-slate-900'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}

                  {isLoggedIn && (
                    <Link
                      to="/profile"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={isProfileActive ? 'page' : undefined}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition active:scale-[0.97] ${
                        isProfileActive
                          ? theme === 'dark'
                            ? 'border-[#0A84FF]/35 bg-[#0A84FF]/20 text-[#38BDF8]'
                            : 'border-[#007AFF]/25 bg-[#007AFF]/12 text-[#007AFF]'
                          : theme === 'dark'
                            ? 'border-white/[0.07] bg-white/[0.04] text-slate-100 hover:bg-white/[0.09] hover:text-white'
                            : 'border-slate-200/80 bg-white/70 text-slate-800 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      <UserIcon className="h-4 w-4 shrink-0" />
                      <span className="truncate">Profile</span>
                    </Link>
                  )}
                </div>
              </div>

              <div
                className={`mt-6 border-t pt-4 ${
                  theme === 'dark' ? 'border-white/10' : 'border-slate-200/80'
                }`}
              >
                {isLoggedIn ? (
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    disabled={signingOut}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ${
                      theme === 'dark'
                        ? 'border-rose-400/25 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                        : 'border-rose-200/90 bg-rose-50/90 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    {signingOut ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <LogOut className="h-4 w-4" />
                    )}
                    <span>Logout</span>
                  </button>
                ) : isGuestActive ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleGuestCreateAccount}
                      className="btn-apple-blue flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold active:scale-[0.97]"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>Create Account</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGuestSignIn}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition active:scale-[0.97] ${
                        theme === 'dark'
                          ? 'border-white/12 bg-white/[0.08] text-white hover:bg-white/[0.14]'
                          : 'border-slate-200/80 bg-white/70 text-slate-800 hover:bg-white'
                      }`}
                    >
                      <LogIn className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]" />
                      <span>Sign In</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExitGuest}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition active:scale-[0.97] ${
                        theme === 'dark'
                          ? 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                          : 'text-slate-600 hover:bg-slate-900/[0.05] hover:text-slate-900'
                      }`}
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Exit Guest</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <Link
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="btn-apple-blue flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold active:scale-[0.97]"
                    >
                      <LogIn className="h-4 w-4" />
                      <span>Sign In</span>
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition active:scale-[0.97] ${
                        theme === 'dark'
                          ? 'border-white/12 bg-white/[0.08] text-white hover:bg-white/[0.14]'
                          : 'border-slate-200/80 bg-white/70 text-slate-800 hover:bg-white'
                      }`}
                    >
                      <UserPlus className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]" />
                      <span>Create Account</span>
                    </Link>
                  </div>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

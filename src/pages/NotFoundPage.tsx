import { Link, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Compass,
  Home,
  LayoutDashboard,
  LogIn,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import PageTransition from '../components/ui/PageTransition';
import { useAuth } from '../context/AuthContext';
import { APPLE_EASE } from '../utils/motion';

export default function NotFoundPage() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const isLoggedIn = !loading && Boolean(user && profile);
  const dashboardRoute = profile?.role === 'admin' ? '/admin' : '/customer';

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Subtle Studio Radial Blue Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(0, 113, 227, 0.11), rgba(10, 132, 255, 0.04) 42%, transparent 72%)',
        }}
      />

      <Navbar />

      <PageTransition className="relative z-10 flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <motion.main
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.42, ease: APPLE_EASE }}
          className="glass-panel w-full max-w-[440px] rounded-[24px] p-6 text-center sm:p-8"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0071E3]/10 text-[#0071E3] ring-1 ring-[#0071E3]/20">
            <Compass className="h-7 w-7" />
          </div>

          <span className="glass-pill mt-4 inline-flex items-center rounded-full px-3 py-1 font-mono text-xs font-bold tracking-wider text-[#0071E3]">
            ERROR 404
          </span>

          <h1 className="font-display mt-3.5 text-2xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-3xl">
            Page Not Found
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
            We couldn&apos;t find the page you were looking for. It may have
            been moved, renamed, or the URL might be misspelled.
          </p>

          <p className="mt-4 break-all rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-2.5 font-mono text-xs text-[#6E6E73]">
            {location.pathname}
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {isLoggedIn ? (
              <>
                <Link
                  to={dashboardRoute}
                  className="btn-apple-blue inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold sm:w-auto"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Go to Dashboard
                </Link>
                <Link
                  to="/"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/90 px-5 py-2.5 text-sm font-semibold text-[#1D1D1F] transition hover:bg-white sm:w-auto"
                >
                  <Home className="h-4 w-4 text-[#0071E3]" />
                  Back to Home
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/"
                  className="btn-apple-blue inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold sm:w-auto"
                >
                  <Home className="h-4 w-4" />
                  Back to Home
                </Link>
                <Link
                  to="/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/90 px-5 py-2.5 text-sm font-semibold text-[#1D1D1F] transition hover:bg-white sm:w-auto"
                >
                  <LogIn className="h-4 w-4 text-[#0071E3]" />
                  Sign In
                </Link>
              </>
            )}
          </div>
        </motion.main>
      </PageTransition>
    </div>
  );
}

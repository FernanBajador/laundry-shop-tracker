import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Shirt,
} from 'lucide-react';
import PageTransition from '../components/ui/PageTransition';
import { useAuth } from '../context/AuthContext';
import { APPLE_EASE } from '../utils/motion';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const { user, profile, loading: authLoading, signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  if (!authLoading && user && profile) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : '/customer'} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setSubmitting(true);
    const { error } = await signIn(trimmedEmail, password);
    setSubmitting(false);

    if (error) {
      setErrorMessage(
        error.toLowerCase().includes('invalid login credentials')
          ? 'Incorrect email or password. Please check your credentials and try again.'
          : error,
      );
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-x-clip bg-[#F5F5F7] px-4 py-10 text-[#1D1D1F] sm:px-6 lg:px-8">
      {/* Subtle Studio Radial Blue Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(0, 113, 227, 0.12), rgba(10, 132, 255, 0.04) 42%, transparent 72%)',
        }}
      />

      <PageTransition className="relative z-10 mx-auto w-full max-w-[440px]">
        <div className="mb-5 flex justify-center">
          <Link
            to="/"
            className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#3A3A3C] transition hover:bg-white hover:text-[#1D1D1F]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#0071E3]" />
            Back to Home
          </Link>
        </div>

        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.42, ease: APPLE_EASE }}
          className="glass-panel w-full max-w-[440px] rounded-[24px] p-6 sm:p-8"
        >
          <div className="text-center">
            <Link
              to="/"
              className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b from-[#1B8DFF] to-[#0066E3] text-white shadow-[0_8px_20px_rgba(0,113,227,0.30),inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:brightness-105"
              aria-label="FreshPress Home"
            >
              <Shirt className="h-6 w-6" />
            </Link>
            <h1 className="font-display mt-4 text-2xl font-extrabold tracking-[-0.03em] text-[#1D1D1F]">
              Sign in to FreshPress
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#3A3A3C]">
              Schedule pick-ups and track every wash &amp; dry stage in real time.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200/90 bg-rose-50/90 px-3.5 py-3 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold uppercase tracking-wider text-[#3A3A3C]"
              >
                Email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="block w-full rounded-xl border border-slate-200/90 bg-white/90 py-2.5 pr-3.5 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold uppercase tracking-wider text-[#3A3A3C]"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="block w-full rounded-xl border border-slate-200/90 bg-white/90 py-2.5 pr-10 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[#6E6E73] transition hover:bg-slate-100 hover:text-[#1D1D1F]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || authLoading}
              className="btn-apple-blue mt-2 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold focus:ring-2 focus:ring-[#0071E3]/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#3A3A3C]">
            New to FreshPress?{' '}
            <Link
              to="/register"
              className="font-semibold text-[#0071E3] transition hover:text-[#005BB5] hover:underline"
            >
              Create an account
            </Link>
          </p>
        </motion.div>
      </PageTransition>
    </div>
  );
}

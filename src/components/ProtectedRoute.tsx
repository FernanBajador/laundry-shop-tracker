import { useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldBan,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/database';
import { formatShortDate } from '../utils/orders';

interface ProtectedRouteProps {
  allowedRoles?: UserRole | UserRole[];
  allowGuest?: boolean;
  children: ReactNode;
}

export default function ProtectedRoute({
  allowedRoles,
  allowGuest = false,
  children,
}: ProtectedRouteProps) {
  const {
    user,
    profile,
    loading,
    profileError,
    isGuest,
    refreshProfile,
    signOut,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const handleBlockedSignOut = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
    navigate('/login', { replace: true });
  };

  const handleCheckStatus = async () => {
    setCheckingStatus(true);
    await refreshProfile();
    setCheckingStatus(false);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-transparent px-4">
        <Loader2 className="h-9 w-9 animate-spin text-[#007AFF]" />
        <p className="mt-3 text-sm font-medium text-[#3A3A3C]">
          Verifying your FreshPress session...
        </p>
      </div>
    );
  }

  if (!user) {
    if (allowGuest && isGuest) {
      return <>{children}</>;
    }
    if (isGuest) {
      return <Navigate to="/customer" state={{ from: location }} replace />;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-transparent px-4">
        <div className="glass-panel w-full max-w-md rounded-3xl p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            Unable to load your profile
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            {profileError ??
              'Your account is signed in, but no matching profile record was found yet.'}
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Immediate blocked-account lockout before any protected route renders
  if (profile.is_blocked) {
    return (
      <div className="flex min-h-screen items-center justify-center overflow-x-clip bg-transparent px-4 py-10 text-[#1D1D1F]">
        <div
          role="alert"
          className="glass-panel glass-panel-dense w-full max-w-md rounded-3xl p-6 text-center sm:p-8"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 ring-1 ring-inset ring-rose-500/20">
            <ShieldBan className="h-7 w-7" />
          </div>

          <h1 className="font-display mt-4 text-2xl font-extrabold tracking-[-0.025em] text-[#1D1D1F]">
            Account Suspended
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
            Your FreshPress account has been restricted by an administrator and
            cannot access booking or order tracking pages right now.
          </p>

          {profile.blocked_reason?.trim() && (
            <div className="mt-5 rounded-2xl border border-rose-200/85 bg-rose-50/80 px-4 py-3.5 text-left">
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-rose-700">
                Suspension Reason
              </span>
              <p className="mt-1 break-words text-sm font-medium leading-relaxed text-[#1D1D1F]">
                {profile.blocked_reason.trim()}
              </p>
              {profile.blocked_at && (
                <p className="mt-1.5 text-[11px] text-[#6E6E73] tabular-nums">
                  Updated {formatShortDate(profile.blocked_at)}
                </p>
              )}
            </div>
          )}

          <div className="glass-subcard mt-5 rounded-2xl px-4 py-3 text-xs leading-relaxed text-[#3A3A3C]">
            If you believe this is a mistake or need to settle an outstanding
            balance, please contact{' '}
            <strong className="font-semibold text-[#1D1D1F]">
              FreshPress Laundry Shop
            </strong>{' '}
            (Mati City, Davao Oriental &middot; Mon&ndash;Sun, 8:00 AM&ndash;8:00
            PM) to restore your account.
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => void handleCheckStatus()}
              disabled={checkingStatus || signingOut}
              className="glass-pill inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 text-[#007AFF] ${
                  checkingStatus ? 'animate-spin' : ''
                }`}
              />
              <span>{checkingStatus ? 'Checking...' : 'Check Status'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleBlockedSignOut()}
              disabled={signingOut || checkingStatus}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-rose-500 to-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(225,29,72,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] transition hover:brightness-105 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {signingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (allowedRoles) {
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    if (!roles.includes(profile.role)) {
      return (
        <Navigate
          to="/unauthorized"
          state={{ from: location.pathname }}
          replace
        />
      );
    }
  }

  return <>{children}</>;
}

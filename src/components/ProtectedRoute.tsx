import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/database';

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

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <Loader2 className="h-9 w-9 animate-spin text-sky-600" />
        <p className="mt-3 text-sm font-medium text-slate-600">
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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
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

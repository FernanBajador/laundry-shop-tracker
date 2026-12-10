import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  LayoutDashboard,
  LogIn,
  ShieldAlert,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

interface UnauthorizedLocationState {
  from?: string;
}

export default function UnauthorizedPage() {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  const state = location.state as UnauthorizedLocationState | null;

  const isLoggedIn = !loading && Boolean(user && profile);
  const isAdmin = profile?.role === 'admin';
  const dashboardRoute = isAdmin ? '/admin' : '/customer';

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F5F5F7]">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80">
            <ShieldAlert className="h-7 w-7" />
          </div>

          <span className="mt-4 inline-flex items-center rounded-full bg-amber-50 px-3 py-1 font-mono text-xs font-bold tracking-wider text-amber-800 ring-1 ring-inset ring-amber-600/20">
            ERROR 403 &middot; UNAUTHORIZED
          </span>

          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Access Restricted
          </h1>

          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {isLoggedIn
              ? `Your current account role (${isAdmin ? 'Admin' : 'Customer'}) does not have permission to access this page.`
              : 'You need the appropriate account permissions to view this page.'}
          </p>

          {state?.from && (
            <p className="mt-3 break-all rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500">
              {state.from}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {isLoggedIn ? (
              <>
                <Link
                  to={dashboardRoute}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700 sm:w-auto"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Go to Dashboard
                </Link>
                <Link
                  to="/"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto"
                >
                  <Home className="h-4 w-4" />
                  Back to Home
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700 sm:w-auto"
                >
                  <LogIn className="h-4 w-4" />
                  Sign In
                </Link>
                <Link
                  to="/"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto"
                >
                  <Home className="h-4 w-4" />
                  Back to Home
                </Link>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

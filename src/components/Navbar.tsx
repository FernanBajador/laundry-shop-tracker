import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PackageSearch,
  ShieldCheck,
  Shirt,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard },
  { label: 'Order Queue', to: '/admin/orders', icon: ClipboardList },
  { label: 'Services', to: '/admin/services', icon: Sparkles },
];

const CUSTOMER_NAV_ITEMS: NavItem[] = [
  { label: 'My Orders', to: '/customer', icon: PackageSearch },
  { label: 'Book Laundry', to: '/customer/book', icon: Shirt },
];

export default function Navbar() {
  const { profile, user, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isAdmin = profile?.role === 'admin';
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : CUSTOMER_NAV_ITEMS;
  const homeRoute = isAdmin ? '/admin' : '/customer';
  const displayName = profile?.full_name || user?.email || 'Account';

  const isActiveLink = (to: string) => {
    const [path, hash] = to.split('#');
    if (hash) {
      return location.pathname === path && location.hash === `#${hash}`;
    }
    return location.pathname === path && !location.hash;
  };

  const isProfileActive = isActiveLink('/profile');

  const handleLogout = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
    setMobileMenuOpen(false);
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
      <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" aria-label="Primary">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand */}
          <Link
            to={homeRoute}
            className="flex min-w-0 items-center gap-2.5 focus:outline-none"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <Shirt className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="block truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                FreshPress Laundry Tracker
              </span>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Pick-Up &amp; Order Management
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActiveLink(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-sky-50 text-sky-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Desktop User Profile + Role Badge + Logout */}
          <div className="hidden items-center gap-3 md:flex">
            <Link
              to="/profile"
              aria-current={isProfileActive ? 'page' : undefined}
              title="View and edit profile"
              className={`flex items-center gap-2.5 rounded-full border py-1 pr-3 pl-2.5 transition focus:ring-2 focus:ring-sky-500/30 focus:outline-none ${
                isProfileActive
                  ? 'border-sky-300 bg-sky-50 ring-2 ring-sky-500/20'
                  : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100'
              }`}
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-600 shadow-xs">
                {isAdmin ? (
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                ) : (
                  <UserIcon className="h-4 w-4 text-sky-600" />
                )}
              </div>
              <span
                className={`max-w-[150px] truncate text-sm font-semibold ${
                  isProfileActive ? 'text-sky-800' : 'text-slate-800'
                }`}
              >
                {displayName}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                  isAdmin
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-sky-100 text-sky-700'
                }`}
              >
                {isAdmin ? 'Admin' : 'Customer'}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {signingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Logout
            </button>
          </div>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* Mobile Collapsible Menu */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pt-3 pb-4 shadow-sm md:hidden">
          <Link
            to="/profile"
            onClick={() => setMobileMenuOpen(false)}
            aria-current={isProfileActive ? 'page' : undefined}
            className={`mb-3 flex items-center justify-between rounded-xl border px-3 py-2.5 transition ${
              isProfileActive
                ? 'border-sky-300 bg-sky-50 ring-2 ring-sky-500/15'
                : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100'
            }`}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
              {user?.email && (
                <p className="truncate text-xs text-slate-500">{user.email}</p>
              )}
            </div>
            <span
              className={`ml-2 shrink-0 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isAdmin
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-sky-100 text-sky-700'
              }`}
            >
              {isAdmin ? 'Admin' : 'Customer'}
            </span>
          </Link>

          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActiveLink(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-sky-50 text-sky-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <Link
              to="/profile"
              onClick={() => setMobileMenuOpen(false)}
              aria-current={isProfileActive ? 'page' : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isProfileActive
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <UserIcon className="h-4 w-4" />
              Profile
            </Link>
          </div>

          <div className="mt-3 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={signingOut}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {signingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              Logout
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

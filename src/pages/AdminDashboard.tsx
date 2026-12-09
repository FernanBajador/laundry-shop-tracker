import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Database,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';

export default function AdminDashboard() {
  const { user, profile: contextProfile, refreshProfile } = useAuth();
  const [liveProfile, setLiveProfile] = useState<Profile | null>(contextProfile);
  const [fetching, setFetching] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const loadLiveProfile = useCallback(async () => {
    if (!user) return;
    setFetching(true);
    setFetchError(null);

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, phone, default_address, role, created_at')
      .eq('id', user.id)
      .single();

    if (error) {
      setFetchError(error.message);
    } else {
      setLiveProfile(data);
    }
    setFetching(false);
  }, [user]);

  useEffect(() => {
    void loadLiveProfile();
  }, [loadLiveProfile]);

  const handleRefresh = async () => {
    await Promise.all([loadLiveProfile(), refreshProfile()]);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin Workspace
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Welcome, {liveProfile?.full_name ?? 'Admin'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Role-based access control and live Supabase profile verification are active.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={fetching}
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
          >
            {fetching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Refresh Profile
          </button>
        </div>

        {/* Live Profile & RLS Verification Card */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Supabase Profile &amp; RLS Status
                </h2>
                <p className="text-xs text-slate-500">
                  Fetched directly from <code className="font-mono">public.profiles</code>
                </p>
              </div>
            </div>

            {fetchError ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                <AlertCircle className="h-3.5 w-3.5" />
                Query Error
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected &amp; Verified
              </span>
            )}
          </div>

          {fetchError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{fetchError}</span>
            </div>
          ) : fetching && !liveProfile ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-sky-600" />
            </div>
          ) : (
            liveProfile && (
              <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Full Name
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900">
                    {liveProfile.full_name}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <Mail className="h-3.5 w-3.5" />
                    Auth Email
                  </dt>
                  <dd className="mt-1 truncate text-sm font-semibold text-slate-900">
                    {user?.email ?? '—'}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Role
                  </dt>
                  <dd className="mt-1">
                    <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-indigo-700">
                      {liveProfile.role}
                    </span>
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <Phone className="h-3.5 w-3.5" />
                    Phone
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">
                    {liveProfile.phone || 'Not set'}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    Default Address
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">
                    {liveProfile.default_address || 'Not set'}
                  </dd>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <Calendar className="h-3.5 w-3.5" />
                    Member Since
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-slate-800">
                    {new Date(liveProfile.created_at).toLocaleString()}
                  </dd>
                </div>
              </dl>
            )
          )}
        </section>

        {/* Starter Placeholders for Next Sprints */}
        <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div
            id="queue"
            className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-5"
          >
            <div className="flex items-center gap-2 text-slate-800">
              <ClipboardList className="h-5 w-5 text-indigo-600" />
              <h3 className="text-sm font-semibold">Order Queue &amp; Status Pipeline</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Ready for admin order management, rider assignment, and live Shopee-style status
              updates across all 8 laundry stages.
            </p>
          </div>

          <div
            id="services"
            className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-5"
          >
            <div className="flex items-center gap-2 text-slate-800">
              <Sparkles className="h-5 w-5 text-sky-600" />
              <h3 className="text-sm font-semibold">Service Catalog &amp; KPI Summary</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Ready to connect to <code className="font-mono">laundry_dashboard_summary</code>{' '}
              and manage laundry service pricing and categories.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

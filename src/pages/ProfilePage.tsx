import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { formatShortDate } from '../utils/orders';

const MAX_NAME_LENGTH = 120;
const MAX_PHONE_LENGTH = 30;
const MAX_ADDRESS_LENGTH = 500;

interface ProfileLocationState {
  from?: string;
}

interface FormFieldErrors {
  fullName?: string;
  phone?: string;
}

function validatePhoneNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Allow digits, spaces, hyphens, parentheses, and optional leading +
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) {
    return 'Phone number may only contain digits, spaces, hyphens, parentheses, or a leading +.';
  }

  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return 'Enter a valid phone number (e.g., 0917-123-4567 or +63 917 123 4567).';
  }

  // If formatted like a Philippine mobile prefix, enforce standard length
  if (trimmed.startsWith('09') && digitsOnly.length !== 11) {
    return 'Philippine mobile numbers starting with 09 must have 11 digits (e.g., 0917-123-4567).';
  }
  if (trimmed.startsWith('+63') && digitsOnly.startsWith('639') && digitsOnly.length !== 12) {
    return 'Philippine mobile numbers starting with +63 9 must have 12 digits (e.g., +63 917 123 4567).';
  }

  return null;
}

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const location = useLocation();
  const locationState = location.state as ProfileLocationState | null;

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [defaultAddress, setDefaultAddress] = useState(
    profile?.default_address ?? '',
  );

  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Keep form synced whenever the persisted profile record changes
  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setPhone(profile.phone ?? '');
    setDefaultAddress(profile.default_address ?? '');
  }, [profile]);

  const isAdmin = profile?.role === 'admin';
  const cameFromBooking =
    !isAdmin && locationState?.from === '/customer/book';
  const backRoute = cameFromBooking
    ? '/customer/book'
    : isAdmin
      ? '/admin'
      : '/customer';
  const backLabel = cameFromBooking
    ? 'Back to Book Laundry'
    : isAdmin
      ? 'Back to Admin Overview'
      : 'Back to My Orders';

  const hasUnsavedChanges =
    fullName.trim() !== (profile?.full_name ?? '').trim() ||
    phone.trim() !== (profile?.phone ?? '').trim() ||
    defaultAddress.trim() !== (profile?.default_address ?? '').trim();

  const handleReset = () => {
    setFullName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
    setDefaultAddress(profile?.default_address ?? '');
    setFieldErrors({});
    setSaveError(null);
    setSaveSuccess(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaveError(null);
    setSaveSuccess(null);

    if (!user || !profile) {
      setSaveError('Your session expired. Please sign in again.');
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedAddress = defaultAddress.trim();

    const nextErrors: FormFieldErrors = {};
    if (!trimmedName) {
      nextErrors.fullName = 'Full name is required.';
    }

    const phoneValidationError = validatePhoneNumber(trimmedPhone);
    if (phoneValidationError) {
      nextErrors.phone = phoneValidationError;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: trimmedName,
        phone: trimmedPhone.length > 0 ? trimmedPhone : null,
        default_address: trimmedAddress.length > 0 ? trimmedAddress : null,
      })
      .eq('id', user.id);

    if (error) {
      setSaving(false);
      setSaveError(`Unable to save profile changes: ${error.message}`);
      return;
    }

    await refreshProfile();

    setFullName(trimmedName);
    setPhone(trimmedPhone);
    setDefaultAddress(trimmedAddress);
    setSaving(false);
    setSaveSuccess(
      'Profile saved! Your updated name and default pick-up address are now active.',
    );
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Top Back Link & Page Title */}
        <div>
          <Link
            to={backRoute}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 transition hover:text-sky-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isAdmin
                  ? 'bg-indigo-100 text-indigo-700'
                  : 'bg-sky-100 text-sky-700'
              }`}
            >
              {isAdmin ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <UserIcon className="h-3.5 w-3.5" />
              )}
              Account Settings
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Profile &amp; Default Address
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your contact information and default pick-up/delivery address
            for faster laundry bookings.
          </p>
        </div>

        {/* Main 2-Column Layout */}
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT COLUMN: Account Overview (Read-Only) */}
          <section
            aria-label="Account Overview"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-2xs ${
                  isAdmin
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'bg-sky-50 text-sky-600'
                }`}
              >
                {isAdmin ? (
                  <ShieldCheck className="h-6 w-6" />
                ) : (
                  <UserIcon className="h-6 w-6" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-slate-900">
                  {profile?.full_name || user?.email || 'Account'}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isAdmin
                        ? 'bg-indigo-100 text-indigo-700'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {isAdmin ? 'Admin' : 'Customer'}
                  </span>
                </div>
              </div>
            </div>

            <dl className="mt-4 space-y-4">
              {/* Auth Email (Read-Only) */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <dt className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    Email Address
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold normal-case text-slate-500 ring-1 ring-slate-200">
                    <Lock className="h-2.5 w-2.5" />
                    Read-only
                  </span>
                </dt>
                <dd className="mt-1.5 break-all text-sm font-semibold text-slate-900">
                  {user?.email ?? '—'}
                </dd>
              </div>

              {/* Member Since */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Member Since
                </dt>
                <dd className="mt-1.5 text-sm font-semibold text-slate-900">
                  {profile?.created_at ? (
                    <time dateTime={profile.created_at}>
                      {formatShortDate(profile.created_at)}
                    </time>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>

              {/* Role Details */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  Account Role
                </dt>
                <dd className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {isAdmin
                    ? 'Administrator access to shop operations, order queue management, and service catalog.'
                    : 'Customer access to book laundry services, track live orders, and review completed orders.'}
                </dd>
              </div>
            </dl>
          </section>

          {/* RIGHT COLUMN: Editable Profile Form */}
          <section
            aria-label="Edit Profile Details"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7"
          >
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-slate-900">
                Personal &amp; Pick-Up Information
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Changes update your profile immediately across the navigation
                bar and booking checkout.
              </p>
            </div>

            {saveSuccess && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <p>{saveSuccess}</p>
                  {cameFromBooking && (
                    <Link
                      to="/customer/book"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                    >
                      Return to Book Laundry &rarr;
                    </Link>
                  )}
                </div>
              </div>
            )}

            {saveError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{saveError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="mt-5 space-y-5"
            >
              {/* Full Name */}
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600"
                >
                  <UserIcon className="h-3.5 w-3.5 text-sky-600" />
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="profile-full-name"
                  type="text"
                  required
                  maxLength={MAX_NAME_LENGTH}
                  disabled={saving}
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                    setSaveSuccess(null);
                  }}
                  placeholder="e.g., Juan Dela Cruz"
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  className={`mt-1.5 block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                    fieldErrors.fullName
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-sky-500 focus:ring-sky-500/20'
                  }`}
                />
                {fieldErrors.fullName && (
                  <p
                    role="alert"
                    className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-rose-600"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.fullName}</span>
                  </p>
                )}
              </div>

              {/* Phone Number */}
              <div>
                <label
                  htmlFor="profile-phone"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600"
                >
                  <Phone className="h-3.5 w-3.5 text-sky-600" />
                  Phone Number{' '}
                  <span className="font-normal normal-case text-slate-400">
                    (optional)
                  </span>
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={MAX_PHONE_LENGTH}
                  disabled={saving}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                    setSaveSuccess(null);
                  }}
                  placeholder="e.g., 0917-123-4567 or +63 917 123 4567"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  className={`mt-1.5 block w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                    fieldErrors.phone
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-sky-500 focus:ring-sky-500/20'
                  }`}
                />
                {fieldErrors.phone ? (
                  <p
                    role="alert"
                    className="mt-1.5 flex items-start gap-1 text-xs font-semibold text-rose-600"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.phone}</span>
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Used by our rider or shop staff to coordinate pick-up and
                    delivery.
                  </p>
                )}
              </div>

              {/* Default Pick-Up / Delivery Address */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="profile-default-address"
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600"
                  >
                    <MapPin className="h-3.5 w-3.5 text-sky-600" />
                    Default Pick-Up / Delivery Address{' '}
                    <span className="font-normal normal-case text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">
                    {defaultAddress.length}/{MAX_ADDRESS_LENGTH}
                  </span>
                </div>
                <textarea
                  id="profile-default-address"
                  rows={3}
                  maxLength={MAX_ADDRESS_LENGTH}
                  disabled={saving}
                  value={defaultAddress}
                  onChange={(e) => {
                    setDefaultAddress(e.target.value);
                    setSaveSuccess(null);
                  }}
                  placeholder="House/Unit No., Building, Street, Barangay, City, Landmark"
                  className="mt-1.5 block w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Automatically pre-fills the pick-up address whenever you book
                  a Pick-Up &amp; Delivery order.
                </p>
              </div>

              {/* Form Actions */}
              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end">
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleReset}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Discard Changes
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700 focus:ring-2 focus:ring-sky-500 focus:ring-offset-1 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Saving Changes...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Save Profile
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}

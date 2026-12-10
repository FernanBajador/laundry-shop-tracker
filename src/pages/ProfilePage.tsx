import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
import PageTransition from '../components/ui/PageTransition';
import { useToast } from '../components/ui/ToastProvider';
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

function getMonogramInitials(
  fullName: string | null | undefined,
  email: string | null | undefined,
): string {
  const cleanName = (fullName ?? '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = (email ?? '').trim();
  if (cleanEmail) {
    return cleanEmail.slice(0, 2).toUpperCase();
  }
  return 'FP';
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
  if (
    trimmed.startsWith('+63') &&
    digitsOnly.startsWith('639') &&
    digitsOnly.length !== 12
  ) {
    return 'Philippine mobile numbers starting with +63 9 must have 12 digits (e.g., +63 917 123 4567).';
  }

  return null;
}

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();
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
  const cameFromBooking = !isAdmin && locationState?.from === '/customer/book';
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

  const monogram = useMemo(
    () => getMonogramInitials(profile?.full_name, user?.email),
    [profile?.full_name, user?.email],
  );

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
      const msg = 'Your session expired. Please sign in again.';
      setSaveError(msg);
      toast.error('Session Expired', msg);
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
      const errMsg = `Unable to save profile changes: ${error.message}`;
      setSaveError(errMsg);
      toast.error('Save Failed', error.message);
      return;
    }

    await refreshProfile();

    setFullName(trimmedName);
    setPhone(trimmedPhone);
    setDefaultAddress(trimmedAddress);
    setSaving(false);
    const successMsg =
      'Profile saved! Your updated name and default pick-up address are now active.';
    setSaveSuccess(successMsg);
    toast.success(
      'Profile Updated',
      'Your contact information and default pick-up address have been saved.',
    );
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent pb-16 text-[#1D1D1F]">
      <Navbar />

      <PageTransition>
        <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%]">
          <div className="mx-auto max-w-[760px]">
            {/* Top Back Link */}
            <div className="mb-4">
              <Link
                to={backRoute}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007AFF] transition hover:text-[#0066D6] active:scale-[0.97]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </Link>
            </div>

            {/* Centered Theme-Adaptive Profile Panel */}
            <section
              aria-label="User Profile"
              className="glass-panel glass-panel-dense rounded-3xl p-6 sm:p-8"
            >
              {/* Top Identity Header */}
              <div className="flex flex-col gap-5 border-b border-slate-200/75 pb-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  {/* Apple-Style Circular Monogram Avatar */}
                  <div
                    aria-hidden="true"
                    className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full font-display text-xl font-bold tracking-tight shadow-[0_10px_24px_rgba(15,23,42,0.10),inset_0_1px_0_rgba(255,255,255,0.4)] ring-4 ring-white/80 sm:h-[72px] sm:w-[72px] sm:text-2xl ${
                      isAdmin
                        ? 'bg-gradient-to-b from-[#0A84FF] to-[#0071E3] text-white'
                        : 'bg-gradient-to-b from-slate-700 to-[#1D1D1F] text-white'
                    }`}
                  >
                    {monogram}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-display truncate text-xl font-extrabold tracking-[-0.02em] text-[#1D1D1F] sm:text-2xl">
                        {profile?.full_name || user?.email || 'Account'}
                      </h1>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isAdmin
                            ? 'bg-[#0071E3]/12 text-[#0071E3] ring-1 ring-inset ring-[#0071E3]/25'
                            : 'glass-pill text-[#3A3A3C]'
                        }`}
                      >
                        {isAdmin ? (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        ) : (
                          <UserIcon className="h-3.5 w-3.5 text-[#6E6E73]" />
                        )}
                        {isAdmin ? 'Admin' : 'Customer'}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#3A3A3C] sm:text-sm">
                      <span className="inline-flex min-w-0 items-center gap-1.5 break-all">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                        <span>{user?.email ?? '—'}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200/80 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#6E6E73]">
                        <Lock className="h-2.5 w-2.5" />
                        Read-only
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Read-Only Account Metadata Strip */}
              <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200/75 bg-white/75 p-3.5">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    <Calendar className="h-3.5 w-3.5 text-[#0071E3]" />
                    Member Since
                  </dt>
                  <dd className="mt-1.5 font-sans text-sm font-semibold text-[#1D1D1F] tabular-nums">
                    {profile?.created_at ? (
                      <time dateTime={profile.created_at}>
                        {formatShortDate(profile.created_at)}
                      </time>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>

                <div className="rounded-2xl border border-slate-200/75 bg-white/75 p-3.5">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0071E3]" />
                    Account Access
                  </dt>
                  <dd className="mt-1.5 text-xs leading-relaxed text-[#3A3A3C]">
                    {isAdmin
                      ? 'Administrator access to operations, order queue, and service catalog.'
                      : 'Customer access to book laundry, track live orders, and submit reviews.'}
                  </dd>
                </div>
              </dl>

              {/* Inline Booking Return Confirmation or Error Banner */}
              {saveSuccess && cameFromBooking && (
                <div
                  role="status"
                  className="mt-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200/90 bg-emerald-50/85 px-4 py-3 text-sm font-medium text-emerald-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0 flex-1">
                    <p>{saveSuccess}</p>
                    <Link
                      to="/customer/book"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                    >
                      Return to Book Laundry &rarr;
                    </Link>
                  </div>
                </div>
              )}

              {saveError && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200/90 bg-rose-50/85 px-4 py-3 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* Editable Account Details Form */}
              <div className="mt-6 border-t border-slate-200/75 pt-6">
                <div>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    Personal &amp; Pick-Up Information
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#3A3A3C]">
                    Update your contact details and default address used across
                    bookings and deliveries.
                  </p>
                </div>

                <form
                  onSubmit={(e) => void handleSubmit(e)}
                  noValidate
                  className="mt-5 space-y-5"
                >
                  {/* Full Name */}
                  <div>
                    <label
                      htmlFor="profile-full-name"
                      className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3A3A3C]"
                    >
                      <UserIcon className="h-3.5 w-3.5 text-[#0071E3]" />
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
                        setFieldErrors((prev) => ({
                          ...prev,
                          fullName: undefined,
                        }));
                        setSaveSuccess(null);
                      }}
                      placeholder="e.g., Juan Dela Cruz"
                      aria-invalid={Boolean(fieldErrors.fullName)}
                      className={`mt-1.5 block w-full rounded-2xl border bg-white/85 px-4 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                        fieldErrors.fullName
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/25'
                          : 'border-slate-200/90 focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/30'
                      }`}
                    />
                    {fieldErrors.fullName && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600"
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
                      className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3A3A3C]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#0071E3]" />
                      Phone Number{' '}
                      <span className="font-normal normal-case text-[#6E6E73]">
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
                        setFieldErrors((prev) => ({
                          ...prev,
                          phone: undefined,
                        }));
                        setSaveSuccess(null);
                      }}
                      placeholder="e.g., 0917-123-4567 or +63 917 123 4567"
                      aria-invalid={Boolean(fieldErrors.phone)}
                      className={`mt-1.5 block w-full rounded-2xl border bg-white/85 px-4 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                        fieldErrors.phone
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/25'
                          : 'border-slate-200/90 focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/30'
                      }`}
                    />
                    {fieldErrors.phone ? (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-rose-600"
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{fieldErrors.phone}</span>
                      </p>
                    ) : (
                      <p className="mt-1.5 text-xs text-[#6E6E73]">
                        Used by our rider or shop staff to coordinate pick-up
                        and delivery.
                      </p>
                    )}
                  </div>

                  {/* Default Pick-Up / Delivery Address */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="profile-default-address"
                        className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3A3A3C]"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#0071E3]" />
                        Default Pick-Up / Delivery Address{' '}
                        <span className="font-normal normal-case text-[#6E6E73]">
                          (optional)
                        </span>
                      </label>
                      <span className="font-sans text-[11px] text-[#6E6E73] tabular-nums">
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
                      className="mt-1.5 block w-full resize-y rounded-2xl border border-slate-200/90 bg-white/85 px-4 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    />
                    <p className="mt-1.5 text-xs text-[#6E6E73]">
                      Automatically pre-fills the pick-up address whenever you
                      book a Pick-Up &amp; Delivery order.
                    </p>
                  </div>

                  {/* Form Actions */}
                  <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200/75 pt-5 sm:flex-row sm:items-center sm:justify-end">
                    {hasUnsavedChanges && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleReset}
                        className="glass-pill inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                      >
                        <RotateCcw className="h-4 w-4 text-[#6E6E73]" />
                        Discard Changes
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={saving}
                      className="btn-apple-blue inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold focus:ring-2 focus:ring-[#0071E3]/40 focus:ring-offset-1 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Saving Changes...
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          Save Changes
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </section>
          </div>
        </main>
      </PageTransition>
    </div>
  );
}

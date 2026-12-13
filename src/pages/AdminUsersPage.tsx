import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Calendar,
  Filter,
  Lock,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import PageTransition from '../components/ui/PageTransition';
import {
  CardSkeleton,
  StatSkeleton,
  TableRowSkeleton,
} from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type { OrderStatus, Profile, UserRole } from '../types/database';
import {
  FADE_UP_ITEM,
  SPRING_SNAPPY,
  STAGGER_CONTAINER,
} from '../utils/motion';
import { formatPHP, formatShortDate } from '../utils/orders';

interface OrderSummaryRow {
  id: string;
  customer_id: string;
  status: OrderStatus;
  total_amount: number | string;
}

interface UserDirectoryRow extends Profile {
  totalOrders: number;
  completedSpend: number;
}

interface PendingRoleChange {
  targetUser: UserDirectoryRow;
  nextRole: UserRole;
}

type RoleFilterValue = 'all' | 'customer' | 'admin';

function getInitials(fullName: string | null | undefined): string {
  const cleaned = (fullName ?? '').trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export default function AdminUsersPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [users, setUsers] = useState<UserDirectoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilterValue>('all');

  // Role change confirmation modal state
  const [pendingRoleChange, setPendingRoleChange] =
    useState<PendingRoleChange | null>(null);
  const [updatingRole, setUpdatingRole] = useState(false);

  const fetchDirectoryData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const [profilesRes, ordersRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, phone, default_address, role, created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select('id, customer_id, status, total_amount'),
      ]);

      if (profilesRes.error) {
        toast.error('Failed to Load Users', profilesRes.error.message);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (ordersRes.error) {
        toast.error(
          'Order Metrics Unavailable',
          `Loaded user profiles, but order summaries could not be fetched: ${ordersRes.error.message}`,
        );
      }

      // Aggregate per-user total orders and completed spend in memory
      const orderMetricsByCustomer = new Map<
        string,
        { totalOrders: number; completedSpend: number }
      >();

      for (const order of (ordersRes.data ?? []) as OrderSummaryRow[]) {
        const current = orderMetricsByCustomer.get(order.customer_id) ?? {
          totalOrders: 0,
          completedSpend: 0,
        };
        current.totalOrders += 1;
        if (order.status === 'completed') {
          current.completedSpend += Number(order.total_amount) || 0;
        }
        orderMetricsByCustomer.set(order.customer_id, current);
      }

      const combined: UserDirectoryRow[] = (profilesRes.data ?? []).map(
        (profileRow) => {
          const metrics = orderMetricsByCustomer.get(profileRow.id);
          return {
            ...profileRow,
            totalOrders: metrics?.totalOrders ?? 0,
            completedSpend: metrics?.completedSpend ?? 0,
          };
        },
      );

      setUsers(combined);
      setLoading(false);
      setRefreshing(false);
    },
    [toast],
  );

  useEffect(() => {
    void fetchDirectoryData(false);
  }, [fetchDirectoryData]);

  // Summary KPI counts
  const kpiStats = useMemo(() => {
    let customers = 0;
    let admins = 0;
    for (const u of users) {
      if (u.role === 'admin') {
        admins += 1;
      } else {
        customers += 1;
      }
    }
    return {
      total: users.length,
      customers,
      admins,
    };
  }, [users]);

  // Filtered directory rows
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        u.full_name,
        u.phone ?? '',
        u.default_address ?? '',
        u.role,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [users, searchQuery, roleFilter]);

  const hasActiveFilters = Boolean(searchQuery.trim() || roleFilter !== 'all');

  const handleResetFilters = () => {
    setSearchQuery('');
    setRoleFilter('all');
  };

  const requestRoleChange = (targetUser: UserDirectoryRow) => {
    // Hard self-lockout guard: never allow the currently signed-in admin to modify their own role
    if (targetUser.id === user?.id) {
      return;
    }
    const nextRole: UserRole =
      targetUser.role === 'admin' ? 'customer' : 'admin';
    setPendingRoleChange({ targetUser, nextRole });
  };

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;

    const { targetUser, nextRole } = pendingRoleChange;

    if (targetUser.id === user?.id) {
      setPendingRoleChange(null);
      toast.error(
        'Action Blocked',
        'You cannot change your own administrator role.',
      );
      return;
    }

    setUpdatingRole(true);

    const { error } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', targetUser.id);

    setUpdatingRole(false);
    setPendingRoleChange(null);

    if (error) {
      toast.error(
        `Role Update Failed (${targetUser.full_name || 'User'})`,
        error.message,
      );
      return;
    }

    setUsers((prev) =>
      prev.map((row) =>
        row.id === targetUser.id ? { ...row, role: nextRole } : row,
      ),
    );

    toast.success(
      nextRole === 'admin' ? 'Promoted to Administrator' : 'Role Updated to Customer',
      nextRole === 'admin'
        ? `${targetUser.full_name} now has administrator access to FreshPress.`
        : `${targetUser.full_name} has been set as a standard customer account.`,
    );
  };

  const hoverLift = prefersReducedMotion
    ? undefined
    : { y: -2, transition: SPRING_SNAPPY };

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent pb-16 text-[#1D1D1F]">
      <Navbar />

      <PageTransition>
        <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%]">
          {/* Page Header */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                <Users className="h-3.5 w-3.5 text-[#007AFF]" />
                User Management
              </span>
              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
                Users Directory
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#3A3A3C] sm:text-[15px]">
                View registered FreshPress accounts, review customer order
                activity, and safely manage administrator access.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => void fetchDirectoryData(true)}
                disabled={loading || refreshing}
                className="glass-pill inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 text-[#007AFF] ${
                    loading || refreshing ? 'animate-spin' : ''
                  }`}
                />
                <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* ====================================================================
              SECTION 1: Summary KPI Row (3 Glass Cards)
          ==================================================================== */}
          <section aria-label="User Directory Summary" className="mt-7">
            {loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
              </div>
            ) : (
              <motion.div
                variants={STAGGER_CONTAINER}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-1 gap-4 sm:grid-cols-3"
              >
                {/* Total Users */}
                <motion.div
                  variants={FADE_UP_ITEM}
                  whileHover={hoverLift}
                  className="glass-panel rounded-3xl p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Total Users
                    </span>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                      <Users className="h-5 w-5" />
                    </div>
                  </div>
                  <p className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                    {kpiStats.total}
                  </p>
                  <p className="mt-1 text-xs text-[#6E6E73]">
                    All registered FreshPress profiles
                  </p>
                </motion.div>

                {/* Customers */}
                <motion.div
                  variants={FADE_UP_ITEM}
                  whileHover={hoverLift}
                  className="glass-panel rounded-3xl p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Customers
                    </span>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                      <UserCheck className="h-5 w-5" />
                    </div>
                  </div>
                  <p className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                    {kpiStats.customers}
                  </p>
                  <p className="mt-1 text-xs text-[#6E6E73]">
                    Standard booking &amp; tracking accounts
                  </p>
                </motion.div>

                {/* Administrators */}
                <motion.div
                  variants={FADE_UP_ITEM}
                  whileHover={hoverLift}
                  className="glass-panel rounded-3xl p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Administrators
                    </span>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                  </div>
                  <p className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                    {kpiStats.admins}
                  </p>
                  <p className="mt-1 text-xs text-[#6E6E73]">
                    Shop staff with full portal control
                  </p>
                </motion.div>
              </motion.div>
            )}
          </section>

          {/* ====================================================================
              SECTION 2: Search & Role Filter Toolbar
          ==================================================================== */}
          <section
            aria-label="Search and Filter Users"
            className="glass-panel mt-6 rounded-3xl p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                  <UserCog className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    Registered Accounts
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6E6E73] tabular-nums">
                    {loading
                      ? 'Loading directory...'
                      : `Showing ${filteredUsers.length} of ${users.length} ${
                          users.length === 1 ? 'user' : 'users'
                        }`}
                  </p>
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center lg:max-w-2xl lg:justify-end">
                {/* Search input */}
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name, phone, or address..."
                    aria-label="Search by name, phone, or address"
                    className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-3.5 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                  />
                </div>

                {/* Role filter dropdown */}
                <div className="relative sm:w-44">
                  <Filter className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                  <select
                    value={roleFilter}
                    onChange={(e) =>
                      setRoleFilter(e.target.value as RoleFilterValue)
                    }
                    aria-label="Filter by role"
                    className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-7 pl-10 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                  >
                    <option value="all">All Roles</option>
                    <option value="customer">Customers</option>
                    <option value="admin">Admins</option>
                  </select>
                </div>

                {/* Clear / Refresh button */}
                <div className="flex items-center gap-2">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200/85 bg-white/85 px-3.5 text-xs font-semibold text-[#3A3A3C] transition-all hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97] sm:flex-none"
                    >
                      <X className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void fetchDirectoryData(true)}
                    disabled={loading || refreshing}
                    title="Refresh users directory"
                    aria-label="Refresh users directory"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200/85 bg-white/85 text-[#007AFF] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${
                        loading || refreshing ? 'animate-spin' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* ====================================================================
              SECTION 3: User Directory (Desktop Table + Mobile Stacked Cards)
          ==================================================================== */}
          <section aria-label="Registered Users List" className="mt-6">
            {loading ? (
              <>
                {/* Desktop Skeleton Table */}
                <div className="glass-panel hidden overflow-hidden rounded-3xl lg:block">
                  <div className="border-b border-slate-200/70 bg-white/55 px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Loading registered accounts...
                  </div>
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <TableRowSkeleton key={idx} columns={6} />
                  ))}
                </div>

                {/* Mobile Skeleton Cards */}
                <div className="space-y-4 lg:hidden">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <CardSkeleton key={idx} className="rounded-3xl" />
                  ))}
                </div>
              </>
            ) : users.length === 0 ? (
              <div className="glass-panel rounded-3xl px-6 py-16 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                  <Users className="h-7 w-7" />
                </div>
                <h2 className="font-display mt-4 text-lg font-bold text-[#1D1D1F]">
                  No registered users yet
                </h2>
                <p className="mt-1.5 text-sm text-[#6E6E73]">
                  New customer and administrator profiles will appear here once
                  accounts are created.
                </p>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="glass-panel rounded-3xl px-6 py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200/70 text-[#6E6E73]">
                  <Search className="h-5 w-5" />
                </div>
                <p className="font-display mt-3.5 text-base font-bold text-[#1D1D1F]">
                  No users match your current search or filter
                </p>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Try clearing your search query or switching the role filter.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] shadow-2xs transition-all hover:bg-slate-50 active:scale-[0.97]"
                >
                  <X className="h-3.5 w-3.5 text-[#007AFF]" />
                  Reset Filters
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Frosted Glass Table (>= lg) */}
                <div className="glass-panel hidden overflow-hidden rounded-3xl lg:block">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200/75 bg-white/55 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                          <th className="py-3.5 pr-4 pl-6">User</th>
                          <th className="px-4 py-3.5">Role</th>
                          <th className="px-4 py-3.5">Phone &amp; Address</th>
                          <th className="px-4 py-3.5">Orders &amp; Spend</th>
                          <th className="px-4 py-3.5">Joined</th>
                          <th className="py-3.5 pr-6 pl-4 text-right">
                            Role Access
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/65 text-sm">
                        {filteredUsers.map((row) => {
                          const isSelf = row.id === user?.id;
                          const isRowAdmin = row.role === 'admin';
                          const initials = getInitials(row.full_name);

                          return (
                            <tr
                              key={row.id}
                              className="transition-colors hover:bg-white/45 dark:hover:bg-white/[0.03]"
                            >
                              {/* User + Avatar + "You" pill */}
                              <td className="py-4 pr-4 pl-6">
                                <div className="flex items-center gap-3">
                                  <div
                                    aria-hidden="true"
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold tracking-tight ${
                                      isRowAdmin
                                        ? 'bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.28)]'
                                        : 'bg-[#007AFF]/10 text-[#007AFF]'
                                    }`}
                                  >
                                    {initials}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-display truncate font-bold text-[#1D1D1F]">
                                        {row.full_name || 'Unnamed User'}
                                      </span>
                                      {isSelf && (
                                        <span className="inline-flex shrink-0 items-center rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10.5px] font-bold text-[#007AFF] ring-1 ring-inset ring-[#007AFF]/25">
                                          You
                                        </span>
                                      )}
                                    </div>
                                    <span className="mt-0.5 block font-mono text-[11px] text-[#6E6E73]">
                                      ID: {row.id.slice(0, 8)}&hellip;
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* Role Badge */}
                              <td className="px-4 py-4">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                    isRowAdmin
                                      ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-500/20'
                                      : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                                  }`}
                                >
                                  {isRowAdmin ? (
                                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <UserIcon className="h-3.5 w-3.5 shrink-0" />
                                  )}
                                  {isRowAdmin ? 'Admin' : 'Customer'}
                                </span>
                              </td>

                              {/* Phone & Default Address */}
                              <td className="max-w-xs px-4 py-4">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F] tabular-nums">
                                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                                    <span className="truncate">
                                      {row.phone?.trim() || 'No phone saved'}
                                    </span>
                                  </div>
                                  <div className="flex items-start gap-1.5 text-xs text-[#6E6E73]">
                                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                                    <span className="line-clamp-2 break-words">
                                      {row.default_address?.trim() ||
                                        'No default address'}
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* Total Orders & Completed Spend */}
                              <td className="px-4 py-4">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D1D1F] tabular-nums">
                                    <Package className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                                    <span>
                                      {row.totalOrders}{' '}
                                      {row.totalOrders === 1
                                        ? 'order'
                                        : 'orders'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 text-xs text-[#6E6E73] tabular-nums">
                                    <Wallet className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    <span>
                                      {formatPHP(row.completedSpend)} completed
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* Joined Date */}
                              <td className="px-4 py-4 whitespace-nowrap text-xs font-medium text-[#3A3A3C] tabular-nums">
                                {formatShortDate(row.created_at)}
                              </td>

                              {/* Safe Role Action */}
                              <td className="py-4 pr-6 pl-4 text-right whitespace-nowrap">
                                {isSelf ? (
                                  <button
                                    type="button"
                                    disabled
                                    title="You cannot change your own role"
                                    className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/60 px-3 py-2 text-xs font-semibold text-[#6E6E73] opacity-75"
                                  >
                                    <Lock className="h-3.5 w-3.5" />
                                    <span>Current Admin</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => requestRoleChange(row)}
                                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all active:scale-[0.97] ${
                                      isRowAdmin
                                        ? 'border-amber-200/90 bg-amber-50/85 text-amber-800 hover:bg-amber-100/80 dark:hover:bg-amber-500/25'
                                        : 'border-[#007AFF]/25 bg-[#007AFF]/[0.08] text-[#007AFF] hover:bg-[#007AFF]/15'
                                    }`}
                                  >
                                    {isRowAdmin ? (
                                      <>
                                        <ShieldAlert className="h-3.5 w-3.5" />
                                        <span>Set as Customer</span>
                                      </>
                                    ) : (
                                      <>
                                        <ShieldCheck className="h-3.5 w-3.5" />
                                        <span>Promote to Admin</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile Stacked User Cards (< lg, zero horizontal overflow on 375px) */}
                <div className="space-y-4 lg:hidden">
                  {filteredUsers.map((row) => {
                    const isSelf = row.id === user?.id;
                    const isRowAdmin = row.role === 'admin';
                    const initials = getInitials(row.full_name);

                    return (
                      <article
                        key={row.id}
                        className="glass-panel rounded-3xl p-4 sm:p-5"
                      >
                        {/* Top row: Avatar, Name, "You" pill, Role Badge */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              aria-hidden="true"
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold tracking-tight ${
                                isRowAdmin
                                  ? 'bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.28)]'
                                  : 'bg-[#007AFF]/10 text-[#007AFF]'
                              }`}
                            >
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h3 className="font-display break-words text-sm font-bold text-[#1D1D1F]">
                                  {row.full_name || 'Unnamed User'}
                                </h3>
                                {isSelf && (
                                  <span className="inline-flex shrink-0 items-center rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-bold text-[#007AFF] ring-1 ring-inset ring-[#007AFF]/25">
                                    You
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#6E6E73] tabular-nums">
                                <Calendar className="h-3 w-3 shrink-0" />
                                <span>
                                  Joined {formatShortDate(row.created_at)}
                                </span>
                              </p>
                            </div>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                              isRowAdmin
                                ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-500/20'
                                : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                            }`}
                          >
                            {isRowAdmin ? (
                              <ShieldCheck className="h-3 w-3 shrink-0" />
                            ) : (
                              <UserIcon className="h-3 w-3 shrink-0" />
                            )}
                            {isRowAdmin ? 'Admin' : 'Customer'}
                          </span>
                        </div>

                        {/* Contact & Address subcard */}
                        <div className="glass-subcard mt-3.5 space-y-2 rounded-2xl p-3.5 text-xs">
                          <div className="flex items-center gap-2 text-[#1D1D1F] tabular-nums">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                            <span className="min-w-0 break-all font-semibold">
                              {row.phone?.trim() || 'No phone saved'}
                            </span>
                          </div>
                          <div className="flex items-start gap-2 text-[#3A3A3C]">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                            <span className="min-w-0 break-words leading-relaxed">
                              {row.default_address?.trim() ||
                                'No default address'}
                            </span>
                          </div>
                        </div>

                        {/* Orders & Completed Spend metrics */}
                        <div className="mt-3 grid grid-cols-2 gap-2.5">
                          <div className="glass-subcard rounded-2xl p-3">
                            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                              Total Orders
                            </span>
                            <span className="font-display mt-1 block text-base font-extrabold text-[#1D1D1F] tabular-nums">
                              {row.totalOrders}
                            </span>
                          </div>
                          <div className="glass-subcard rounded-2xl p-3">
                            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                              Completed Spend
                            </span>
                            <span className="font-display mt-1 block truncate text-base font-extrabold text-[#007AFF] tabular-nums">
                              {formatPHP(row.completedSpend)}
                            </span>
                          </div>
                        </div>

                        {/* Footer Action */}
                        <div className="mt-4 border-t border-slate-200/70 pt-3.5">
                          {isSelf ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/60 px-3.5 py-2.5 text-xs font-semibold text-[#6E6E73] opacity-75"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>Current Admin (Self-Lockout Guard)</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => requestRoleChange(row)}
                              className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                                isRowAdmin
                                  ? 'border-amber-200/90 bg-amber-50/85 text-amber-800 hover:bg-amber-100/80 dark:hover:bg-amber-500/25'
                                  : 'border-[#007AFF]/25 bg-[#007AFF]/[0.08] text-[#007AFF] hover:bg-[#007AFF]/15'
                              }`}
                            >
                              {isRowAdmin ? (
                                <>
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                  <span>Set as Customer</span>
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  <span>Promote to Admin</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </main>
      </PageTransition>

      {/* Safe Role Change Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingRoleChange)}
        title={
          pendingRoleChange?.nextRole === 'admin'
            ? `Promote ${pendingRoleChange.targetUser.full_name || 'User'} to Admin?`
            : `Set ${pendingRoleChange?.targetUser.full_name || 'User'} as Customer?`
        }
        description={
          pendingRoleChange?.nextRole === 'admin'
            ? `${pendingRoleChange.targetUser.full_name || 'This user'} will gain full administrator access to Overview, Order Queue, Services, and the Users Directory.`
            : `${pendingRoleChange?.targetUser.full_name || 'This user'} will lose administrator access and revert to a standard FreshPress customer account.`
        }
        confirmLabel={
          pendingRoleChange?.nextRole === 'admin'
            ? 'Promote to Admin'
            : 'Set as Customer'
        }
        cancelLabel="Cancel"
        loading={updatingRole}
        onConfirm={() => void handleConfirmRoleChange()}
        onCancel={() => {
          if (!updatingRole) setPendingRoleChange(null);
        }}
      />
    </div>
  );
}

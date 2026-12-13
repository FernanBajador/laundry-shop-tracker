import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Filter,
  Loader2,
  Lock,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Trash2,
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
type StatusFilterValue = 'all' | 'active' | 'blocked';

const BLOCK_REASON_PRESETS = [
  'Unpaid balance',
  'Policy violation',
  'Repeated no-show',
] as const;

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
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all');

  // Role change confirmation state
  const [pendingRoleChange, setPendingRoleChange] =
    useState<PendingRoleChange | null>(null);
  const [updatingRole, setUpdatingRole] = useState(false);

  // Block modal state (with optional reason input)
  const [blockingTarget, setBlockingTarget] =
    useState<UserDirectoryRow | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [submittingBlock, setSubmittingBlock] = useState(false);

  // Unblock confirmation state
  const [unblockingTarget, setUnblockingTarget] =
    useState<UserDirectoryRow | null>(null);
  const [submittingUnblock, setSubmittingUnblock] = useState(false);

  // Permanent delete confirmation state
  const [deletingTarget, setDeletingTarget] =
    useState<UserDirectoryRow | null>(null);
  const [submittingDelete, setSubmittingDelete] = useState(false);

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
          .select(
            'id, full_name, phone, default_address, role, is_blocked, blocked_at, blocked_reason, created_at',
          )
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
            is_blocked: Boolean(profileRow.is_blocked),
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

  // Escape key close for Block User modal
  useEffect(() => {
    if (!blockingTarget) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submittingBlock) {
        setBlockingTarget(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [blockingTarget, submittingBlock]);

  // Summary KPI counts
  const kpiStats = useMemo(() => {
    let customers = 0;
    let admins = 0;
    let blocked = 0;
    for (const u of users) {
      if (u.role === 'admin') {
        admins += 1;
      } else {
        customers += 1;
      }
      if (u.is_blocked) {
        blocked += 1;
      }
    }
    return {
      total: users.length,
      customers,
      admins,
      blocked,
    };
  }, [users]);

  // Filtered directory rows
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) {
        return false;
      }
      if (statusFilter === 'active' && u.is_blocked) {
        return false;
      }
      if (statusFilter === 'blocked' && !u.is_blocked) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        u.full_name,
        u.phone ?? '',
        u.default_address ?? '',
        u.role,
        u.blocked_reason ?? '',
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || roleFilter !== 'all' || statusFilter !== 'all',
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setRoleFilter('all');
    setStatusFilter('all');
  };

  // --------------------------------------------------------------------------
  // Role Change Handlers
  // --------------------------------------------------------------------------
  const requestRoleChange = (targetUser: UserDirectoryRow) => {
    if (targetUser.id === user?.id) return;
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

    toast.success(
      nextRole === 'admin'
        ? 'Promoted to Administrator'
        : 'Role Updated to Customer',
      nextRole === 'admin'
        ? `${targetUser.full_name} now has administrator access to FreshPress.`
        : `${targetUser.full_name} has been set as a standard customer account.`,
    );
    await fetchDirectoryData(true);
  };

  // --------------------------------------------------------------------------
  // Block / Unblock RPC Handlers
  // --------------------------------------------------------------------------
  const openBlockModal = (targetUser: UserDirectoryRow) => {
    if (targetUser.id === user?.id) return;
    setBlockReason('');
    setBlockingTarget(targetUser);
  };

  const handleConfirmBlock = async () => {
    if (!blockingTarget) return;
    if (blockingTarget.id === user?.id) {
      setBlockingTarget(null);
      toast.error(
        'Action Blocked',
        'You cannot block your own administrator account.',
      );
      return;
    }

    const target = blockingTarget;
    const trimmedReason = blockReason.trim();
    setSubmittingBlock(true);

    const { error } = await supabase.rpc('admin_set_user_blocked', {
      p_target_user_id: target.id,
      p_blocked: true,
      p_reason: trimmedReason || null,
    });

    setSubmittingBlock(false);
    setBlockingTarget(null);
    setBlockReason('');

    if (error) {
      toast.error(
        `Unable to Block ${target.full_name || 'User'}`,
        error.message,
      );
      return;
    }

    toast.success(
      'Account Blocked',
      `${target.full_name || 'User'} has been suspended and locked out of FreshPress.`,
    );
    await fetchDirectoryData(true);
  };

  const handleConfirmUnblock = async () => {
    if (!unblockingTarget) return;
    const target = unblockingTarget;
    setSubmittingUnblock(true);

    const { error } = await supabase.rpc('admin_set_user_blocked', {
      p_target_user_id: target.id,
      p_blocked: false,
      p_reason: null,
    });

    setSubmittingUnblock(false);
    setUnblockingTarget(null);

    if (error) {
      toast.error(
        `Unable to Unblock ${target.full_name || 'User'}`,
        error.message,
      );
      return;
    }

    toast.success(
      'Account Restored',
      `${target.full_name || 'User'} has been unblocked and can access FreshPress again.`,
    );
    await fetchDirectoryData(true);
  };

  // --------------------------------------------------------------------------
  // Safe Permanent Delete RPC Handler
  // --------------------------------------------------------------------------
  const handleConfirmDeleteUser = async () => {
    if (!deletingTarget) return;
    if (deletingTarget.id === user?.id) {
      setDeletingTarget(null);
      toast.error(
        'Action Blocked',
        'You cannot delete your own administrator account.',
      );
      return;
    }

    const target = deletingTarget;
    setSubmittingDelete(true);

    const { error } = await supabase.rpc('admin_delete_user', {
      p_target_user_id: target.id,
    });

    setSubmittingDelete(false);
    setDeletingTarget(null);

    if (error) {
      toast.error(
        `Cannot Delete ${target.full_name || 'User'}`,
        error.message,
      );
      return;
    }

    toast.success(
      'User Permanently Deleted',
      `Removed ${target.full_name || 'the account'} from FreshPress.`,
    );
    await fetchDirectoryData(true);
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
                activity, manage roles, and block or remove accounts safely.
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
              SECTION 1: Summary KPI Row (4 Compact Glass Cards)
          ==================================================================== */}
          <section aria-label="User Directory Summary" className="mt-7">
            {loading ? (
              <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
              </div>
            ) : (
              <motion.div
                variants={STAGGER_CONTAINER}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4"
              >
                {/* Total Users */}
                <motion.div
                  variants={FADE_UP_ITEM}
                  whileHover={hoverLift}
                  className="glass-panel rounded-3xl p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Total Users
                    </span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF] sm:h-10 sm:w-10">
                      <Users className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                  </div>
                  <p className="font-display mt-3 text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-3xl">
                    {kpiStats.total}
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#6E6E73]">
                    Registered profiles
                  </p>
                </motion.div>

                {/* Customers */}
                <motion.div
                  variants={FADE_UP_ITEM}
                  whileHover={hoverLift}
                  className="glass-panel rounded-3xl p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Customers
                    </span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 sm:h-10 sm:w-10">
                      <UserCheck className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                  </div>
                  <p className="font-display mt-3 text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-3xl">
                    {kpiStats.customers}
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#6E6E73]">
                    Booking accounts
                  </p>
                </motion.div>

                {/* Administrators */}
                <motion.div
                  variants={FADE_UP_ITEM}
                  whileHover={hoverLift}
                  className="glass-panel rounded-3xl p-4 sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Admins
                    </span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 sm:h-10 sm:w-10">
                      <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                  </div>
                  <p className="font-display mt-3 text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-3xl">
                    {kpiStats.admins}
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#6E6E73]">
                    Shop staff access
                  </p>
                </motion.div>

                {/* Blocked Accounts */}
                <motion.button
                  type="button"
                  variants={FADE_UP_ITEM}
                  whileHover={hoverLift}
                  onClick={() =>
                    setStatusFilter((prev) =>
                      prev === 'blocked' ? 'all' : 'blocked',
                    )
                  }
                  className={`glass-panel rounded-3xl p-4 text-left transition-all sm:p-5 ${
                    statusFilter === 'blocked'
                      ? 'ring-2 ring-rose-500/45'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Blocked
                    </span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 sm:h-10 sm:w-10">
                      <ShieldBan className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                  </div>
                  <p className="font-display mt-3 text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-3xl">
                    {kpiStats.blocked}
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#6E6E73]">
                    {statusFilter === 'blocked'
                      ? 'Filtering blocked'
                      : 'Click to filter'}
                  </p>
                </motion.button>
              </motion.div>
            )}
          </section>

          {/* ====================================================================
              SECTION 2: Search, Role & Status Filter Toolbar
          ==================================================================== */}
          <section
            aria-label="Search and Filter Users"
            className="glass-panel mt-6 rounded-3xl p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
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

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center xl:max-w-3xl xl:flex-nowrap xl:justify-end">
                {/* Search input */}
                <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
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

                {/* Role & Status Dropdowns */}
                <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                  <div className="relative sm:w-36">
                    <Filter className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E73]" />
                    <select
                      value={roleFilter}
                      onChange={(e) =>
                        setRoleFilter(e.target.value as RoleFilterValue)
                      }
                      aria-label="Filter by role"
                      className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-6 pl-8 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                    >
                      <option value="all">All Roles</option>
                      <option value="customer">Customers</option>
                      <option value="admin">Admins</option>
                    </select>
                  </div>

                  <div className="relative sm:w-36">
                    <ShieldBan className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E73]" />
                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as StatusFilterValue)
                      }
                      aria-label="Filter by account status"
                      className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-6 pl-8 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="blocked">Blocked</option>
                    </select>
                  </div>
                </div>

                {/* Clear / Refresh buttons */}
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
                  No users match your current search or filters
                </p>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Try clearing your search query or switching the role/status
                  filter.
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
                          <th className="px-4 py-3.5">Role &amp; Status</th>
                          <th className="px-4 py-3.5">Phone &amp; Address</th>
                          <th className="px-4 py-3.5">Orders &amp; Spend</th>
                          <th className="px-4 py-3.5">Joined</th>
                          <th className="py-3.5 pr-6 pl-4 text-right">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/65 text-sm">
                        {filteredUsers.map((row) => {
                          const isSelf = row.id === user?.id;
                          const isRowAdmin = row.role === 'admin';
                          const isBlocked = row.is_blocked;
                          const initials = getInitials(row.full_name);

                          return (
                            <tr
                              key={row.id}
                              className={`transition-colors ${
                                isBlocked
                                  ? 'bg-rose-50/40 hover:bg-rose-50/70 dark:bg-rose-500/[0.05] dark:hover:bg-rose-500/[0.09]'
                                  : 'hover:bg-white/45 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              {/* User + Avatar + "You" pill */}
                              <td className="py-4 pr-4 pl-6">
                                <div className="flex items-center gap-3">
                                  <div
                                    aria-hidden="true"
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold tracking-tight ${
                                      isBlocked
                                        ? 'bg-rose-500/15 text-rose-600'
                                        : isRowAdmin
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
                                    {isBlocked && row.blocked_reason?.trim() && (
                                      <span className="mt-1 block max-w-[240px] truncate text-[11px] font-medium text-rose-600">
                                        Reason: {row.blocked_reason.trim()}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Role & Blocked Status Badges */}
                              <td className="px-4 py-4">
                                <div className="flex flex-wrap items-center gap-1.5">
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

                                  {isBlocked && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-500/25">
                                      <Ban className="h-3 w-3 shrink-0" />
                                      Blocked
                                    </span>
                                  )}
                                </div>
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

                              {/* Safe Role / Block / Delete Actions */}
                              <td className="py-4 pr-6 pl-4 text-right whitespace-nowrap">
                                {isSelf ? (
                                  <button
                                    type="button"
                                    disabled
                                    title="You cannot modify, block, or delete your own account"
                                    className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/60 px-3 py-2 text-xs font-semibold text-[#6E6E73] opacity-75"
                                  >
                                    <Lock className="h-3.5 w-3.5" />
                                    <span>Current Admin</span>
                                  </button>
                                ) : (
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                    {/* Role toggle */}
                                    <button
                                      type="button"
                                      onClick={() => requestRoleChange(row)}
                                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] ${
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

                                    {/* Block / Unblock */}
                                    {isBlocked ? (
                                      <button
                                        type="button"
                                        onClick={() => setUnblockingTarget(row)}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/90 bg-emerald-50/85 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-all hover:bg-emerald-100/80 active:scale-[0.97]"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        <span>Unblock</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => openBlockModal(row)}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/90 bg-white/90 px-3 py-1.5 text-xs font-semibold text-amber-700 transition-all hover:bg-amber-50 active:scale-[0.97]"
                                      >
                                        <Ban className="h-3.5 w-3.5" />
                                        <span>Block</span>
                                      </button>
                                    )}

                                    {/* Safe Permanent Delete */}
                                    <button
                                      type="button"
                                      onClick={() => setDeletingTarget(row)}
                                      title={
                                        row.totalOrders > 0
                                          ? 'Has existing orders — Block instead to preserve order history'
                                          : 'Permanently delete this user account'
                                      }
                                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97]"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>Delete</span>
                                    </button>
                                  </div>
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
                    const isBlocked = row.is_blocked;
                    const initials = getInitials(row.full_name);

                    return (
                      <article
                        key={row.id}
                        className={`glass-panel rounded-3xl p-4 sm:p-5 ${
                          isBlocked ? 'ring-1 ring-rose-500/35' : ''
                        }`}
                      >
                        {/* Top row: Avatar, Name, "You" pill, Role & Blocked Badges */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              aria-hidden="true"
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold tracking-tight ${
                                isBlocked
                                  ? 'bg-rose-500/15 text-rose-600'
                                  : isRowAdmin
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

                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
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

                            {isBlocked && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-500/25">
                                <Ban className="h-3 w-3 shrink-0" />
                                Blocked
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Suspension Reason Banner (when blocked) */}
                        {isBlocked && row.blocked_reason?.trim() && (
                          <div className="mt-3 rounded-2xl border border-rose-200/80 bg-rose-50/75 px-3.5 py-2.5 text-xs">
                            <span className="font-semibold text-rose-700">
                              Blocked reason:{' '}
                            </span>
                            <span className="break-words text-[#1D1D1F]">
                              {row.blocked_reason.trim()}
                            </span>
                          </div>
                        )}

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

                        {/* Footer Actions */}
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
                            <div className="space-y-2">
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

                              <div className="grid grid-cols-2 gap-2">
                                {isBlocked ? (
                                  <button
                                    type="button"
                                    onClick={() => setUnblockingTarget(row)}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200/90 bg-emerald-50/85 px-3 py-2.5 text-xs font-semibold text-emerald-700 transition-all hover:bg-emerald-100/80 active:scale-[0.97]"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    <span>Unblock</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openBlockModal(row)}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200/90 bg-white/90 px-3 py-2.5 text-xs font-semibold text-amber-700 transition-all hover:bg-amber-50 active:scale-[0.97]"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                    <span>Block</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setDeletingTarget(row)}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200/90 bg-white/90 px-3 py-2.5 text-xs font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>

                              {row.totalOrders > 0 && (
                                <p className="text-center text-[10.5px] text-[#6E6E73]">
                                  Has {row.totalOrders}{' '}
                                  {row.totalOrders === 1 ? 'order' : 'orders'}{' '}
                                  &mdash; use Block to preserve order history.
                                </p>
                              )}
                            </div>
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

      {/* Block User Modal (with Optional Suspension Reason) */}
      <AnimatePresence>
        {blockingTarget && (
          <motion.div
            key="block-user-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="block-user-modal-title"
            onClick={() => {
              if (!submittingBlock) setBlockingTarget(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm dark:bg-black/65"
          >
            <motion.div
              key="block-user-modal-card"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.94, y: 12 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 8 }
              }
              transition={SPRING_SNAPPY}
              onClick={(event) => event.stopPropagation()}
              className="glass-panel glass-panel-dense w-full max-w-md rounded-3xl p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600">
                    <ShieldBan className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="block-user-modal-title"
                      className="font-display text-base font-bold tracking-tight text-[#1D1D1F]"
                    >
                      Block {blockingTarget.full_name || 'User'}?
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#3A3A3C]">
                      This immediately suspends their FreshPress access while
                      preserving all order history and payment records.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submittingBlock}
                  onClick={() => setBlockingTarget(null)}
                  aria-label="Close block user dialog"
                  className="rounded-xl p-1.5 text-[#6E6E73] transition hover:bg-slate-200/60 hover:text-[#1D1D1F] disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5">
                <label
                  htmlFor="block-user-reason"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                >
                  Reason for Suspension{' '}
                  <span className="font-normal normal-case">(optional)</span>
                </label>
                <textarea
                  id="block-user-reason"
                  rows={3}
                  maxLength={240}
                  disabled={submittingBlock}
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Policy violation / unpaid balance"
                  className="mt-1.5 block w-full resize-none rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                />

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {BLOCK_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={submittingBlock}
                      onClick={() => setBlockReason(preset)}
                      className="rounded-full border border-slate-200/85 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-[#3A3A3C] transition hover:border-[#007AFF]/35 hover:text-[#007AFF] active:scale-[0.97] disabled:opacity-50"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={submittingBlock}
                  onClick={() => setBlockingTarget(null)}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/90 px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingBlock}
                  onClick={() => void handleConfirmBlock()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-rose-500 to-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(225,29,72,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submittingBlock ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Ban className="h-4 w-4" />
                  )}
                  <span>{submittingBlock ? 'Blocking...' : 'Block User'}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unblock Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(unblockingTarget)}
        title={`Unblock ${unblockingTarget?.full_name || 'User'}?`}
        description={`${unblockingTarget?.full_name || 'This user'} will regain full access to their FreshPress account immediately and be able to book or track laundry orders again.`}
        confirmLabel="Unblock User"
        cancelLabel="Cancel"
        loading={submittingUnblock}
        onConfirm={() => void handleConfirmUnblock()}
        onCancel={() => {
          if (!submittingUnblock) setUnblockingTarget(null);
        }}
      />

      {/* Safe Permanent Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title={`Permanently delete ${deletingTarget?.full_name || 'User'}?`}
        description={
          deletingTarget && deletingTarget.totalOrders > 0
            ? `This permanently deletes the account. Note: ${deletingTarget.full_name || 'This user'} currently has ${deletingTarget.totalOrders} existing ${deletingTarget.totalOrders === 1 ? 'order' : 'orders'}, so the database will protect their order history and recommend using Block instead.`
            : `This permanently deletes ${deletingTarget?.full_name || 'this account'} and their login credentials from FreshPress. This action cannot be undone.`
        }
        confirmLabel="Delete Permanently"
        cancelLabel="Cancel"
        loading={submittingDelete}
        onConfirm={() => void handleConfirmDeleteUser()}
        onCancel={() => {
          if (!submittingDelete) setDeletingTarget(null);
        }}
      />
    </div>
  );
}

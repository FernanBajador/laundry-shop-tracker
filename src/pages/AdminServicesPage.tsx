import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Filter,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import CategoryModal, {
  type CategoryFormValues,
} from '../components/admin/CategoryModal';
import ServiceModal, {
  type ServiceFormValues,
} from '../components/admin/ServiceModal';
import PageTransition from '../components/ui/PageTransition';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { supabase } from '../lib/supabase';
import type { Service, ServiceCategory, UnitType } from '../types/database';
import { formatPHP } from '../utils/orders';
import {
  FADE_UP_ITEM,
  SPRING_SNAPPY,
  STAGGER_CONTAINER,
} from '../utils/motion';

interface CategoryWithCount extends ServiceCategory {
  serviceCount: number;
}

interface ServiceWithCategory extends Service {
  categoryName: string;
}

const UNIT_LABEL: Record<UnitType, string> = {
  kg: 'per kg',
  piece: 'per piece',
  load: 'per load',
};

export default function AdminServicesPage() {
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  // Categories state
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<ServiceCategory | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryModalError, setCategoryModalError] = useState<string | null>(
    null,
  );
  const [deletingCategory, setDeletingCategory] =
    useState<CategoryWithCount | null>(null);
  const [deleteCategoryLoading, setDeleteCategoryLoading] = useState(false);

  // Services state
  const [services, setServices] = useState<ServiceWithCategory[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [savingService, setSavingService] = useState(false);
  const [serviceModalError, setServiceModalError] = useState<string | null>(
    null,
  );
  const [deletingService, setDeletingService] =
    useState<ServiceWithCategory | null>(null);
  const [deleteServiceLoading, setDeleteServiceLoading] = useState(false);
  const [togglingServiceId, setTogglingServiceId] = useState<string | null>(
    null,
  );

  // Debounce search input for live Supabase filtering
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchCategories = useCallback(async () => {
    setLoadingCategories(true);
    const { data, error } = await supabase
      .from('service_categories')
      .select('id, name, description, created_at, services(count)')
      .order('name', { ascending: true });

    if (error) {
      toast.error('Failed to Load Categories', error.message);
      setLoadingCategories(false);
      return;
    }

    const mapped: CategoryWithCount[] = (data ?? []).map((row) => {
      const counts = row.services as unknown as Array<{ count: number }> | null;
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        created_at: row.created_at,
        serviceCount: counts?.[0]?.count ?? 0,
      };
    });

    setCategories(mapped);
    setLoadingCategories(false);
  }, [toast]);

  const fetchServices = useCallback(async () => {
    setLoadingServices(true);

    let query = supabase
      .from('services')
      .select(
        'id, category_id, name, unit_type, price_per_unit, is_active, created_at, service_categories(id, name)',
      )
      .order('name', { ascending: true });

    if (debouncedSearch) {
      query = query.ilike('name', `%${debouncedSearch}%`);
    }

    if (selectedCategoryId) {
      query = query.eq('category_id', selectedCategoryId);
    }

    const { data, error } = await query;

    if (error) {
      toast.error('Failed to Load Services', error.message);
      setLoadingServices(false);
      return;
    }

    const mapped: ServiceWithCategory[] = (data ?? []).map((row) => {
      const relation = row.service_categories as unknown as
        | { id: string; name: string }
        | Array<{ id: string; name: string }>
        | null;
      const categoryObj = Array.isArray(relation) ? relation[0] : relation;

      return {
        id: row.id,
        category_id: row.category_id,
        name: row.name,
        unit_type: row.unit_type,
        price_per_unit: Number(row.price_per_unit),
        is_active: row.is_active,
        created_at: row.created_at,
        categoryName: categoryObj?.name ?? 'Uncategorized',
      };
    });

    setServices(mapped);
    setLoadingServices(false);
  }, [debouncedSearch, selectedCategoryId, toast]);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    void fetchServices();
  }, [fetchServices]);

  const existingCategoryNames = useMemo(
    () => categories.map((c) => c.name),
    [categories],
  );

  // --------------------------------------------------------------------------
  // Category Handlers
  // --------------------------------------------------------------------------
  const openCreateCategoryModal = () => {
    setEditingCategory(null);
    setCategoryModalError(null);
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (category: CategoryWithCount) => {
    setEditingCategory(category);
    setCategoryModalError(null);
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (values: CategoryFormValues) => {
    setSavingCategory(true);
    setCategoryModalError(null);

    if (editingCategory) {
      const { error } = await supabase
        .from('service_categories')
        .update({
          name: values.name,
          description: values.description,
        })
        .eq('id', editingCategory.id);

      setSavingCategory(false);

      if (error) {
        const msg =
          error.code === '23505'
            ? 'A category with this name already exists. Please enter a unique name.'
            : error.message;
        setCategoryModalError(msg);
        toast.error('Category Update Failed', msg);
        return;
      }

      setCategoryModalOpen(false);
      toast.success('Category Updated', `Saved changes to "${values.name}".`);
      await Promise.all([fetchCategories(), fetchServices()]);
    } else {
      const { error } = await supabase.from('service_categories').insert({
        name: values.name,
        description: values.description,
      });

      setSavingCategory(false);

      if (error) {
        const msg =
          error.code === '23505'
            ? 'A category with this name already exists. Please enter a unique name.'
            : error.message;
        setCategoryModalError(msg);
        toast.error('Category Creation Failed', msg);
        return;
      }

      setCategoryModalOpen(false);
      toast.success(
        'Category Created',
        `Added "${values.name}" to your service categories.`,
      );
      await fetchCategories();
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deletingCategory) return;
    const target = deletingCategory;
    setDeleteCategoryLoading(true);

    const { error } = await supabase
      .from('service_categories')
      .delete()
      .eq('id', target.id);

    setDeleteCategoryLoading(false);
    setDeletingCategory(null);

    if (error) {
      if (error.code === '23503') {
        toast.error(
          `Cannot Delete "${target.name}"`,
          `${target.serviceCount > 0 ? `${target.serviceCount} linked service(s) still belong` : 'Services still belong'} to this category. Move or delete those linked services first.`,
        );
      } else {
        toast.error(`Failed to Delete "${target.name}"`, error.message);
      }
      return;
    }

    if (selectedCategoryId === target.id) {
      setSelectedCategoryId('');
    }
    toast.success('Category Deleted', `Removed "${target.name}" from catalog.`);
    await fetchCategories();
  };

  // --------------------------------------------------------------------------
  // Service Handlers
  // --------------------------------------------------------------------------
  const openCreateServiceModal = () => {
    setEditingService(null);
    setServiceModalError(null);
    setServiceModalOpen(true);
  };

  const openEditServiceModal = (service: ServiceWithCategory) => {
    setEditingService(service);
    setServiceModalError(null);
    setServiceModalOpen(true);
  };

  const handleSaveService = async (values: ServiceFormValues) => {
    setSavingService(true);
    setServiceModalError(null);

    if (editingService) {
      const { error } = await supabase
        .from('services')
        .update({
          name: values.name,
          category_id: values.category_id,
          unit_type: values.unit_type,
          price_per_unit: values.price_per_unit,
          is_active: values.is_active,
        })
        .eq('id', editingService.id);

      setSavingService(false);

      if (error) {
        const msg =
          error.code === '23505'
            ? 'A service with this name already exists in the selected category.'
            : error.message;
        setServiceModalError(msg);
        toast.error('Service Update Failed', msg);
        return;
      }

      setServiceModalOpen(false);
      toast.success(
        'Service Updated',
        `Saved "${values.name}" (${formatPHP(values.price_per_unit)} ${UNIT_LABEL[values.unit_type]}).`,
      );
      await Promise.all([fetchServices(), fetchCategories()]);
    } else {
      const { error } = await supabase.from('services').insert({
        name: values.name,
        category_id: values.category_id,
        unit_type: values.unit_type,
        price_per_unit: values.price_per_unit,
        is_active: values.is_active,
      });

      setSavingService(false);

      if (error) {
        const msg =
          error.code === '23505'
            ? 'A service with this name already exists in the selected category.'
            : error.message;
        setServiceModalError(msg);
        toast.error('Service Creation Failed', msg);
        return;
      }

      setServiceModalOpen(false);
      toast.success(
        'Service Added',
        `Added "${values.name}" (${formatPHP(values.price_per_unit)} ${UNIT_LABEL[values.unit_type]}) to the catalog.`,
      );
      await Promise.all([fetchServices(), fetchCategories()]);
    }
  };

  const handleToggleServiceActive = async (service: ServiceWithCategory) => {
    const nextActive = !service.is_active;
    setTogglingServiceId(service.id);

    const { error } = await supabase
      .from('services')
      .update({ is_active: nextActive })
      .eq('id', service.id);

    setTogglingServiceId(null);

    if (error) {
      toast.error(
        `Status Update Failed (${service.name})`,
        error.message,
      );
      return;
    }

    setServices((prev) =>
      prev.map((item) =>
        item.id === service.id ? { ...item, is_active: nextActive } : item,
      ),
    );
    toast.success(
      nextActive ? 'Service Activated' : 'Service Deactivated',
      `"${service.name}" is now ${nextActive ? 'visible' : 'hidden'} in the customer booking catalog.`,
    );
  };

  const handleConfirmDeleteService = async () => {
    if (!deletingService) return;
    const target = deletingService;
    setDeleteServiceLoading(true);

    const { error } = await supabase
      .from('services')
      .delete()
      .eq('id', target.id);

    setDeleteServiceLoading(false);
    setDeletingService(null);

    if (error) {
      if (error.code === '23503') {
        toast.error(
          `Cannot Delete "${target.name}"`,
          'This service is already linked to existing orders. Deactivate it instead using the Active toggle to preserve historical order records.',
        );
      } else {
        toast.error(`Failed to Delete "${target.name}"`, error.message);
      }
      return;
    }

    toast.success('Service Deleted', `Removed "${target.name}" from catalog.`);
    await Promise.all([fetchServices(), fetchCategories()]);
  };

  const hasActiveFilters = Boolean(searchInput.trim() || selectedCategoryId);
  const hoverLift = prefersReducedMotion
    ? undefined
    : { y: -3, transition: SPRING_SNAPPY };

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent pb-16 text-[#1D1D1F]">
      <Navbar />

      <PageTransition>
        <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%]">
          {/* Page Header */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                <Sparkles className="h-3.5 w-3.5 text-[#007AFF]" />
                Catalog Management
              </span>
              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
                Service Categories &amp; Pricing Catalog
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#3A3A3C] sm:text-[15px]">
                Manage laundry categories, unit pricing in PHP, and
                customer-facing service availability.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={openCreateCategoryModal}
                className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
              >
                <Plus className="h-4 w-4 text-[#007AFF]" />
                New Category
              </button>

              <button
                type="button"
                onClick={openCreateServiceModal}
                disabled={categories.length === 0}
                className="btn-apple-blue inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Add Service
              </button>
            </div>
          </div>

          {/* ====================================================================
              SECTION 1: Service Categories Management
          ==================================================================== */}
          <section
            aria-label="Service Categories"
            className="glass-panel glass-panel-dense mt-7 rounded-3xl p-5 sm:p-6"
          >
            <div className="flex flex-col gap-3 border-b border-slate-200/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                  <FolderKanban className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    Service Categories
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6E6E73] tabular-nums">
                    {loadingCategories
                      ? 'Loading categories...'
                      : `${categories.length} ${categories.length === 1 ? 'category' : 'categories'} configured`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openCreateCategoryModal}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.08] px-3.5 py-2 text-xs font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
              >
                <Plus className="h-3.5 w-3.5" />
                New Category
              </button>
            </div>

            {loadingCategories ? (
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <CardSkeleton key={idx} className="rounded-2xl" />
                ))}
              </div>
            ) : categories.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-300/80 bg-white/55 px-4 py-10 text-center">
                <p className="font-display text-sm font-bold text-[#1D1D1F]">
                  No service categories yet.
                </p>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Create your first category before adding laundry services.
                </p>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {categories.map((category) => (
                  <article
                    key={category.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/80 p-4 transition hover:border-slate-300/90 hover:bg-white sm:p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display min-w-0 break-words text-sm font-bold text-[#1D1D1F]">
                          {category.name}
                        </h3>
                        <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 font-sans text-[11px] font-bold text-[#007AFF] tabular-nums">
                          {category.serviceCount}{' '}
                          <span className="font-sans font-semibold">
                            {category.serviceCount === 1
                              ? 'service'
                              : 'services'}
                          </span>
                        </span>
                      </div>
                      <p className="mt-2 break-words text-xs leading-relaxed text-[#3A3A3C]">
                        {category.description || 'No description provided.'}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-slate-200/70 pt-3">
                      <button
                        type="button"
                        onClick={() => openEditCategoryModal(category)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:bg-slate-50 active:scale-[0.97]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#007AFF]" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingCategory(category)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* ====================================================================
              SECTION 2: Services & Pricing Catalog
          ==================================================================== */}
          <section aria-label="Services and Pricing Catalog" className="mt-6">
            {/* Frosted Filter Toolbar */}
            <div className="glass-panel rounded-3xl p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                    <Tag className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                      Services &amp; Pricing Catalog
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6E6E73] tabular-nums">
                      {loadingServices
                        ? 'Querying services...'
                        : `Showing ${services.length} ${services.length === 1 ? 'service' : 'services'}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-2.5 sm:max-w-xl sm:flex-row sm:items-center sm:justify-end">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                    <input
                      type="search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search services by name..."
                      aria-label="Search services by name"
                      className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-3.5 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                    />
                  </div>

                  <div className="relative sm:w-52">
                    <Filter className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                    <select
                      value={selectedCategoryId}
                      onChange={(e) => setSelectedCategoryId(e.target.value)}
                      aria-label="Filter by service category"
                      className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-7 pl-10 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                    >
                      <option value="">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setSelectedCategoryId('');
                      }}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Services Cards Grid */}
            <div className="mt-6">
              {loadingServices ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <CardSkeleton key={idx} className="rounded-3xl" />
                  ))}
                </div>
              ) : services.length === 0 ? (
                <div className="glass-panel rounded-3xl px-6 py-14 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                    <Tag className="h-5 w-5" />
                  </div>
                  <p className="font-display mt-3.5 text-base font-bold text-[#1D1D1F]">
                    {hasActiveFilters
                      ? 'No services match your search or selected category.'
                      : 'No laundry services found in the catalog yet.'}
                  </p>
                  <p className="mt-1 text-xs text-[#6E6E73]">
                    {hasActiveFilters
                      ? 'Try clearing your filters or searching a different keyword.'
                      : 'Click "Add Service" above to add your first pricing item.'}
                  </p>
                </div>
              ) : (
                <motion.div
                  key={`${selectedCategoryId}-${debouncedSearch}`}
                  variants={STAGGER_CONTAINER}
                  initial="hidden"
                  animate="visible"
                  className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
                >
                  {services.map((service) => {
                    const isToggling = togglingServiceId === service.id;

                    return (
                      <motion.article
                        key={service.id}
                        variants={FADE_UP_ITEM}
                        whileHover={hoverLift}
                        className="glass-panel glass-panel-dense flex flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                      >
                        <div>
                          {/* Top Row: Category Pill + Status Badge */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center rounded-full bg-[#007AFF]/10 px-2.5 py-1 text-xs font-semibold text-[#007AFF]">
                              {service.categoryName}
                            </span>

                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                service.is_active
                                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                                  : 'bg-slate-200/75 text-[#6E6E73] ring-1 ring-inset ring-slate-300/80'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  service.is_active
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-400'
                                }`}
                              />
                              {isToggling
                                ? 'Updating...'
                                : service.is_active
                                  ? 'Active'
                                  : 'Inactive'}
                            </span>
                          </div>

                          {/* Service Name */}
                          <h3 className="font-display mt-3.5 break-words text-lg font-bold tracking-tight text-[#1D1D1F]">
                            {service.name}
                          </h3>

                          {/* Rate Display in Clean Tabular Sans */}
                          <div className="mt-3 flex items-baseline gap-2">
                            <span className="font-sans text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                              {formatPHP(service.price_per_unit)}
                            </span>
                            <span className="rounded-xl bg-white/85 px-2.5 py-0.5 font-sans text-xs font-semibold text-[#6E6E73] ring-1 ring-slate-200/80">
                              {UNIT_LABEL[service.unit_type]}
                            </span>
                          </div>
                        </div>

                        {/* Footer Controls: Tactile Toggle + Edit / Delete */}
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={service.is_active}
                              aria-label={`Toggle ${service.name} active status`}
                              disabled={isToggling}
                              onClick={() =>
                                void handleToggleServiceActive(service)
                              }
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-all focus:ring-2 focus:ring-[#007AFF]/35 focus:outline-none active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ${
                                service.is_active
                                  ? 'bg-[#007AFF]'
                                  : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`switch-thumb-white inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                  service.is_active
                                    ? 'translate-x-6'
                                    : 'translate-x-1'
                                }`}
                              />
                            </button>
                            <span className="text-xs font-medium text-[#6E6E73]">
                              {service.is_active ? 'Visible' : 'Hidden'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditServiceModal(service)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#007AFF]" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingService(service)}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </motion.div>
              )}
            </div>
          </section>
        </main>
      </PageTransition>

      {/* Modals & Confirmation Dialogs */}
      <CategoryModal
        open={categoryModalOpen}
        editingCategory={editingCategory}
        existingNames={existingCategoryNames}
        saving={savingCategory}
        serverError={categoryModalError}
        onSubmit={handleSaveCategory}
        onClose={() => {
          if (!savingCategory) setCategoryModalOpen(false);
        }}
      />

      <ServiceModal
        open={serviceModalOpen}
        editingService={editingService}
        categories={categories}
        saving={savingService}
        serverError={serviceModalError}
        onSubmit={handleSaveService}
        onClose={() => {
          if (!savingService) setServiceModalOpen(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingCategory)}
        title="Delete Service Category?"
        description={
          deletingCategory
            ? deletingCategory.serviceCount > 0
              ? `Are you sure you want to delete "${deletingCategory.name}"? It currently has ${deletingCategory.serviceCount} linked service(s), so deletion will be blocked unless those services are moved or removed first.`
              : `Are you sure you want to permanently delete "${deletingCategory.name}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Category"
        loading={deleteCategoryLoading}
        onConfirm={() => void handleConfirmDeleteCategory()}
        onCancel={() => setDeletingCategory(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingService)}
        title="Delete Laundry Service?"
        description={
          deletingService
            ? `Are you sure you want to permanently delete "${deletingService.name}" (${formatPHP(deletingService.price_per_unit)} ${UNIT_LABEL[deletingService.unit_type]})? If this service is already linked to past orders, you will need to deactivate it instead.`
            : ''
        }
        confirmLabel="Delete Service"
        loading={deleteServiceLoading}
        onConfirm={() => void handleConfirmDeleteService()}
        onCancel={() => setDeletingService(null)}
      />
    </div>
  );
}

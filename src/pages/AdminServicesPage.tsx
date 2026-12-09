import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Filter,
  FolderKanban,
  Loader2,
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
import { supabase } from '../lib/supabase';
import type { Service, ServiceCategory, UnitType } from '../types/database';

interface CategoryWithCount extends ServiceCategory {
  serviceCount: number;
}

interface ServiceWithCategory extends Service {
  categoryName: string;
}

interface FeedbackBanner {
  type: 'success' | 'error';
  message: string;
}

const UNIT_LABEL: Record<UnitType, string> = {
  kg: 'per kg',
  piece: 'per piece',
  load: 'per load',
};

function formatPHP(value: number): string {
  return `₱${Number(value).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AdminServicesPage() {
  // Categories state
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ServiceCategory | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryModalError, setCategoryModalError] = useState<string | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryWithCount | null>(null);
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
  const [serviceModalError, setServiceModalError] = useState<string | null>(null);
  const [deletingService, setDeletingService] = useState<ServiceWithCategory | null>(null);
  const [deleteServiceLoading, setDeleteServiceLoading] = useState(false);
  const [togglingServiceId, setTogglingServiceId] = useState<string | null>(null);

  // Page-level feedback alert
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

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
      setFeedback({
        type: 'error',
        message: `Failed to load service categories: ${error.message}`,
      });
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
  }, []);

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
      setFeedback({
        type: 'error',
        message: `Failed to load laundry services: ${error.message}`,
      });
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
  }, [debouncedSearch, selectedCategoryId]);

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
        setCategoryModalError(
          error.code === '23505'
            ? 'A category with this name already exists. Please enter a unique name.'
            : error.message,
        );
        return;
      }

      setCategoryModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Updated category "${values.name}".`,
      });
      await Promise.all([fetchCategories(), fetchServices()]);
    } else {
      const { error } = await supabase.from('service_categories').insert({
        name: values.name,
        description: values.description,
      });

      setSavingCategory(false);

      if (error) {
        setCategoryModalError(
          error.code === '23505'
            ? 'A category with this name already exists. Please enter a unique name.'
            : error.message,
        );
        return;
      }

      setCategoryModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Created category "${values.name}".`,
      });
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
        setFeedback({
          type: 'error',
          message: `Cannot delete category "${target.name}" because ${target.serviceCount > 0 ? `${target.serviceCount} linked service(s) still belong` : 'services still belong'} to it. Move or delete those linked services first.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: `Failed to delete category "${target.name}": ${error.message}`,
        });
      }
      return;
    }

    if (selectedCategoryId === target.id) {
      setSelectedCategoryId('');
    }
    setFeedback({
      type: 'success',
      message: `Deleted category "${target.name}".`,
    });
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
        setServiceModalError(
          error.code === '23505'
            ? 'A service with this name already exists in the selected category.'
            : error.message,
        );
        return;
      }

      setServiceModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Updated service "${values.name}".`,
      });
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
        setServiceModalError(
          error.code === '23505'
            ? 'A service with this name already exists in the selected category.'
            : error.message,
        );
        return;
      }

      setServiceModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Added service "${values.name}" to the catalog.`,
      });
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
      setFeedback({
        type: 'error',
        message: `Could not update status for "${service.name}": ${error.message}`,
      });
      return;
    }

    setServices((prev) =>
      prev.map((item) =>
        item.id === service.id ? { ...item, is_active: nextActive } : item,
      ),
    );
    setFeedback({
      type: 'success',
      message: `"${service.name}" is now ${nextActive ? 'Active' : 'Inactive'}.`,
    });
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
        setFeedback({
          type: 'error',
          message: `Cannot delete "${target.name}" because it is already referenced by existing order items. Switch it to Inactive instead so it stays hidden from new orders while preserving order history.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: `Failed to delete service "${target.name}": ${error.message}`,
        });
      }
      return;
    }

    setFeedback({
      type: 'success',
      message: `Deleted service "${target.name}".`,
    });
    await Promise.all([fetchServices(), fetchCategories()]);
  };

  const hasActiveFilters = Boolean(searchInput.trim() || selectedCategoryId);

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Page Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
              <Sparkles className="h-3.5 w-3.5" />
              Catalog Management
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Service Categories &amp; Pricing Catalog
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage laundry categories, unit pricing in PHP, and customer-facing service
              availability.
            </p>
          </div>
        </div>

        {/* Dismissible Feedback Alert */}
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`mt-5 flex items-start justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm shadow-xs ${
              feedback.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span className="leading-relaxed">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss alert"
              className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ====================================================================
            SECTION 1: Service Categories Management
        ==================================================================== */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <FolderKanban className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Service Categories
                </h2>
                <p className="text-xs text-slate-500">
                  {loadingCategories
                    ? 'Loading categories...'
                    : `${categories.length} ${categories.length === 1 ? 'category' : 'categories'} configured`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateCategoryModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              New Category
            </button>
          </div>

          {loadingCategories ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              <span className="ml-2.5 text-sm text-slate-500">Loading categories...</span>
            </div>
          ) : categories.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700">No service categories yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Create your first category before adding laundry services.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {categories.map((category) => (
                <article
                  key={category.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-slate-300 hover:bg-white"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 break-words text-sm font-semibold text-slate-900">
                        {category.name}
                      </h3>
                      <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                        {category.serviceCount}{' '}
                        {category.serviceCount === 1 ? 'service' : 'services'}
                      </span>
                    </div>
                    <p className="mt-2 break-words text-xs leading-relaxed text-slate-600">
                      {category.description || 'No description provided.'}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-slate-200/80 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditCategoryModal(category)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCategory(category)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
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
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Tag className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Services &amp; Pricing Catalog
                </h2>
                <p className="text-xs text-slate-500">
                  {loadingServices
                    ? 'Querying services...'
                    : `Showing ${services.length} ${services.length === 1 ? 'service' : 'services'}`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openCreateServiceModal}
              disabled={categories.length === 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Service
            </button>
          </div>

          {/* Search & Category Filter Controls */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search services by name..."
                aria-label="Search services by name"
                className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              />
            </div>

            <div className="relative sm:w-64">
              <Filter className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                aria-label="Filter by service category"
                className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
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
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
                Reset
              </button>
            )}
          </div>

          {/* Services Content */}
          {loadingServices ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-sky-600" />
              <span className="ml-2.5 text-sm text-slate-500">Loading services...</span>
            </div>
          ) : services.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                {hasActiveFilters
                  ? 'No services match your search or selected category.'
                  : 'No laundry services found in the catalog yet.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {hasActiveFilters
                  ? 'Try clearing your filters or searching a different keyword.'
                  : 'Click "Add Service" above to add your first pricing item.'}
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table (md+) */}
              <div className="mt-5 hidden overflow-hidden rounded-xl border border-slate-200 md:block">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3.5">
                        Service Name
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Unit Type
                      </th>
                      <th scope="col" className="px-4 py-3.5 text-right">
                        Price / Unit
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3.5 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {services.map((service) => {
                      const isToggling = togglingServiceId === service.id;
                      return (
                        <tr
                          key={service.id}
                          className="transition hover:bg-slate-50/80"
                        >
                          <td className="px-4 py-3.5 font-semibold text-slate-900">
                            {service.name}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                              {service.categoryName}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {UNIT_LABEL[service.unit_type]}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900">
                            {formatPHP(service.price_per_unit)}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={service.is_active}
                                aria-label={`Toggle ${service.name} active status`}
                                disabled={isToggling}
                                onClick={() => void handleToggleServiceActive(service)}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:ring-2 focus:ring-sky-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                                  service.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                    service.is_active ? 'translate-x-6' : 'translate-x-1'
                                  }`}
                                />
                              </button>
                              <span
                                className={`text-xs font-semibold ${
                                  service.is_active
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {isToggling
                                  ? 'Updating...'
                                  : service.is_active
                                    ? 'Active'
                                    : 'Inactive'}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditServiceModal(service)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingService(service)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List (< md, 375px-friendly with zero horizontal overflow) */}
              <div className="mt-4 space-y-3 md:hidden">
                {services.map((service) => {
                  const isToggling = togglingServiceId === service.id;
                  return (
                    <article
                      key={service.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="break-words text-sm font-semibold text-slate-900">
                            {service.name}
                          </h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                              {service.categoryName}
                            </span>
                            <span className="inline-flex items-center rounded-md bg-slate-200/70 px-2 py-0.5 text-xs font-medium text-slate-700">
                              {UNIT_LABEL[service.unit_type]}
                            </span>
                          </div>
                        </div>

                        <p className="shrink-0 font-mono text-base font-bold text-slate-900">
                          {formatPHP(service.price_per_unit)}
                        </p>
                      </div>

                      <div className="mt-3.5 flex items-center justify-between border-t border-slate-200/80 pt-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={service.is_active}
                            aria-label={`Toggle ${service.name} active status`}
                            disabled={isToggling}
                            onClick={() => void handleToggleServiceActive(service)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                              service.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                service.is_active ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <span
                            className={`text-xs font-semibold ${
                              service.is_active ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {isToggling
                              ? 'Saving...'
                              : service.is_active
                                ? 'Active'
                                : 'Inactive'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditServiceModal(service)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingService(service)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </main>

      {/* Modals & Confirmation Dialogs */}
      <CategoryModal
        open={categoryModalOpen}
        editingCategory={editingCategory}
        existingNames={existingCategoryNames}
        saving={savingCategory}
        serverError={categoryModalError}
        onSubmit={handleSaveCategory}
        onClose={() => setCategoryModalOpen(false)}
      />

      <ServiceModal
        open={serviceModalOpen}
        editingService={editingService}
        categories={categories}
        saving={savingService}
        serverError={serviceModalError}
        onSubmit={handleSaveService}
        onClose={() => setServiceModalOpen(false)}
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

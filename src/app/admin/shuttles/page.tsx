'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
    Plus,
    Search,
    MapPin,
    Clock,
    Bus,
    Loader2,
    Pencil,
    Trash2,
    RefreshCw,
    AlertTriangle,
    CheckCircle2,
    FileBadge,
    ExternalLink,
    Download,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { AdContainer } from '@/components/ads/ad-container';
import { SHUTTLE_ADS_LEFT, SHUTTLE_ADS_RIGHT } from '@/lib/ads/service-ads';
import { toast } from 'sonner';
import {
    ShuttleProductEditor,
    type ShuttleFormValues,
} from '@/components/admin/products/shuttle-product-editor';
import {
    adminProductsFetch,
    buildShuttleApiPayload,
    formatPriceUnit,
    PLATFORM_HOTEL_VALUE,
    type AdminShuttleProduct,
} from '@/lib/admin-products-api';
import { useAdminProducts } from '@/hooks/use-admin-products';

export default function AdminShuttlesPage() {
    const { items, hotels, legacyCmsItems, loading, error, refetch } =
        useAdminProducts('shuttles');
    const [search, setSearch] = useState('');
    const [hotelFilter, setHotelFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<AdminShuttleProduct | null>(null);
    const [saving, setSaving] = useState(false);
    const [busyKey, setBusyKey] = useState<string | null>(null);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((row) => {
            if (hotelFilter && row.hotel_id !== hotelFilter) return false;
            if (statusFilter && row.status !== statusFilter) return false;
            if (!q) return true;
            return [
                row.name,
                row.provider_name,
                row.provider_phone,
                row.hotel_name,
                row.from,
                row.to,
                row.plate_number,
                row.vehicle_type,
                row.vehicle_brand,
                row.vehicle_model,
                row.driver_name,
                row.driver_license_no,
                ...row.sites,
            ]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
        });
    }, [items, search, hotelFilter, statusFilter]);

    const liveCount = useMemo(
        () =>
            items.filter(
                (r) =>
                    r.status === 'active' &&
                    (r.hotel_status === 'published' || r.is_platform_catalog),
            ).length,
        [items],
    );

    const openAdd = () => {
        setEditing(null);
        setModalOpen(true);
    };

    const openEdit = (row: AdminShuttleProduct) => {
        setEditing(row);
        setModalOpen(true);
    };

    const handleSubmit = async (values: ShuttleFormValues) => {
        setSaving(true);
        try {
            const body = buildShuttleApiPayload(values);
            if (editing) {
                await adminProductsFetch(
                    `shuttles/${encodeURIComponent(editing.hotel_id)}/${encodeURIComponent(editing.id)}`,
                    {
                        method: 'PUT',
                        body: JSON.stringify(body),
                    },
                );
                toast.success('Shuttle updated');
            } else {
                await adminProductsFetch('shuttles', {
                    method: 'POST',
                    body: JSON.stringify(body),
                });
                toast.success('Shuttle created');
            }
            setModalOpen(false);
            setEditing(null);
            await refetch();
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Save failed');
            throw e;
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (row: AdminShuttleProduct) => {
        if (
            typeof window !== 'undefined' &&
            !window.confirm(`Delete shuttle "${row.name}"?`)
        ) {
            return;
        }
        const key = `${row.hotel_id}:${row.id}`;
        setBusyKey(key);
        try {
            await adminProductsFetch(
                `shuttles/${encodeURIComponent(row.hotel_id)}/${encodeURIComponent(row.id)}`,
                { method: 'DELETE' },
            );
            toast.success('Shuttle deleted');
            await refetch();
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Delete failed');
        } finally {
            setBusyKey(null);
        }
    };

    const handleImportLegacy = async (row: Record<string, unknown>) => {
        setSaving(true);
        try {
            await adminProductsFetch('shuttles', {
                method: 'POST',
                body: JSON.stringify({
                    hotel_id: PLATFORM_HOTEL_VALUE,
                    name: String(row.name || 'Imported Shuttle'),
                    from: String(row.pickup_location || 'Airport'),
                    to: String(row.dropoff_location || 'City Hotel'),
                    vehicle_type: String(row.vehicle_type || 'Van'),
                    schedule: String(row.schedule || ''),
                    capacity: Math.max(1, Number(row.capacity) || 4),
                    price: 0,
                    currency: 'ETB',
                    plate_number: 'PENDING',
                    notes: String(row.notes || ''),
                    status:
                        String(row.status || '').toLowerCase() === 'inactive'
                            ? 'inactive'
                            : 'active',
                }),
            });
            toast.success(`Imported "${String(row.name)}" into live catalog`);
            await refetch();
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Import failed');
        } finally {
            setSaving(false);
        }
    };

    return (
        <AdContainer leftAds={SHUTTLE_ADS_LEFT} rightAds={SHUTTLE_ADS_RIGHT}>
            <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold text-brand-dark">
                            Manage Shuttles &amp; Fleet
                        </h1>
                        <p className="text-gray-500 text-sm">
                            Unified BookAddis API fleet catalog — plate numbers, driver licenses, brand/model, covered sites, and pricing.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="outline"
                            onClick={() => void refetch()}
                            disabled={loading}
                            className="gap-1.5"
                        >
                            <RefreshCw
                                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                            />
                            Refresh
                        </Button>
                        <Button
                            onClick={openAdd}
                            className="bg-brand-primary hover:bg-brand-secondary text-white gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Add Shuttle
                        </Button>
                    </div>
                </div>

                {/* Stats Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <p className="text-[11px] font-bold uppercase text-slate-500">
                            Total Vehicles
                        </p>
                        <p className="text-2xl font-extrabold text-brand-dark mt-0.5">
                            {items.length}
                        </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3">
                        <p className="text-[11px] font-bold uppercase text-emerald-700">
                            Live to Guests
                        </p>
                        <p className="text-2xl font-extrabold text-emerald-900 mt-0.5">
                            {liveCount}
                        </p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3 col-span-2 sm:col-span-1">
                        <p className="text-[11px] font-bold uppercase text-amber-800">
                            Draft / Maintenance
                        </p>
                        <p className="text-2xl font-extrabold text-amber-900 mt-0.5">
                            {items.length - liveCount}
                        </p>
                    </div>
                </div>

                {error ? (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center justify-between gap-2">
                        <span>{error}</span>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void refetch()}
                        >
                            Retry
                        </Button>
                    </div>
                ) : null}

                {legacyCmsItems.length > 0 ? (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-teal-900 uppercase tracking-wider">
                                Legacy Strapi CMS Shuttles Found ({legacyCmsItems.length})
                            </p>
                            <p className="text-[11px] text-teal-700">
                                Import into live BookAddis API then fill in plate/price details.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {legacyCmsItems.map((row, idx) => (
                                <Button
                                    key={String(row.id ?? idx)}
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={saving}
                                    onClick={() => void handleImportLegacy(row)}
                                    className="bg-white gap-1.5 text-xs"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    Import &ldquo;{String(row.name)}&rdquo;
                                </Button>
                            ))}
                        </div>
                    </div>
                ) : null}

                {/* Filters */}
                <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                            placeholder="Search route, plate, brand, driver, sites..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="pl-10 bg-gray-50 border-gray-200"
                        />
                    </div>
                    <select
                        className="h-10 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm"
                        value={hotelFilter}
                        onChange={(e) => setHotelFilter(e.target.value)}
                    >
                        <option value="">All Properties ({hotels.length})</option>
                        {hotels.map((h) => (
                            <option key={h.id} value={h.id}>
                                {h.is_platform_catalog
                                    ? 'Standalone / Independent Cars'
                                    : h.name}
                            </option>
                        ))}
                    </select>
                    <select
                        className="h-10 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                    >
                        <option value="">All Statuses</option>
                        <option value="active">Active</option>
                        <option value="maintenance">Maintenance</option>
                        <option value="inactive">Inactive</option>
                    </select>
                </div>

                {/* Table */}
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
                    {loading ? (
                        <div className="flex items-center justify-center py-16 text-gray-500 gap-2">
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Loading shuttles from BookAddis API…
                        </div>
                    ) : (
                        <table className="w-full text-left min-w-[820px]">
                            <thead className="bg-gray-50 border-b border-gray-100">
                                <tr>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Vehicle &amp; Service
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Route &amp; Covered Sites
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Driver &amp; License
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Fare &amp; Cap
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Visibility
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-6 py-12 text-center text-gray-500 text-sm"
                                        >
                                            No shuttles match your filter. Click &ldquo;Add Shuttle&rdquo; above to add a vehicle.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((row) => {
                                        const isHotelPublished =
                                            row.hotel_status === 'published' ||
                                            row.is_platform_catalog;
                                        const isLiveToGuests =
                                            row.status === 'active' && isHotelPublished;
                                        const key = `${row.hotel_id}:${row.id}`;
                                        const busy = busyKey === key;

                                        return (
                                            <tr
                                                key={key}
                                                className="hover:bg-gray-50/80 transition-colors"
                                            >
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-12 w-20 rounded-lg bg-gray-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">
                                                            {row.image_url ? (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <img
                                                                    src={row.image_url}
                                                                    alt={row.name}
                                                                    className="h-full w-full object-cover"
                                                                />
                                                            ) : (
                                                                <Bus className="w-5 h-5 text-gray-400" />
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="font-extrabold text-brand-dark truncate max-w-[200px]">
                                                                {row.name}
                                                            </div>
                                                            <div className="text-xs text-gray-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                                                                <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700 font-semibold">
                                                                    {row.plate_number || 'No plate'}
                                                                </span>
                                                                <span>
                                                                    {[
                                                                        row.vehicle_brand,
                                                                        row.vehicle_model,
                                                                        row.vehicle_type,
                                                                    ]
                                                                        .filter(Boolean)
                                                                        .join(' ')}
                                                                </span>
                                                            </div>
                                                            <div className="text-[11px] text-gray-400 mt-0.5">
                                                                {row.is_platform_catalog
                                                                    ? row.provider_name ||
                                                                      'Standalone Car / Fleet'
                                                                    : row.provider_name
                                                                      ? `${row.provider_name} (${row.hotel_name})`
                                                                      : row.hotel_name}
                                                                {row.provider_phone
                                                                    ? ` · ${row.provider_phone}`
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-sm max-w-[230px]">
                                                    <div className="flex items-center gap-1.5 text-gray-700 font-medium">
                                                        <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                                                        <span className="truncate">
                                                            {row.from} → {row.to}
                                                        </span>
                                                    </div>
                                                    {row.schedule ? (
                                                        <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5 truncate">
                                                            <Clock className="w-3 h-3 shrink-0" />
                                                            {row.schedule}
                                                        </div>
                                                    ) : null}
                                                    {row.sites.length > 0 ? (
                                                        <div className="flex flex-wrap gap-1 mt-1">
                                                            {row.sites.slice(0, 3).map((s) => (
                                                                <span
                                                                    key={s}
                                                                    className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 text-[10px] font-medium"
                                                                >
                                                                    {s}
                                                                </span>
                                                            ))}
                                                            {row.sites.length > 3 ? (
                                                                <span className="text-[10px] text-gray-400">
                                                                    +{row.sites.length - 3}
                                                                </span>
                                                            ) : null}
                                                        </div>
                                                    ) : null}
                                                </td>
                                                <td className="px-5 py-4 text-xs">
                                                    <div className="font-semibold text-gray-800">
                                                        {row.driver_name || 'Unassigned'}
                                                    </div>
                                                    {row.driver_phone ? (
                                                        <div className="text-gray-500">
                                                            {row.driver_phone}
                                                        </div>
                                                    ) : null}
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                        {row.driver_license_no ? (
                                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-mono text-[11px]">
                                                                <FileBadge className="w-3 h-3" />
                                                                {row.driver_license_no}
                                                            </span>
                                                        ) : null}
                                                        {row.driver_license_url ? (
                                                            <a
                                                                href={row.driver_license_url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-0.5 text-brand-primary underline font-semibold"
                                                            >
                                                                Doc
                                                                <ExternalLink className="w-3 h-3" />
                                                            </a>
                                                        ) : null}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="font-bold text-brand-dark tabular-nums">
                                                        {row.currency}{' '}
                                                        {Number(row.price).toLocaleString()}
                                                    </div>
                                                    <div className="text-[11px] text-gray-500">
                                                        {formatPriceUnit(row.price_unit)} ·{' '}
                                                        {row.capacity} seats
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4">
                                                    {isLiveToGuests ? (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                            <CheckCircle2 className="w-3 h-3" />
                                                            Live to guests
                                                        </span>
                                                    ) : !isHotelPublished ? (
                                                        <div className="space-y-1">
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                                                <AlertTriangle className="w-3 h-3" />
                                                                Hotel {row.hotel_status}
                                                            </span>
                                                            <div>
                                                                <Link
                                                                    href={`/admin/hotel/${row.hotel_id}/shuttles`}
                                                                    className="text-[11px] text-brand-primary underline"
                                                                >
                                                                    Open hotel portal
                                                                </Link>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-600">
                                                            {row.status}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-4 text-right">
                                                    <div className="inline-flex items-center gap-1">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() => openEdit(row)}
                                                            disabled={busy}
                                                            aria-label={`Edit ${row.name}`}
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() =>
                                                                void handleDelete(row)
                                                            }
                                                            disabled={busy}
                                                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                                            aria-label={`Delete ${row.name}`}
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    )}
                </div>

                <Modal
                    isOpen={modalOpen}
                    onClose={() => {
                        if (!saving) {
                            setModalOpen(false);
                            setEditing(null);
                        }
                    }}
                    title={
                        editing ? `Edit Shuttle — ${editing.name}` : 'Add Shuttle'
                    }
                >
                    <div className="max-h-[74vh] overflow-y-auto pr-1">
                        <ShuttleProductEditor
                            hotels={hotels}
                            initialValue={editing}
                            saving={saving}
                            onCancel={() => {
                                setModalOpen(false);
                                setEditing(null);
                            }}
                            onSubmit={handleSubmit}
                        />
                    </div>
                </Modal>
            </div>
        </AdContainer>
    );
}

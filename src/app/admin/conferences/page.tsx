'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
    Plus,
    Search,
    MapPin,
    Users,
    Loader2,
    Pencil,
    Trash2,
    RefreshCw,
    Building2,
    AlertTriangle,
    CheckCircle2,
    Layers,
    Download,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { AdContainer } from '@/components/ads/ad-container';
import {
    CONFERENCE_ADS_LEFT,
    CONFERENCE_ADS_RIGHT,
} from '@/lib/ads/service-ads';
import { toast } from 'sonner';
import {
    ConferenceProductEditor,
    type ConferenceFormValues,
} from '@/components/admin/products/conference-product-editor';
import {
    adminProductsFetch,
    buildConferenceApiPayload,
    formatPriceUnit,
    PLATFORM_HOTEL_VALUE,
    type AdminConferenceProduct,
} from '@/lib/admin-products-api';
import {
    extractStrapiBannerUrl,
    useAdminProducts,
} from '@/hooks/use-admin-products';

export default function AdminConferencesPage() {
    const { items, hotels, legacyCmsItems, loading, error, refetch } =
        useAdminProducts('conferences');
    const [search, setSearch] = useState('');
    const [hotelFilter, setHotelFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<AdminConferenceProduct | null>(null);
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
                row.venue_name,
                row.city,
                row.hotel_city,
                row.location,
                ...row.features,
                ...row.setup_styles,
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

    const openEdit = (row: AdminConferenceProduct) => {
        setEditing(row);
        setModalOpen(true);
    };

    const handleSubmit = async (values: ConferenceFormValues) => {
        setSaving(true);
        try {
            const body = buildConferenceApiPayload(values);
            if (editing) {
                await adminProductsFetch(
                    `conferences/${encodeURIComponent(editing.hotel_id)}/${encodeURIComponent(editing.id)}`,
                    {
                        method: 'PUT',
                        body: JSON.stringify(body),
                    },
                );
                toast.success('Conference hall updated');
            } else {
                await adminProductsFetch('conferences', {
                    method: 'POST',
                    body: JSON.stringify(body),
                });
                toast.success('Conference hall created');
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

    const handleDelete = async (row: AdminConferenceProduct) => {
        if (
            typeof window !== 'undefined' &&
            !window.confirm(`Delete conference hall "${row.name}"?`)
        ) {
            return;
        }
        const key = `${row.hotel_id}:${row.id}`;
        setBusyKey(key);
        try {
            await adminProductsFetch(
                `conferences/${encodeURIComponent(row.hotel_id)}/${encodeURIComponent(row.id)}`,
                { method: 'DELETE' },
            );
            toast.success('Conference hall deleted');
            await refetch();
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Delete failed');
        } finally {
            setBusyKey(null);
        }
    };

    const handleImportLegacy = async (row: Record<string, unknown>) => {
        const bannerUrl = extractStrapiBannerUrl(row);
        setSaving(true);
        try {
            await adminProductsFetch('conferences', {
                method: 'POST',
                body: JSON.stringify({
                    hotel_id: PLATFORM_HOTEL_VALUE,
                    name: String(row.name || 'Imported Conference Hall'),
                    venue_name: String(row.venue || ''),
                    location: String(row.venue || ''),
                    capacity: Math.max(1, Number(row.capacity) || 100),
                    price: Number(row.price) || 0,
                    currency: 'ETB',
                    price_unit: 'per_day',
                    description: String(row.description || ''),
                    image_url: bannerUrl,
                    images: bannerUrl ? [bannerUrl] : [],
                    status: 'active',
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
        <AdContainer leftAds={CONFERENCE_ADS_LEFT} rightAds={CONFERENCE_ADS_RIGHT}>
            <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-extrabold text-brand-dark">
                            Manage Conference Halls
                        </h1>
                        <p className="text-gray-500 text-sm">
                            Unified BookAddis API catalog — all hotel partner &amp; platform conference venues.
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
                            Add Conference Hall
                        </Button>
                    </div>
                </div>

                {/* Stats Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <p className="text-[11px] font-bold uppercase text-slate-500">
                            Total Halls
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
                            Draft / Hidden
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
                                Legacy Strapi CMS Conferences Found ({legacyCmsItems.length})
                            </p>
                            <p className="text-[11px] text-teal-700">
                                Import into live BookAddis API so guests can view and book them.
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
                            placeholder="Search hall, hotel, city, equipment..."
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
                                    ? 'Standalone / Independent Venues'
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
                        <option value="inactive">Inactive</option>
                    </select>
                </div>

                {/* Table */}
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
                    {loading ? (
                        <div className="flex items-center justify-center py-16 text-gray-500 gap-2">
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Loading conference halls from BookAddis API…
                        </div>
                    ) : (
                        <table className="w-full text-left min-w-[760px]">
                            <thead className="bg-gray-50 border-b border-gray-100">
                                <tr>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Conference Hall
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Property &amp; Location
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Capacity &amp; Setups
                                    </th>
                                    <th className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                        Price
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
                                            No conference halls match your filter. Click &ldquo;Add Conference Hall&rdquo; above to create one.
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
                                                                <Building2 className="w-5 h-5 text-gray-400" />
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="font-extrabold text-brand-dark truncate max-w-[210px]">
                                                                {row.name}
                                                            </div>
                                                            <div className="text-xs text-gray-500 truncate max-w-[210px]">
                                                                {row.venue_name ||
                                                                    row.features.slice(0, 3).join(' · ') ||
                                                                    '—'}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-sm">
                                                    <div className="font-semibold text-gray-800">
                                                        {row.is_platform_catalog
                                                            ? row.provider_name ||
                                                              'Standalone Venue'
                                                            : row.provider_name
                                                              ? `${row.provider_name} (${row.hotel_name})`
                                                              : row.hotel_name}
                                                    </div>
                                                    {row.provider_phone ? (
                                                        <div className="text-[11px] text-gray-500">
                                                            Contact: {row.provider_phone}
                                                        </div>
                                                    ) : null}
                                                    <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5">
                                                        <MapPin className="w-3 h-3 shrink-0" />
                                                        {[row.location, row.city || row.hotel_city]
                                                            .filter(Boolean)
                                                            .join(', ') || 'Addis Ababa'}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-4 text-sm">
                                                    <div className="flex items-center gap-1.5 font-semibold text-brand-dark">
                                                        <Users className="w-3.5 h-3.5 text-gray-400" />
                                                        {row.capacity} guests
                                                        {row.area_sqm ? (
                                                            <span className="text-xs font-normal text-gray-500 inline-flex items-center gap-0.5">
                                                                · <Layers className="w-3 h-3" /> {row.area_sqm}m²
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                    {row.setup_styles.length > 0 ? (
                                                        <p className="text-xs text-gray-500 mt-0.5 truncate max-w-[180px]">
                                                            {row.setup_styles.join(', ')}
                                                        </p>
                                                    ) : null}
                                                </td>
                                                <td className="px-5 py-4">
                                                    <div className="font-bold text-brand-dark tabular-nums">
                                                        {row.currency}{' '}
                                                        {Number(row.price).toLocaleString()}
                                                    </div>
                                                    <div className="text-[11px] text-gray-500">
                                                        {formatPriceUnit(row.price_unit)}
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
                                                                    href={`/admin/hotel/${row.hotel_id}/conferences`}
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
                        editing
                            ? `Edit Hall — ${editing.name}`
                            : 'Add Conference Hall'
                    }
                >
                    <div className="max-h-[74vh] overflow-y-auto pr-1">
                        <ConferenceProductEditor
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

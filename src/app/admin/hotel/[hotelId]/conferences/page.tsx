'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    Building2,
    CheckCircle2,
    AlertTriangle,
    Pencil,
    Trash2,
    Users,
    MapPin,
    Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { hotelAdminFetch } from '@/lib/hotel-admin-api';
import { AdminLoader } from '@/components/ui/admin-loader';
import {
    ConferenceProductEditor,
    type ConferenceFormValues,
} from '@/components/admin/products/conference-product-editor';
import {
    formatPriceUnit,
    normalizeProductImages,
    parseTagList,
    type AdminConferenceProduct,
} from '@/lib/admin-products-api';

type RawHallRecord = Record<string, unknown>;

function toAdminHall(
    raw: RawHallRecord,
    hotel: {
        id: string;
        name?: string;
        city?: string | null;
        location?: string | null;
        status?: string;
        default_currency?: string;
    },
    idx: number,
): AdminConferenceProduct {
    const images = normalizeProductImages(
        typeof raw.image_url === 'string' ? raw.image_url : null,
        raw.images ?? raw.photos,
    );
    const areaRaw = Number(raw.area_sqm ?? raw.areaSqm);
    return {
        id: String(raw.id || `conference-${hotel.id.slice(0, 8)}-${idx}`),
        hotel_id: hotel.id,
        hotel_name: hotel.name || 'Property',
        hotel_city: hotel.city ?? null,
        hotel_location: hotel.location ?? null,
        hotel_status: hotel.status || 'draft',
        is_platform_catalog: false,
        name: String(raw.name || 'Conference hall'),
        venue_name:
            typeof raw.venue_name === 'string'
                ? raw.venue_name
                : typeof raw.venueName === 'string'
                  ? raw.venueName
                  : null,
        city: typeof raw.city === 'string' ? raw.city : hotel.city ?? null,
        location:
            typeof raw.location === 'string'
                ? raw.location
                : hotel.location ?? null,
        capacity: Math.max(1, Number(raw.capacity) || 50),
        price: Number(String(raw.price ?? '0').replace(/,/g, '')) || 0,
        currency: String(raw.currency || hotel.default_currency || 'ETB').toUpperCase(),
        price_unit:
            typeof raw.price_unit === 'string' ? raw.price_unit : 'per_day',
        setup_styles: parseTagList(raw.setup_styles ?? raw.setupStyles),
        area_sqm: Number.isFinite(areaRaw) && areaRaw > 0 ? areaRaw : null,
        image_url: images[0] ?? null,
        images,
        features: parseTagList(raw.features ?? raw.amenities),
        description:
            typeof raw.description === 'string' ? raw.description : null,
        status: String(raw.status || 'active').toLowerCase(),
        product_kind: 'conference',
    };
}

function serializeHall(
    id: string,
    values: ConferenceFormValues,
): RawHallRecord {
    return {
        id,
        name: values.name,
        venue_name: values.venue_name || undefined,
        city: values.city || undefined,
        location: values.location || undefined,
        capacity: String(Math.max(1, Number(values.capacity) || 1)),
        area_sqm: values.area_sqm ? Number(values.area_sqm) : null,
        price: values.price.trim() || '0',
        currency: values.currency,
        price_unit: values.price_unit,
        setup_styles: values.setup_styles,
        features: values.features.join(', '),
        description: values.description || '',
        image_url: values.images[0] ?? null,
        images: values.images,
        status: values.status,
    };
}

/**
 * Hotel-owned conference halls stored on hotel.media.conference_halls.
 * Guests book on /conferences using Nest booking checkout verification.
 */
export default function HotelConferencesPage() {
    const params = useParams();
    const hotelId = String(params.hotelId || '');
    const [hotelMeta, setHotelMeta] = useState<{
        id: string;
        name?: string;
        city?: string | null;
        location?: string | null;
        status?: string;
        default_currency?: string;
    }>({ id: hotelId });
    const [halls, setHalls] = useState<AdminConferenceProduct[]>([]);
    const [mediaRest, setMediaRest] = useState<Record<string, unknown>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<AdminConferenceProduct | null>(null);

    const load = async () => {
        setLoading(true);
        try {
            const hotel = await hotelAdminFetch<{
                id?: string;
                name?: string;
                city?: string | null;
                location?: string | null;
                status?: string;
                default_currency?: string;
                media?: Record<string, unknown> | null;
            }>(`hotels/${hotelId}`);

            const meta = {
                id: hotel.id || hotelId,
                name: hotel.name,
                city: hotel.city ?? null,
                location: hotel.location ?? null,
                status: hotel.status || 'draft',
                default_currency: hotel.default_currency || 'ETB',
            };
            setHotelMeta(meta);

            const media = (hotel.media || {}) as Record<string, unknown>;
            const {
                conference_halls: raw1,
                conferenceHalls: raw2,
                ...rest
            } = media;
            setMediaRest(rest);

            const list = Array.isArray(raw1)
                ? raw1
                : Array.isArray(raw2)
                  ? raw2
                  : [];
            setHalls(
                list
                    .filter(
                        (item): item is RawHallRecord =>
                            Boolean(item) && typeof item === 'object',
                    )
                    .map((item, idx) => toAdminHall(item, meta, idx)),
            );
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (hotelId) void load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hotelId]);

    const persist = async (next: AdminConferenceProduct[]) => {
        setSaving(true);
        try {
            const payloadHalls = next.map((h) => ({
                id: h.id,
                name: h.name,
                venue_name: h.venue_name || undefined,
                city: h.city || undefined,
                location: h.location || undefined,
                capacity: String(h.capacity),
                area_sqm: h.area_sqm ?? null,
                price: String(h.price),
                currency: h.currency,
                price_unit: h.price_unit,
                setup_styles: h.setup_styles,
                features: h.features.join(', '),
                description: h.description || '',
                image_url: h.images[0] ?? h.image_url ?? null,
                images: h.images,
                status: h.status,
            }));

            await hotelAdminFetch(`hotels/${hotelId}`, {
                method: 'PUT',
                body: JSON.stringify({
                    media: {
                        ...mediaRest,
                        conference_halls: payloadHalls,
                    },
                }),
            });
            setHalls(next);
            toast.success('Conference halls saved');
        } catch (e) {
            toast.error((e as Error).message);
            throw e;
        } finally {
            setSaving(false);
        }
    };

    const handleSubmit = async (values: ConferenceFormValues) => {
        const targetId = editing?.id || crypto.randomUUID();
        const serialized = serializeHall(targetId, values);
        const normalized = toAdminHall(serialized, hotelMeta, halls.length);

        const next = editing
            ? halls.map((h) => (h.id === editing.id ? normalized : h))
            : [...halls, normalized];

        await persist(next);
        setEditing(null);
    };

    const toggleStatus = (hall: AdminConferenceProduct) => {
        const nextStatus = hall.status === 'active' ? 'inactive' : 'active';
        const next = halls.map((h) =>
            h.id === hall.id ? { ...h, status: nextStatus } : h,
        );
        void persist(next);
    };

    if (loading) return <AdminLoader label="Loading conference halls…" />;

    const isPublished = hotelMeta.status === 'published';

    return (
        <div className="space-y-6 max-w-4xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold text-brand-dark">
                        Conference halls
                    </h1>
                    <p className="text-sm text-slate-600 mt-1">
                        Publish meeting halls with multi-photo galleries, pricing units,
                        setup layouts, and AV equipment.
                    </p>
                </div>
                <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 ${
                        isPublished
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                >
                    {isPublished ? (
                        <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Property live on BookAddis
                        </>
                    ) : (
                        <>
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Property {hotelMeta.status || 'draft'}
                        </>
                    )}
                </span>
            </div>

            {!isPublished ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p>
                        Saved conference halls are stored safely on your property and visible
                        in Super Admin, but will stay hidden from public guest searches until
                        this property&apos;s verification status is <strong>published</strong>.
                    </p>
                </div>
            ) : null}

            <div className="space-y-2">
                {editing ? (
                    <div className="flex items-center justify-between rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-900">
                        <span>
                            Editing: <strong>{editing.name}</strong>
                        </span>
                        <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="font-bold underline"
                        >
                            Cancel edit
                        </button>
                    </div>
                ) : null}
                <ConferenceProductEditor
                    fixedHotelId={hotelId}
                    initialValue={
                        editing ?? {
                            hotel_id: hotelId,
                            city: hotelMeta.city,
                            location: hotelMeta.location,
                            currency: hotelMeta.default_currency || 'ETB',
                        }
                    }
                    saving={saving}
                    onCancel={editing ? () => setEditing(null) : undefined}
                    onSubmit={handleSubmit}
                />
            </div>

            <div className="space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                        Saved Halls ({halls.length})
                    </h2>
                </div>

                {halls.length === 0 ? (
                    <p className="text-sm text-slate-500 rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center">
                        No conference halls yet. Use the form above to add a hall with photos and price.
                    </p>
                ) : (
                    halls.map((h) => (
                        <div
                            key={h.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-4 shadow-xs"
                        >
                            <div className="relative w-full sm:w-44 h-32 rounded-lg bg-slate-100 overflow-hidden shrink-0">
                                {h.image_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={h.image_url}
                                        alt={h.name}
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                                        <Building2 className="w-7 h-7" />
                                    </div>
                                )}
                                {h.images.length > 1 ? (
                                    <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/70 text-white text-[10px] font-bold px-2 py-0.5">
                                        {h.images.length} photos
                                    </span>
                                ) : null}
                            </div>

                            <div className="flex-1 min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="font-bold text-brand-dark text-base">
                                                {h.name}
                                            </p>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                    h.status === 'active'
                                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                {h.status}
                                            </span>
                                        </div>
                                        {(h.venue_name || h.location || h.city) && (
                                            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                                {[h.venue_name, h.location, h.city]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </p>
                                        )}
                                    </div>
                                    <div className="text-right shrink-0">
                                        <p className="text-sm font-extrabold text-brand-dark tabular-nums">
                                            {h.currency}{' '}
                                            {Number(h.price).toLocaleString()}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            {formatPriceUnit(h.price_unit)}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                                    <span className="inline-flex items-center gap-1 font-medium">
                                        <Users className="w-3.5 h-3.5 text-brand-primary" />
                                        {h.capacity} guests
                                    </span>
                                    {h.area_sqm ? (
                                        <span className="inline-flex items-center gap-1 font-medium">
                                            <Layers className="w-3.5 h-3.5 text-slate-400" />
                                            {h.area_sqm} m²
                                        </span>
                                    ) : null}
                                    {h.setup_styles.length > 0 ? (
                                        <span className="text-slate-500">
                                            Setups: {h.setup_styles.join(', ')}
                                        </span>
                                    ) : null}
                                </div>

                                {h.features.length > 0 ? (
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                        {h.features.map((f) => (
                                            <span
                                                key={f}
                                                className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px]"
                                            >
                                                {f}
                                            </span>
                                        ))}
                                    </div>
                                ) : null}

                                {h.description ? (
                                    <p className="text-xs text-slate-500 line-clamp-2">
                                        {h.description}
                                    </p>
                                ) : null}
                            </div>

                            <div className="flex sm:flex-col gap-2 justify-end shrink-0">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={saving}
                                    onClick={() => {
                                        setEditing(h);
                                        window.scrollTo({
                                            top: 0,
                                            behavior: 'smooth',
                                        });
                                    }}
                                >
                                    <Pencil className="w-3.5 h-3.5 mr-1" />
                                    Edit
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={saving}
                                    onClick={() => toggleStatus(h)}
                                >
                                    {h.status === 'active'
                                        ? 'Deactivate'
                                        : 'Activate'}
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="text-red-600 hover:text-red-700"
                                    disabled={saving}
                                    onClick={() =>
                                        void persist(
                                            halls.filter((x) => x.id !== h.id),
                                        )
                                    }
                                >
                                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                                    Remove
                                </Button>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    AlertTriangle,
    Bus,
    CheckCircle2,
    ExternalLink,
    FileBadge,
    MapPin,
    Pencil,
    ShieldCheck,
    Trash2,
    Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { hotelAdminFetch } from '@/lib/hotel-admin-api';
import { AdminLoader } from '@/components/ui/admin-loader';
import {
    ShuttleProductEditor,
    type ShuttleFormValues,
} from '@/components/admin/products/shuttle-product-editor';
import {
    formatPriceUnit,
    normalizeProductImages,
    normalizeProductMediaUrl,
    parseTagList,
    type AdminShuttleProduct,
} from '@/lib/admin-products-api';

type RawShuttleRecord = Record<string, unknown>;

function toAdminShuttle(
    raw: RawShuttleRecord,
    hotel: {
        id: string;
        name?: string;
        city?: string | null;
        location?: string | null;
        status?: string;
        default_currency?: string;
    },
    idx: number,
): AdminShuttleProduct {
    const images = normalizeProductImages(
        typeof raw.image_url === 'string' ? raw.image_url : null,
        raw.images ?? raw.photos,
    );
    const licenseUrl = normalizeProductMediaUrl(
        typeof raw.driver_license_url === 'string'
            ? raw.driver_license_url
            : typeof raw.driverLicenseUrl === 'string'
              ? raw.driverLicenseUrl
              : null,
    );
    const licenseNo =
        typeof raw.driver_license_no === 'string'
            ? raw.driver_license_no
            : typeof raw.driverLicenseNo === 'string'
              ? raw.driverLicenseNo
              : null;

    return {
        id: String(raw.id || `shuttle-${hotel.id.slice(0, 8)}-${idx}`),
        hotel_id: hotel.id,
        hotel_name: hotel.name || 'Property',
        hotel_city: hotel.city ?? null,
        hotel_location: hotel.location ?? null,
        hotel_status: hotel.status || 'draft',
        is_platform_catalog: false,
        name: String(raw.name || 'Shuttle'),
        from: String(raw.from || ''),
        to: String(raw.to || ''),
        price: Number(String(raw.price ?? '0').replace(/,/g, '')) || 0,
        currency: String(raw.currency || hotel.default_currency || 'ETB').toUpperCase(),
        price_unit:
            typeof raw.price_unit === 'string' ? raw.price_unit : 'per_trip',
        vehicle_type:
            typeof raw.vehicle_type === 'string' ? raw.vehicle_type : null,
        vehicle_brand:
            typeof raw.vehicle_brand === 'string'
                ? raw.vehicle_brand
                : typeof raw.brand === 'string'
                  ? raw.brand
                  : null,
        vehicle_model:
            typeof raw.vehicle_model === 'string'
                ? raw.vehicle_model
                : typeof raw.model === 'string'
                  ? raw.model
                  : null,
        plate_number:
            typeof raw.plate_number === 'string'
                ? raw.plate_number.toUpperCase()
                : null,
        capacity: Math.max(1, Number(raw.capacity) || 4),
        driver_name:
            typeof raw.driver_name === 'string' ? raw.driver_name : null,
        driver_phone:
            typeof raw.driver_phone === 'string' ? raw.driver_phone : null,
        driver_license_no: licenseNo,
        driver_license_url: licenseUrl,
        driver_verified: Boolean(licenseNo || licenseUrl),
        sites: parseTagList(
            raw.sites ?? raw.covered_sites ?? raw.coveredSites ?? raw.stops,
        ),
        schedule: typeof raw.schedule === 'string' ? raw.schedule : null,
        insurance_ref:
            typeof raw.insurance_ref === 'string' ? raw.insurance_ref : null,
        permit_ref:
            typeof raw.permit_ref === 'string' ? raw.permit_ref : null,
        image_url: images[0] ?? null,
        images,
        meet_and_greet: Boolean(raw.meet_and_greet),
        child_seat: Boolean(raw.child_seat),
        gps_tracked: Boolean(raw.gps_tracked),
        notes: typeof raw.notes === 'string' ? raw.notes : null,
        status: String(raw.status || 'active').toLowerCase(),
        product_kind: 'shuttle',
    };
}

function serializeShuttle(
    id: string,
    values: ShuttleFormValues,
): RawShuttleRecord {
    return {
        id,
        name: values.name,
        from: values.from,
        to: values.to,
        sites: values.sites,
        price: values.price.trim() || '0',
        currency: values.currency,
        price_unit: values.price_unit,
        vehicle_type: values.vehicle_type,
        vehicle_brand: values.vehicle_brand,
        vehicle_model: values.vehicle_model,
        plate_number: values.plate_number,
        capacity: String(Math.max(1, Number(values.capacity) || 1)),
        schedule: values.schedule,
        driver_name: values.driver_name,
        driver_phone: values.driver_phone,
        driver_license_no: values.driver_license_no,
        driver_license_url: values.driver_license_url,
        insurance_ref: values.insurance_ref,
        permit_ref: values.permit_ref,
        image_url: values.images[0] ?? null,
        images: values.images,
        gps_tracked: values.gps_tracked,
        meet_and_greet: values.meet_and_greet,
        child_seat: values.child_seat,
        notes: values.notes,
        status: values.status,
    };
}

/**
 * Hotel-owned shuttle fleet — persisted on hotel.media.shuttles (Nest),
 * with vehicle brand/model, plate, driver's license, covered sites, and photos.
 */
export default function HotelShuttlesPage() {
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
    const [routes, setRoutes] = useState<AdminShuttleProduct[]>([]);
    const [mediaRest, setMediaRest] = useState<Record<string, unknown>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<AdminShuttleProduct | null>(null);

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
                media?: (Record<string, unknown> & { shuttles?: unknown[] }) | null;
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
            const { shuttles, ...rest } = media;
            setMediaRest(rest);

            const list = Array.isArray(shuttles) ? shuttles : [];
            setRoutes(
                list
                    .filter(
                        (item): item is RawShuttleRecord =>
                            Boolean(item) && typeof item === 'object',
                    )
                    .map((item, idx) => toAdminShuttle(item, meta, idx)),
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

    const persist = async (next: AdminShuttleProduct[]) => {
        setSaving(true);
        try {
            const payloadShuttles = next.map((r) => ({
                id: r.id,
                name: r.name,
                from: r.from,
                to: r.to,
                sites: r.sites,
                price: String(r.price),
                currency: r.currency,
                price_unit: r.price_unit,
                vehicle_type: r.vehicle_type,
                vehicle_brand: r.vehicle_brand || '',
                vehicle_model: r.vehicle_model || '',
                plate_number: r.plate_number || '',
                capacity: String(r.capacity),
                schedule: r.schedule || '',
                driver_name: r.driver_name || '',
                driver_phone: r.driver_phone || '',
                driver_license_no: r.driver_license_no || '',
                driver_license_url: r.driver_license_url ?? null,
                insurance_ref: r.insurance_ref || '',
                permit_ref: r.permit_ref || '',
                image_url: r.images[0] ?? r.image_url ?? null,
                images: r.images,
                gps_tracked: r.gps_tracked,
                meet_and_greet: r.meet_and_greet,
                child_seat: r.child_seat,
                notes: r.notes || '',
                status: r.status,
            }));

            await hotelAdminFetch(`hotels/${hotelId}`, {
                method: 'PUT',
                body: JSON.stringify({
                    media: {
                        ...mediaRest,
                        shuttles: payloadShuttles,
                    },
                }),
            });
            setRoutes(next);
            toast.success('Shuttle fleet saved to hotel record');
        } catch (e) {
            toast.error((e as Error).message);
            throw e;
        } finally {
            setSaving(false);
        }
    };

    const handleSubmit = async (values: ShuttleFormValues) => {
        const targetId = editing?.id || crypto.randomUUID();
        const serialized = serializeShuttle(targetId, values);
        const normalized = toAdminShuttle(serialized, hotelMeta, routes.length);

        const next = editing
            ? routes.map((r) => (r.id === editing.id ? normalized : r))
            : [...routes, normalized];

        await persist(next);
        setEditing(null);
    };

    const toggleStatus = (shuttle: AdminShuttleProduct) => {
        const nextStatus = shuttle.status === 'active' ? 'inactive' : 'active';
        const next = routes.map((r) =>
            r.id === shuttle.id ? { ...r, status: nextStatus } : r,
        );
        void persist(next);
    };

    if (loading) return <AdminLoader label="Loading shuttles…" />;

    const isPublished = hotelMeta.status === 'published';

    return (
        <div className="space-y-6 max-w-4xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold text-brand-dark">Shuttles</h1>
                    <p className="text-sm text-slate-600 mt-1">
                        Airport &amp; city transfers with vehicle brand/model, plate number,
                        driver&apos;s license verification, covered sites, and photos.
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
                        Saved shuttles are stored safely on your property and visible in
                        Super Admin, but will stay hidden from public guest searches until
                        this property&apos;s verification status is <strong>published</strong>.
                    </p>
                </div>
            ) : null}

            <div className="space-y-2">
                {editing ? (
                    <div className="flex items-center justify-between rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-900">
                        <span>
                            Editing: <strong>{editing.name}</strong> ({editing.plate_number})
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
                <ShuttleProductEditor
                    fixedHotelId={hotelId}
                    initialValue={
                        editing ?? {
                            hotel_id: hotelId,
                            currency: hotelMeta.default_currency || 'ETB',
                        }
                    }
                    saving={saving}
                    onCancel={editing ? () => setEditing(null) : undefined}
                    onSubmit={handleSubmit}
                />
            </div>

            <div className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                    Fleet Vehicles ({routes.length})
                </h2>

                <ul className="space-y-3">
                    {routes.map((r) => (
                        <li
                            key={r.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row gap-4 shadow-xs"
                        >
                            <div className="relative h-32 w-full sm:w-44 rounded-lg bg-slate-100 overflow-hidden shrink-0">
                                {r.image_url ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={r.image_url}
                                        alt={r.name}
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <div className="h-full w-full bg-brand-primary/10 flex items-center justify-center">
                                        <Bus className="w-8 h-8 text-brand-primary" />
                                    </div>
                                )}
                                {r.images.length > 1 ? (
                                    <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/70 text-white text-[10px] font-bold px-2 py-0.5">
                                        {r.images.length} photos
                                    </span>
                                ) : null}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="font-bold text-brand-dark text-base">
                                                {r.name}
                                            </p>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                    r.status === 'active'
                                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}
                                            >
                                                {r.status}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                                            <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                                            {r.from} → {r.to}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <span className="text-sm font-extrabold text-brand-dark tabular-nums block">
                                            {r.currency || 'ETB'}{' '}
                                            {Number(r.price).toLocaleString()}
                                        </span>
                                        <span className="text-[11px] text-slate-500">
                                            {formatPriceUnit(r.price_unit)}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                                    <span className="font-mono bg-slate-100 px-2 py-0.5 rounded font-semibold">
                                        {r.plate_number || 'No plate'}
                                    </span>
                                    <span>
                                        {[r.vehicle_brand, r.vehicle_model, r.vehicle_type]
                                            .filter(Boolean)
                                            .join(' ')}
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-slate-600">
                                        <Users className="w-3.5 h-3.5" />
                                        {r.capacity} pax
                                    </span>
                                </div>

                                {(r.driver_name ||
                                    r.driver_phone ||
                                    r.driver_license_no ||
                                    r.driver_license_url) && (
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                        <span>
                                            Driver:{' '}
                                            {[r.driver_name, r.driver_phone]
                                                .filter(Boolean)
                                                .join(' · ') || 'Assigned'}
                                        </span>
                                        {r.driver_license_no ? (
                                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 text-emerald-800 px-2 py-0.5 font-mono text-[11px]">
                                                <FileBadge className="w-3 h-3" />
                                                DL {r.driver_license_no}
                                            </span>
                                        ) : null}
                                        {r.driver_license_url ? (
                                            <a
                                                href={r.driver_license_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-brand-primary underline font-semibold"
                                            >
                                                View license
                                                <ExternalLink className="w-3 h-3" />
                                            </a>
                                        ) : null}
                                    </div>
                                )}

                                {r.sites.length > 0 ? (
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                        {r.sites.map((site) => (
                                            <span
                                                key={site}
                                                className="rounded-full bg-teal-50 text-teal-800 border border-teal-200/70 px-2 py-0.5 text-[11px]"
                                            >
                                                {site}
                                            </span>
                                        ))}
                                    </div>
                                ) : null}

                                <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] font-semibold text-slate-600">
                                    {r.gps_tracked ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-800 px-2 py-0.5">
                                            <ShieldCheck className="w-3 h-3" /> GPS
                                        </span>
                                    ) : null}
                                    {r.meet_and_greet ? (
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5">
                                            Meet &amp; greet
                                        </span>
                                    ) : null}
                                    {r.child_seat ? (
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5">
                                            Child seat
                                        </span>
                                    ) : null}
                                    {r.insurance_ref ? (
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5">
                                            Ins {r.insurance_ref}
                                        </span>
                                    ) : null}
                                    {r.permit_ref ? (
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5">
                                            Permit {r.permit_ref}
                                        </span>
                                    ) : null}
                                </div>
                            </div>

                            <div className="flex sm:flex-col gap-2 justify-end shrink-0">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={saving}
                                    onClick={() => {
                                        setEditing(r);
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
                                    size="sm"
                                    variant="outline"
                                    disabled={saving}
                                    onClick={() => toggleStatus(r)}
                                >
                                    {r.status === 'active'
                                        ? 'Deactivate'
                                        : 'Activate'}
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="text-red-600 hover:text-red-700"
                                    disabled={saving}
                                    onClick={() =>
                                        void persist(
                                            routes.filter((x) => x.id !== r.id),
                                        )
                                    }
                                >
                                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                                    Remove
                                </Button>
                            </div>
                        </li>
                    ))}
                    {routes.length === 0 && (
                        <li className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-500">
                            No shuttles yet. Add a vehicle with plate number, brand/model, and license details.
                        </li>
                    )}
                </ul>
            </div>
        </div>
    );
}

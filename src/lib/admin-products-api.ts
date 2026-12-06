'use client';

import { auth } from '@/lib/firebase';
import { resolveStrapiFileUrl } from '@/lib/admin-cms-client';

export type AdminHotelOption = {
    id: string;
    name: string;
    city: string | null;
    status: string;
    inventory_source: string;
    default_currency: string;
    is_platform_catalog: boolean;
};

export type AdminShuttleProduct = {
    id: string;
    hotel_id: string;
    hotel_name: string;
    hotel_city: string | null;
    hotel_location: string | null;
    hotel_status: string;
    is_platform_catalog: boolean;
    provider_name?: string | null;
    provider_phone?: string | null;
    name: string;
    from: string;
    to: string;
    price: number;
    currency: 'ETB' | 'USD' | string;
    price_unit: string;
    vehicle_type: string | null;
    vehicle_brand: string | null;
    vehicle_model: string | null;
    plate_number: string | null;
    capacity: number;
    driver_name: string | null;
    driver_phone: string | null;
    driver_license_no: string | null;
    driver_license_url: string | null;
    driver_verified: boolean;
    sites: string[];
    schedule: string | null;
    insurance_ref: string | null;
    permit_ref: string | null;
    image_url: string | null;
    images: string[];
    meet_and_greet: boolean;
    child_seat: boolean;
    gps_tracked: boolean;
    notes: string | null;
    status: string;
    product_kind: 'shuttle';
};

export type AdminConferenceProduct = {
    id: string;
    hotel_id: string;
    hotel_name: string;
    hotel_city: string | null;
    hotel_location: string | null;
    hotel_status: string;
    is_platform_catalog: boolean;
    provider_name?: string | null;
    provider_phone?: string | null;
    name: string;
    venue_name: string | null;
    city: string | null;
    location: string | null;
    capacity: number;
    price: number;
    currency: 'ETB' | 'USD' | string;
    price_unit: string;
    setup_styles: string[];
    area_sqm: number | null;
    image_url: string | null;
    images: string[];
    features: string[];
    description: string | null;
    status: string;
    product_kind: 'conference';
};

export const PLATFORM_HOTEL_VALUE = '__platform__';

export function normalizeProductMediaUrl(url?: string | null): string | null {
    if (!url) return null;
    return resolveStrapiFileUrl(url) || url;
}

export function normalizeProductImages(
    imageUrl?: string | null,
    images?: unknown,
): string[] {
    const raw: string[] = [];
    if (typeof imageUrl === 'string' && imageUrl.trim()) {
        raw.push(imageUrl.trim());
    }
    if (Array.isArray(images)) {
        for (const item of images) {
            if (typeof item === 'string' && item.trim()) {
                raw.push(item.trim());
            } else if (
                item &&
                typeof item === 'object' &&
                typeof (item as { url?: unknown }).url === 'string'
            ) {
                raw.push(String((item as { url: string }).url).trim());
            }
        }
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const u of raw) {
        const resolved = normalizeProductMediaUrl(u);
        if (!resolved || seen.has(resolved)) continue;
        seen.add(resolved);
        out.push(resolved);
    }
    return out;
}

export function parseTagList(raw: unknown): string[] {
    const parts = Array.isArray(raw)
        ? raw.map((x) => String(x ?? ''))
        : typeof raw === 'string'
          ? raw.split(/[\n,]/g)
          : [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const p of parts) {
        const clean = p.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
    }
    return out;
}

export function formatPriceUnit(unit?: string | null): string {
    switch (unit) {
        case 'per_hour':
            return 'per hour';
        case 'per_half_day':
            return 'per half-day';
        case 'per_day':
            return 'per day';
        case 'per_trip':
        default:
            return 'per trip';
    }
}

export function buildConferenceApiPayload(values: {
    hotel_id: string;
    provider_name?: string;
    provider_phone?: string;
    name: string;
    venue_name?: string;
    city?: string;
    location?: string;
    capacity: string | number;
    area_sqm?: string | number | null;
    price: string | number;
    currency: string;
    price_unit: string;
    setup_styles: string[];
    features: string[];
    description?: string;
    images: string[];
    status: string;
}) {
    return {
        hotel_id: values.hotel_id || PLATFORM_HOTEL_VALUE,
        provider_name: values.provider_name?.trim() || undefined,
        provider_phone: values.provider_phone?.trim() || undefined,
        name: values.name,
        venue_name: values.venue_name || undefined,
        city: values.city || undefined,
        location: values.location || undefined,
        capacity: Math.max(1, Number(values.capacity) || 1),
        area_sqm: values.area_sqm ? Number(values.area_sqm) : null,
        price: Number(values.price) || 0,
        currency: values.currency,
        price_unit: values.price_unit,
        setup_styles: values.setup_styles,
        features: values.features,
        description: values.description || undefined,
        image_url: values.images[0] ?? null,
        images: values.images,
        status: values.status,
    };
}

export function buildShuttleApiPayload(values: {
    hotel_id: string;
    provider_name?: string;
    provider_phone?: string;
    name: string;
    from: string;
    to: string;
    sites: string[];
    price: string | number;
    currency: string;
    price_unit: string;
    vehicle_type?: string;
    vehicle_brand?: string;
    vehicle_model?: string;
    plate_number?: string;
    capacity: string | number;
    schedule?: string;
    driver_name?: string;
    driver_phone?: string;
    driver_license_no?: string;
    driver_license_url?: string | null;
    insurance_ref?: string;
    permit_ref?: string;
    images: string[];
    gps_tracked?: boolean;
    meet_and_greet?: boolean;
    child_seat?: boolean;
    notes?: string;
    status: string;
}) {
    return {
        hotel_id: values.hotel_id || PLATFORM_HOTEL_VALUE,
        provider_name: values.provider_name?.trim() || undefined,
        provider_phone: values.provider_phone?.trim() || undefined,
        name: values.name,
        from: values.from,
        to: values.to,
        sites: values.sites,
        price: Number(values.price) || 0,
        currency: values.currency,
        price_unit: values.price_unit,
        vehicle_type: values.vehicle_type,
        vehicle_brand: values.vehicle_brand || undefined,
        vehicle_model: values.vehicle_model || undefined,
        plate_number: values.plate_number,
        capacity: Math.max(1, Number(values.capacity) || 1),
        schedule: values.schedule || undefined,
        driver_name: values.driver_name || undefined,
        driver_phone: values.driver_phone || undefined,
        driver_license_no: values.driver_license_no || undefined,
        driver_license_url: values.driver_license_url || null,
        insurance_ref: values.insurance_ref || undefined,
        permit_ref: values.permit_ref || undefined,
        image_url: values.images[0] ?? null,
        images: values.images,
        gps_tracked: values.gps_tracked,
        meet_and_greet: values.meet_and_greet,
        child_seat: values.child_seat,
        notes: values.notes || undefined,
        status: values.status,
    };
}

export async function adminProductsFetch<T = unknown>(
    path: string,
    init?: RequestInit,
): Promise<T> {
    const token = await auth?.currentUser?.getIdToken();
    if (!token) throw new Error('Not signed in');

    const res = await fetch(`/api/admin/products/${path.replace(/^\//, '')}`, {
        ...init,
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            ...(init?.headers || {}),
        },
        cache: 'no-store',
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(
            (data as { error?: string }).error ||
                (data as { message?: string }).message ||
                `HTTP ${res.status}`,
        );
    }
    return data as T;
}

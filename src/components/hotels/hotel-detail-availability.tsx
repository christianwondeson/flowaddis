"use client";

import React, { useState, useEffect, useMemo } from 'react';
import {
    Users,
    Check,
    Info,
    Ban,
    Loader2,
    UtensilsCrossed,
    Sparkles,
    BedDouble,
    Calendar as CalendarIcon,
    CreditCard,
    Pencil,
    X,
    Images,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RoomPhotoLightbox } from '@/components/hotels/room-photo-lightbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { formatCurrency, formatHotelPrice } from '@/lib/currency';
import { formatAdminDate } from '@/lib/admin-date-format';
import { formatDateLocal, parseDateLocal } from '@/lib/date-utils';
import { Hotel, RoomBlock, RoomDetails } from '@/types/api';
import { useTranslations } from '@/components/providers/locale-provider';
import { isBookaddisBookableHotel } from '@/components/hotels/hotel-inventory-badge';
import type { Hotel as ListHotel } from '@/types';
import { resolveStrapiFileUrl } from '@/lib/admin-cms-client';
import { APP_CONSTANTS } from '@/lib/constants';
import { useEtbUsdRate } from '@/hooks/use-etb-usd-rate';
import { normalizePromotions, resolveHotelPromotionDiscount } from '@/lib/hotel-promotions';
import { axiosGetWithRetry } from '@/lib/fetch-with-retry';
import {
    calculateStayNights,
    extractRapidApiRoomBlockPricing,
    getOverrideFreshness,
    matchRoomRateOverride,
    type PublicHotelRateOverrideItem,
} from '@/lib/hotels/hotel-pricing-normalize';

function extractBedSummary(details: RoomDetails | undefined): string | null {
    if (!Array.isArray(details?.bed_configurations)) return null;
    const labels: string[] = [];
    for (const cfg of details.bed_configurations) {
        if (!Array.isArray(cfg?.bed_types)) continue;
        for (const bt of cfg.bed_types) {
            if (bt?.name_with_count) {
                labels.push(String(bt.name_with_count).trim());
            }
        }
    }
    const unique = Array.from(new Set(labels.filter(Boolean)));
    return unique.length > 0 ? unique.join(' · ') : null;
}

function safeExternalHttpUrl(raw?: string | null): string | null {
    if (!raw) return null;
    try {
        const parsed = new URL(raw.trim());
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.toString();
        }
        return null;
    } catch {
        return null;
    }
}

function formatBlockCurrencyAmount(
    amount: number,
    currency: string,
    fxEtbPerUsd: number,
): string {
    const code = (currency || 'USD').toUpperCase();
    if (code === 'USD') {
        return formatHotelPrice(amount, 'USD', fxEtbPerUsd);
    }
    if (code === 'ETB') {
        return formatCurrency(amount, 'ETB');
    }
    return formatCurrency(amount, code);
}

function normalizeRapidApiRoomPayload(data: unknown): Record<string, any> | null {
    if (!data) return null;
    if (Array.isArray(data)) {
        return data.length > 0 && typeof data[0] === 'object' ? (data[0] as Record<string, any>) : null;
    }
    if (typeof data === 'object') {
        const obj = data as Record<string, any>;
        if (Array.isArray(obj.data) && obj.data.length > 0 && typeof obj.data[0] === 'object') {
            return obj.data[0];
        }
        if (Array.isArray(obj.result) && obj.result.length > 0 && typeof obj.result[0] === 'object') {
            return obj.result[0];
        }
        return obj;
    }
    return null;
}

/** Returns a display-safe room name; never returns 0 or "0". */
function safeRoomName(val: unknown): string | null {
    if (val == null || val === '' || val === 0 || val === '0') return null;
    const s = String(val).trim();
    return s || null;
}

export type HotelBookSelection = {
    price?: number;
    currency?: string;
    serviceName?: string;
    roomBlockId?: string;
    roomQuantity?: number;
    roomTypeId?: string;
    ratePlanId?: string;
};

type DirectOffer = {
    room_type_id: string;
    rate_plan_id: string;
    room_name: string;
    rate_plan_name: string;
    max_occupancy: number;
    bed_configuration: string | null;
    payment_timings: string[];
    cancellation_policy: Record<string, unknown>;
    currency: string;
    total_price: number;
    rooms_available: number;
    available: boolean;
    photos?: string[];
    description?: string | null;
    max_adults?: number | null;
    max_children?: number | null;
};

interface HotelDetailAvailabilityProps {
    hotel: Hotel;
    checkInDate?: string;
    checkOutDate?: string;
    adults?: number;
    childrenCount?: number;
    roomsCount?: number;
    onDateChange?: (checkIn: string, checkOut: string) => void;
    onGuestsChange?: (adults: number, children: number, rooms: number) => void;
    onBook?: (selection: HotelBookSelection) => void;
}

function paymentLabel(timings: string[]): string {
    const set = new Set((timings || []).map((t) => String(t).toLowerCase()));
    if (set.has('pay_at_property') && (set.has('pay_now') || set.has('prepaid'))) {
        return 'Reserve now, pay at hotel or pay now';
    }
    if (set.has('pay_at_property')) return 'Reserve now, pay at hotel';
    if (set.has('pay_now') || set.has('prepaid')) return 'Pay now';
    return timings.join(' · ') || 'See rate terms';
}

function resolveRoomPhotosList(rawUrls: Array<string | undefined | null> | undefined): string[] {
    if (!Array.isArray(rawUrls)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of rawUrls) {
        if (typeof raw !== 'string' || !raw.trim()) continue;
        const resolved = resolveStrapiFileUrl(raw) || raw.trim();
        const key = resolved.replace(/^https?:\/\//i, '').split('?')[0].replace(/\/+$/, '').toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            out.push(resolved);
        }
    }
    return out;
}

function extractPartnerRoomPhotos(details: RoomDetails | undefined, block: RoomBlock): string[] {
    const rawFromBlock = Array.isArray((block as { photos?: unknown[] }).photos)
        ? ((block as { photos?: unknown[] }).photos || []).map((p) =>
            typeof p === 'string' ? p : (p as { url_max300?: string; url_original?: string; url?: string })?.url_max300 || (p as { url_original?: string })?.url_original || (p as { url?: string })?.url || '',
        )
        : [];
    const rawFromDetails = Array.isArray(details?.photos)
        ? details.photos.map((p) => p.url_max || p.url_max300 || p.url_original || p.url || p.url_square60 || '')
        : [];
    return resolveRoomPhotosList([...rawFromDetails, ...rawFromBlock]);
}

type ActiveRoomLightbox = {
    roomName: string;
    subtitle?: string;
    images: string[];
    initialIndex: number;
    priceLabel?: string;
    onReserve?: () => void;
};

/** Infer bed count from free-text bed_configuration for filter matching. */
function inferBedCount(config: string | null | undefined): number | null {
    const s = String(config || '').toLowerCase().trim();
    if (!s) return null;
    if (/\btwin\b|2\s*beds?|two beds|double twin/.test(s)) return 2;
    const numbered = s.match(/(\d+)\s*beds?\b/);
    if (numbered) return Number(numbered[1]);
    if (/\b(king|queen|double|single|1\s*bed|one bed|sofa bed)\b/.test(s)) {
        return 1;
    }
    return null;
}

function offerFitsTravelers(
    offer: DirectOffer,
    adults: number,
    children: number,
    roomsNeeded: number,
): boolean {
    if (offer.rooms_available < Math.max(1, roomsNeeded)) return false;
    const guests = adults + children;
    if (guests > offer.max_occupancy) return false;
    const maxAdults = offer.max_adults ?? offer.max_occupancy;
    if (maxAdults != null && adults > maxAdults) return false;
    if (children > 0) {
        const maxChildren =
            offer.max_children != null
                ? offer.max_children
                : Math.max(0, offer.max_occupancy - 1);
        if (children > maxChildren) return false;
    }
    return true;
}

export const HotelDetailAvailability: React.FC<HotelDetailAvailabilityProps> = ({
    hotel,
    checkInDate,
    checkOutDate,
    adults = 2,
    childrenCount = 0,
    roomsCount = 1,
    onDateChange,
    onGuestsChange,
    onBook,
}) => {
    const { t } = useTranslations();
    const { etbPerUsd } = useEtbUsdRate();
    const [rooms, setRooms] = useState<RoomBlock[]>([]);
    const [roomDetails, setRoomDetails] = useState<Record<string, RoomDetails>>({});
    const [directOffers, setDirectOffers] = useState<DirectOffer[]>([]);
    const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({});
    const [rateOverride, setRateOverride] = useState<PublicHotelRateOverrideItem | null>(null);
    const [serverFxRate, setServerFxRate] = useState<number | null>(null);
    const effectiveFx = serverFxRate ?? etbPerUsd;
    const stayNights = calculateStayNights(checkInDate, checkOutDate);
    const [lightboxRoom, setLightboxRoom] = useState<ActiveRoomLightbox | null>(null);
    const [bedFilter, setBedFilter] = useState<'all' | '1' | '2'>('all');
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [retryTick, setRetryTick] = useState(0);
    const isDirectUuid =
        typeof hotel.id === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(hotel.id);
    const canReserve = isDirectUuid || isBookaddisBookableHotel(hotel as unknown as ListHotel);
    const placeholder =
        APP_CONSTANTS.ASSETS?.HOTEL_PLACEHOLDER ||
        'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80';
    const hotelPromotions = useMemo(
        () => normalizePromotions(hotel?.promotions || (hotel as any)?.media?.promotions),
        [hotel],
    );

    useEffect(() => {
        const hotelId = hotel.id;
        if (!hotelId || !checkInDate || !checkOutDate) return;

        let cancelled = false;
        const fetchRooms = async () => {
            try {
                setIsLoading(true);
                setError(null);

                if (canReserve) {
                    const params = new URLSearchParams({
                        checkIn: checkInDate,
                        checkOut: checkOutDate,
                    });
                    const response = await axiosGetWithRetry<{ offers?: DirectOffer[] }>(
                        `/api/hotels/direct-availability/${encodeURIComponent(hotelId)}?${params}`,
                        { retries: 2, timeout: 10_000 },
                    );
                    if (cancelled) return;
                    setDirectOffers(Array.isArray(response.data?.offers) ? response.data.offers : []);
                    setRooms([]);
                    setRoomDetails({});
                    setSelectedRooms({});
                    return;
                }

                const params = new URLSearchParams({
                    hotelId,
                    checkin_date: checkInDate,
                    checkout_date: checkOutDate,
                    adults_number: adults.toString(),
                    children_number: childrenCount.toString(),
                    room_number: roomsCount.toString(),
                    locale: 'en-gb',
                    currency: 'USD',
                    units: 'metric',
                });

                const response = await axiosGetWithRetry(`/api/hotels/room-list?${params.toString()}`, {
                    retries: 2,
                    timeout: 10_000,
                });
                if (cancelled) return;
                const rawPayload = response.data as {
                    rate_override?: PublicHotelRateOverrideItem | null;
                    fx_etb_per_usd?: number | null;
                } | null;
                const hotelData = normalizeRapidApiRoomPayload(response.data);
                const overridePayload =
                    rawPayload?.rate_override ??
                    (hotelData as { rate_override?: PublicHotelRateOverrideItem | null } | null)
                        ?.rate_override ??
                    null;
                const fxPayload =
                    rawPayload?.fx_etb_per_usd ??
                    (hotelData as { fx_etb_per_usd?: number | null } | null)?.fx_etb_per_usd ??
                    null;
                setRateOverride(overridePayload);
                setServerFxRate(
                    typeof fxPayload === 'number' && Number.isFinite(fxPayload) && fxPayload > 0
                        ? fxPayload
                        : null,
                );
                if (hotelData) {
                    setRooms(Array.isArray(hotelData.block) ? hotelData.block : []);
                    const roomsMap = hotelData.rooms || {};
                    setRoomDetails(typeof roomsMap === 'object' && roomsMap !== null ? roomsMap : {});
                    setSelectedRooms({});
                } else {
                    setRooms([]);
                    setRoomDetails({});
                }
                setDirectOffers([]);
            } catch (err: unknown) {
                if (cancelled) return;
                console.error('Error fetching rooms:', err);
                setError(t('hotelDetail.availability.loadFailed'));
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        void fetchRooms();
        return () => {
            cancelled = true;
        };
    }, [hotel.id, checkInDate, checkOutDate, adults, childrenCount, roomsCount, t, canReserve, retryTick]);

    const filteredOffers = useMemo(() => {
        return directOffers.filter((o) => {
            if (!offerFitsTravelers(o, adults, childrenCount, roomsCount)) {
                return false;
            }
            if (bedFilter === 'all') return true;
            const beds = inferBedCount(o.bed_configuration);
            if (beds == null) return false;
            if (bedFilter === '1') return beds === 1;
            return beds >= 2;
        });
    }, [directOffers, bedFilter, adults, childrenCount, roomsCount]);

    const travelerLabel = `${adults + childrenCount} traveler${adults + childrenCount === 1 ? '' : 's'}, ${roomsCount} room${roomsCount === 1 ? '' : 's'}`;

    const RoomLightboxModal = (
        <RoomPhotoLightbox
            isOpen={Boolean(lightboxRoom)}
            onClose={() => setLightboxRoom(null)}
            roomName={lightboxRoom?.roomName || 'Room photos'}
            subtitle={lightboxRoom?.subtitle}
            images={lightboxRoom?.images || [placeholder]}
            initialIndex={lightboxRoom?.initialIndex || 0}
            placeholderImage={placeholder}
            priceLabel={lightboxRoom?.priceLabel}
            onReserve={lightboxRoom?.onReserve}
        />
    );

    const FiltersBar = (
        <div>
            {/* Mobile compact glowing edit trigger / collapsible editor */}
            <div className="md:hidden">
                {!mobileFiltersOpen ? (
                    <button
                        type="button"
                        onClick={() => setMobileFiltersOpen(true)}
                        className="group w-full text-left rounded-xl border border-teal-500/45 hover:border-teal-500 bg-card px-3 py-2 shadow-2xs transition-all flex items-center justify-between gap-2.5"
                        aria-label="Edit room dates and guests"
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center shrink-0">
                                <CalendarIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            </span>
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-foreground truncate">
                                    {checkInDate && checkOutDate
                                        ? `${formatAdminDate(checkInDate)} → ${formatAdminDate(checkOutDate)}`
                                        : 'Select stay dates'}
                                </p>
                                <p className="text-[11px] text-muted-foreground truncate">
                                    {travelerLabel}
                                    {bedFilter !== 'all' ? ` · ${bedFilter} bed${bedFilter === '2' ? 's' : ''}` : ''}
                                </p>
                            </div>
                        </div>
                        <span className="edit-glow-cue inline-flex items-center gap-1 rounded-full bg-teal-50 dark:bg-teal-950/80 border border-teal-400/60 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 shrink-0 group-active:scale-95 transition-transform">
                            <Pencil className="w-3 h-3 shrink-0" />
                            <span>Edit</span>
                        </span>
                    </button>
                ) : (
                    <div className="edit-panel-glow animate-panel-reveal rounded-2xl border-2 border-teal-500/75 dark:border-teal-400/70 bg-card p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-teal-100 dark:border-teal-900/50">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                                <span className="w-2 h-2 rounded-full bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.8)]" />
                                <Pencil className="w-3 h-3" />
                                <span>Edit stay & rooms</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMobileFiltersOpen(false)}
                                aria-label="Collapse room filters"
                                className="p-1 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Start date</p>
                                <Popover
                                    trigger={
                                        <button
                                            type="button"
                                            className="h-9 w-full rounded-lg border border-input px-2.5 text-left text-xs font-semibold text-foreground hover:border-brand-primary/40 truncate"
                                        >
                                            {checkInDate ? formatAdminDate(checkInDate) : 'Select'}
                                        </button>
                                    }
                                    content={
                                        <div className="p-0.5 sm:p-2">
                                            <Calendar
                                                selected={checkInDate ? parseDateLocal(checkInDate) : undefined}
                                                minDate={new Date()}
                                                onSelect={(d) => {
                                                    const next = formatDateLocal(d);
                                                    const co =
                                                        checkOutDate && checkOutDate > next
                                                            ? checkOutDate
                                                            : formatDateLocal(new Date(d.getTime() + 86400000));
                                                    onDateChange?.(next, co);
                                                }}
                                            />
                                        </div>
                                    }
                                />
                            </div>
                            <div className="space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">End date</p>
                                <Popover
                                    trigger={
                                        <button
                                            type="button"
                                            className="h-9 w-full rounded-lg border border-input px-2.5 text-left text-xs font-semibold text-foreground hover:border-brand-primary/40 truncate"
                                        >
                                            {checkOutDate ? formatAdminDate(checkOutDate) : 'Select'}
                                        </button>
                                    }
                                    content={
                                        <div className="p-0.5 sm:p-2">
                                            <Calendar
                                                selected={checkOutDate ? parseDateLocal(checkOutDate) : undefined}
                                                minDate={checkInDate ? parseDateLocal(checkInDate) : new Date()}
                                                onSelect={(d) => {
                                                    if (!checkInDate) return;
                                                    onDateChange?.(checkInDate, formatDateLocal(d));
                                                }}
                                            />
                                        </div>
                                    }
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Travelers</p>
                                <Select
                                    value={`${adults}-${childrenCount}-${roomsCount}`}
                                    onValueChange={(v) => {
                                        const [a, c, r] = v.split('-').map(Number);
                                        onGuestsChange?.(a || 1, c || 0, r || 1);
                                    }}
                                >
                                    <SelectTrigger className="h-9 text-xs rounded-lg">
                                        <SelectValue placeholder={travelerLabel} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="1-0-1">1 traveler, 1 room</SelectItem>
                                        <SelectItem value="2-0-1">2 travelers, 1 room</SelectItem>
                                        <SelectItem value="2-1-1">2 adults + 1 child</SelectItem>
                                        <SelectItem value="2-0-2">2 travelers, 2 rooms</SelectItem>
                                        <SelectItem value="3-0-1">3 travelers, 1 room</SelectItem>
                                        <SelectItem value="4-0-2">4 travelers, 2 rooms</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Beds</p>
                                <Select
                                    value={bedFilter}
                                    onValueChange={(v) => setBedFilter(v as 'all' | '1' | '2')}
                                >
                                    <SelectTrigger className="h-9 text-xs rounded-lg">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All rooms</SelectItem>
                                        <SelectItem value="1">1 bed</SelectItem>
                                        <SelectItem value="2">2 beds</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="flex justify-end pt-0.5">
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => setMobileFiltersOpen(false)}
                                className="h-8 px-4 rounded-xl text-xs font-bold bg-brand-primary hover:bg-teal-700 text-white"
                            >
                                Done
                            </Button>
                        </div>
                    </div>
                )}
            </div>

            {/* Desktop stay filter bar */}
            <div className="hidden md:grid rounded-2xl border border-border bg-card p-4 gap-3 grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                        Start date
                    </p>
                    <Popover
                        trigger={
                            <button
                                type="button"
                                className="h-10 w-full rounded-lg border border-input px-3 text-left text-sm font-semibold text-foreground hover:border-brand-primary/40"
                            >
                                {checkInDate ? formatAdminDate(checkInDate) : 'Select'}
                            </button>
                        }
                        content={
                            <div className="p-2">
                                <Calendar
                                    selected={checkInDate ? parseDateLocal(checkInDate) : undefined}
                                    minDate={new Date()}
                                    onSelect={(d) => {
                                        const next = formatDateLocal(d);
                                        const co =
                                            checkOutDate && checkOutDate > next
                                                ? checkOutDate
                                                : formatDateLocal(
                                                    new Date(d.getTime() + 86400000),
                                                );
                                        onDateChange?.(next, co);
                                    }}
                                />
                            </div>
                        }
                    />
                </div>
                <div className="space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                        End date
                    </p>
                    <Popover
                        trigger={
                            <button
                                type="button"
                                className="h-10 w-full rounded-lg border border-input px-3 text-left text-sm font-semibold text-foreground hover:border-brand-primary/40"
                            >
                                {checkOutDate ? formatAdminDate(checkOutDate) : 'Select'}
                            </button>
                        }
                        content={
                            <div className="p-2">
                                <Calendar
                                    selected={checkOutDate ? parseDateLocal(checkOutDate) : undefined}
                                    minDate={
                                        checkInDate
                                            ? parseDateLocal(checkInDate)
                                            : new Date()
                                    }
                                    onSelect={(d) => {
                                        if (!checkInDate) return;
                                        onDateChange?.(checkInDate, formatDateLocal(d));
                                    }}
                                />
                            </div>
                        }
                    />
                </div>
                <div className="space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                        Travelers
                    </p>
                    <Select
                        value={`${adults}-${childrenCount}-${roomsCount}`}
                        onValueChange={(v) => {
                            const [a, c, r] = v.split('-').map(Number);
                            onGuestsChange?.(a || 1, c || 0, r || 1);
                        }}
                    >
                        <SelectTrigger className="h-10 text-sm rounded-lg">
                            <SelectValue placeholder={travelerLabel} />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="1-0-1">1 traveler, 1 room</SelectItem>
                            <SelectItem value="2-0-1">2 travelers, 1 room</SelectItem>
                            <SelectItem value="2-1-1">2 adults + 1 child</SelectItem>
                            <SelectItem value="2-0-2">2 travelers, 2 rooms</SelectItem>
                            <SelectItem value="3-0-1">3 travelers, 1 room</SelectItem>
                            <SelectItem value="4-0-2">4 travelers, 2 rooms</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                        Beds
                    </p>
                    <Select
                        value={bedFilter}
                        onValueChange={(v) => setBedFilter(v as 'all' | '1' | '2')}
                    >
                        <SelectTrigger className="h-10 text-sm rounded-lg">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All rooms</SelectItem>
                            <SelectItem value="1">1 bed</SelectItem>
                            <SelectItem value="2">2 beds</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>
        </div>
    );

    if (canReserve) {
        return (
            <div id="rooms" className="space-y-3.5 sm:space-y-5 scroll-mt-28">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-1.5">
                    <div>
                        <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                            Available rooms
                        </h2>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            {isLoading
                                ? 'Checking live rates…'
                                : `Showing ${filteredOffers.length} of ${directOffers.length} rooms`}
                            {checkInDate && checkOutDate
                                ? ` · ${formatAdminDate(checkInDate)} → ${formatAdminDate(checkOutDate)}`
                                : ''}
                        </p>
                    </div>
                </div>

                {FiltersBar}

                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-16 space-y-3">
                        <Loader2 className="w-8 h-8 text-brand-primary animate-spin" />
                        <p className="text-muted-foreground font-medium text-sm">
                            {t('hotelDetail.availability.checking')}
                        </p>
                    </div>
                ) : error ? (
                    <div className="bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900/50 rounded-xl p-8 text-center">
                        <p className="text-red-600 dark:text-red-400 font-medium">{error}</p>
                        <Button
                            variant="outline"
                            className="mt-4 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            onClick={() => setRetryTick((c) => c + 1)}
                        >
                            {t('common.tryAgain')}
                        </Button>
                    </div>
                ) : filteredOffers.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground border border-border rounded-xl">
                        No rooms match these dates, travelers, or bed filter. Try adjusting
                        filters or ask the hotel to open rates.
                    </div>
                ) : (
                    <div className="space-y-3 sm:space-y-4">
                        {filteredOffers.map((offer) => {
                            const key = `${offer.room_type_id}:${offer.rate_plan_id}`;
                            const maxQty = Math.min(Math.max(1, offer.rooms_available), 10);
                            const qty = selectedRooms[key] ?? 1;
                            /** Stay total from API for 1 room; multiply only by selected room count. */
                            const total = Number(offer.total_price) * qty;
                            const promo = resolveHotelPromotionDiscount({
                                promotions: hotelPromotions,
                                checkIn: checkInDate,
                                checkOut: checkOutDate,
                                roomTypeId: offer.room_type_id,
                                facility: 'hotel_room',
                            });
                            const discountedTotal =
                                promo.percent > 0
                                    ? Math.round(total * (1 - promo.percent / 100) * 100) / 100
                                    : total;
                            const refundable = Boolean(offer.cancellation_policy?.refundable);
                            const resolvedPhotos = resolveRoomPhotosList(offer.photos);
                            const roomPhotos = resolvedPhotos.length > 0 ? resolvedPhotos : [placeholder];
                            const hasRealPhotos = resolvedPhotos.length > 0;
                            const photo = roomPhotos[0] || placeholder;
                            const openRoomGallery = (startIdx = 0) =>
                                setLightboxRoom({
                                    roomName: offer.room_name,
                                    subtitle: [offer.rate_plan_name, offer.bed_configuration, `Sleeps ${offer.max_occupancy}`]
                                        .filter(Boolean)
                                        .join(' · '),
                                    images: roomPhotos,
                                    initialIndex: startIdx,
                                    priceLabel: formatCurrency(
                                        promo.percent > 0 ? discountedTotal : total,
                                        offer.currency,
                                    ),
                                    onReserve: () =>
                                        onBook?.({
                                            price: total,
                                            currency: offer.currency || 'ETB',
                                            serviceName: `${offer.room_name} · ${offer.rate_plan_name}`,
                                            roomQuantity: qty,
                                            roomTypeId: offer.room_type_id,
                                            ratePlanId: offer.rate_plan_id,
                                        }),
                                });
                            const adultsCap = offer.max_adults ?? offer.max_occupancy;
                            const childrenCap = offer.max_children ?? 0;
                            const capDetail = adultsCap
                                ? ` (${adultsCap} ${adultsCap === 1 ? 'adult' : 'adults'}${childrenCap
                                    ? `, ${childrenCap} ${childrenCap === 1 ? 'child' : 'children'}`
                                    : ''
                                })`
                                : '';
                            return (
                                <article
                                    key={key}
                                    className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm"
                                >
                                    <div className="flex flex-col md:flex-row">
                                        <button
                                            type="button"
                                            onClick={() => openRoomGallery(0)}
                                            aria-label={`View ${offer.room_name} photo gallery (${roomPhotos.length})`}
                                            className="md:w-52 lg:w-60 shrink-0 h-36 sm:h-40 md:h-auto relative bg-muted overflow-hidden group cursor-pointer text-left block"
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={photo}
                                                alt={offer.room_name}
                                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                                                onError={(e) => {
                                                    e.currentTarget.src = placeholder;
                                                }}
                                            />
                                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/60 to-transparent" />

                                            <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-2 pointer-events-none">
                                                <span className="rounded-full bg-black/65 backdrop-blur-sm text-white px-2 py-0.5 text-[10px] font-bold">
                                                    {offer.rooms_available} left
                                                </span>
                                                {promo.percent > 0 ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-bold shadow-xs ml-auto">
                                                        <Sparkles className="w-3 h-3" />
                                                        -{promo.percent}% {promo.applied?.name || 'Deal'}
                                                    </span>
                                                ) : null}
                                            </div>

                                            {hasRealPhotos ? (
                                                <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 pointer-events-none">
                                                    {roomPhotos.length > 1 ? (
                                                        <span className="inline-flex items-center gap-1">
                                                            {roomPhotos.slice(0, 4).map((_, dotIdx) => (
                                                                <span
                                                                    key={dotIdx}
                                                                    className={`h-1.5 rounded-full ${dotIdx === 0 ? 'w-3 bg-white' : 'w-1.5 bg-white/60'
                                                                        }`}
                                                                />
                                                            ))}
                                                        </span>
                                                    ) : (
                                                        <span />
                                                    )}
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-black/65 group-hover:bg-brand-primary text-white px-2 py-0.5 text-[10px] font-semibold backdrop-blur-xs border border-white/20 transition-colors">
                                                        <Images className="w-3 h-3 shrink-0" />
                                                        <span>
                                                            {roomPhotos.length > 1 ? `${roomPhotos.length} photos · Gallery` : 'View'}
                                                        </span>
                                                    </span>
                                                </div>
                                            ) : null}
                                        </button>
                                        <div className="flex-1 p-3 sm:p-4 lg:p-5 flex flex-col sm:flex-row gap-3 sm:gap-4 min-w-0">
                                            <div className="flex-1 min-w-0 space-y-1.5">
                                                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                                                    <h3 className="text-base sm:text-lg font-extrabold text-foreground capitalize truncate">
                                                        {offer.room_name}
                                                    </h3>
                                                    <span className="text-xs font-semibold text-brand-primary shrink-0">
                                                        {offer.rate_plan_name}
                                                    </span>
                                                </div>
                                                {offer.description ? (
                                                    <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2 leading-snug">
                                                        {offer.description}
                                                    </p>
                                                ) : null}
                                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-0.5">
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-200">
                                                        <Users className="w-3 h-3 shrink-0" />
                                                        Sleeps {offer.max_occupancy}
                                                        <span className="hidden sm:inline">{capDetail}</span>
                                                    </span>
                                                    {offer.bed_configuration ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-semibold">
                                                            <BedDouble className="w-3 h-3 shrink-0" />
                                                            {offer.bed_configuration}
                                                        </span>
                                                    ) : null}
                                                    {refundable ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 font-semibold">
                                                            <Check className="w-3 h-3 shrink-0" />
                                                            Refundable
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 px-2 py-0.5 font-semibold">
                                                            <Ban className="w-3 h-3 shrink-0" />
                                                            Non-refundable
                                                        </span>
                                                    )}
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 px-2 py-0.5 font-semibold">
                                                        <CreditCard className="w-3 h-3 shrink-0" />
                                                        {paymentLabel(offer.payment_timings)}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Mobile horizontal footer: price left + compact qty & bounded Reserve right */}
                                            <div className="sm:hidden pt-2.5 mt-1 border-t border-border flex items-end justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex items-baseline gap-1.5 flex-wrap">
                                                        {promo.percent > 0 ? (
                                                            <>
                                                                <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                                                    {formatCurrency(discountedTotal, offer.currency)}
                                                                </span>
                                                                <span className="text-[11px] line-through text-muted-foreground tabular-nums">
                                                                    {formatCurrency(total, offer.currency)}
                                                                </span>
                                                            </>
                                                        ) : (
                                                            <span className="text-base font-extrabold text-foreground tabular-nums">
                                                                {formatCurrency(total, offer.currency)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground truncate">
                                                        {qty > 1
                                                            ? `${formatCurrency(promo.percent > 0 ? discountedTotal / qty : offer.total_price, offer.currency)} × ${qty} rooms`
                                                            : 'Hotel rate for stay'}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <Select
                                                        value={String(qty)}
                                                        onValueChange={(v) => {
                                                            const n = Math.max(
                                                                1,
                                                                Math.min(maxQty, Number(v) || 1),
                                                            );
                                                            setSelectedRooms((prev) => ({
                                                                ...prev,
                                                                [key]: n,
                                                            }));
                                                        }}
                                                    >
                                                        <SelectTrigger className="h-9 w-[88px] text-xs rounded-xl">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {Array.from(
                                                                { length: maxQty },
                                                                (_, i) => i + 1,
                                                            ).map((n) => (
                                                                <SelectItem key={n} value={String(n)}>
                                                                    {n} room{n > 1 ? 's' : ''}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <Button
                                                        onClick={() =>
                                                            onBook?.({
                                                                price: total,
                                                                currency: offer.currency || 'ETB',
                                                                serviceName: `${offer.room_name} · ${offer.rate_plan_name}`,
                                                                roomQuantity: qty,
                                                                roomTypeId: offer.room_type_id,
                                                                ratePlanId: offer.rate_plan_id,
                                                            })
                                                        }
                                                        className="h-9 px-4 w-auto min-w-[84px] bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold rounded-xl shrink-0"
                                                    >
                                                        Reserve
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Desktop right price/action rail */}
                                            <div className="hidden sm:flex sm:w-44 lg:w-48 shrink-0 flex-col items-end justify-between gap-2 border-l border-border pl-4">
                                                <Select
                                                    value={String(qty)}
                                                    onValueChange={(v) => {
                                                        const n = Math.max(
                                                            1,
                                                            Math.min(maxQty, Number(v) || 1),
                                                        );
                                                        setSelectedRooms((prev) => ({
                                                            ...prev,
                                                            [key]: n,
                                                        }));
                                                    }}
                                                >
                                                    <SelectTrigger className="h-9 text-sm w-[108px] rounded-xl">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {Array.from(
                                                            { length: maxQty },
                                                            (_, i) => i + 1,
                                                        ).map((n) => (
                                                            <SelectItem key={n} value={String(n)}>
                                                                {n} room{n > 1 ? 's' : ''}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <div className="text-right">
                                                    {promo.percent > 0 ? (
                                                        <div>
                                                            <div className="text-xs line-through text-muted-foreground font-medium">
                                                                {formatCurrency(total, offer.currency)}
                                                            </div>
                                                            <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                                                                {formatCurrency(discountedTotal, offer.currency)}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="text-xl font-extrabold text-foreground">
                                                            {formatCurrency(total, offer.currency)}
                                                        </div>
                                                    )}
                                                    <div className="text-[11px] text-muted-foreground">
                                                        {qty > 1
                                                            ? `${formatCurrency(promo.percent > 0 ? discountedTotal / qty : offer.total_price, offer.currency)} × ${qty} rooms`
                                                            : 'Hotel rate for stay'}
                                                    </div>
                                                </div>
                                                <Button
                                                    onClick={() =>
                                                        onBook?.({
                                                            price: total,
                                                            currency: offer.currency || 'ETB',
                                                            serviceName: `${offer.room_name} · ${offer.rate_plan_name}`,
                                                            roomQuantity: qty,
                                                            roomTypeId: offer.room_type_id,
                                                            ratePlanId: offer.rate_plan_id,
                                                        })
                                                    }
                                                    className="h-9.5 w-full bg-brand-primary hover:bg-brand-primary/90 text-white text-sm font-bold rounded-xl"
                                                >
                                                    Reserve
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
                {RoomLightboxModal}
            </div>
        );
    }

    if (isLoading) {
        return (
            <div id="rooms" className="space-y-5 scroll-mt-28">
                <h2 className="text-2xl font-bold text-foreground tracking-tight">
                    {t('hotelDetail.availability.title')}
                </h2>
                {FiltersBar}
                <div className="flex flex-col items-center justify-center py-16 space-y-3">
                    <Loader2 className="w-8 h-8 text-brand-primary animate-spin" />
                    <p className="text-muted-foreground font-medium text-sm">
                        {t('hotelDetail.availability.checking')}
                    </p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div id="rooms" className="space-y-5 scroll-mt-28">
                <h2 className="text-2xl font-bold text-foreground tracking-tight">
                    {t('hotelDetail.availability.title')}
                </h2>
                {FiltersBar}
                <div className="bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900/50 rounded-xl p-8 text-center">
                    <p className="text-red-600 dark:text-red-400 font-medium">{error}</p>
                    <Button
                        variant="outline"
                        className="mt-4 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        onClick={() => setRetryTick((c) => c + 1)}
                    >
                        {t('common.tryAgain')}
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div id="rooms" className="space-y-5 scroll-mt-28">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-2xl font-bold text-foreground tracking-tight">
                    {t('hotelDetail.availability.title')}
                </h2>
            </div>
            <div className="text-xs text-muted-foreground">
                Partner listing  amounts shown as provided by the source. BookAddis does
                not add tax or invent a guest total.
                {effectiveFx > 0 ? (
                    <span>
                        {' '}
                        FX reference {effectiveFx.toFixed(2)} ETB/USD.
                    </span>
                ) : null}
                <Info className="w-3 h-3 inline ml-1" />
            </div>

            {FiltersBar}

            {rateOverride ? (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-950 dark:text-emerald-100 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">
                            Verified Hotel &amp; Room Rates (Cross-Checked)
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                            <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getOverrideFreshness(rateOverride.last_checked_at).status === 'stale'
                                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                    }`}
                            >
                                {getOverrideFreshness(rateOverride.last_checked_at).label}
                            </span>
                            {typeof rateOverride.drift_percent === 'number' ? (
                                <span className="inline-flex items-center rounded-full bg-white/80 dark:bg-emerald-900/40 border border-emerald-200/80 dark:border-emerald-700/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                                    Partner variance: {rateOverride.drift_percent > 0 ? '+' : ''}
                                    {rateOverride.drift_percent.toFixed(1)}%
                                </span>
                            ) : null}
                        </div>
                    </div>
                    {typeof rateOverride.verified_nightly_etb === 'number' &&
                        rateOverride.verified_nightly_etb > 0 ? (
                        <div className="text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
                            Verified starting rate:{' '}
                            <span className="font-bold tabular-nums">
                                {formatCurrency(rateOverride.verified_nightly_etb, 'ETB')}
                            </span>{' '}
                            / night (
                            <span className="font-semibold tabular-nums">
                                {formatCurrency(
                                    rateOverride.verified_nightly_etb * stayNights * Math.max(1, roomsCount),
                                    'ETB',
                                )}
                            </span>{' '}
                            for {stayNights} {stayNights === 1 ? 'night' : 'nights'},{' '}
                            {Math.max(1, roomsCount)} {Math.max(1, roomsCount) === 1 ? 'room' : 'rooms'}
                            {rateOverride.taxes_included ? ', taxes incl.' : ', taxes excl.'}).
                            {Array.isArray(rateOverride.room_overrides) && rateOverride.room_overrides.length > 0 ? (
                                <span className="ml-1 font-medium">
                                    {rateOverride.room_overrides.length} room{' '}
                                    {rateOverride.room_overrides.length === 1 ? 'tier' : 'tiers'} verified below.
                                </span>
                            ) : null}
                        </div>
                    ) : null}
                    {(() => {
                        const safeUrl = safeExternalHttpUrl(rateOverride.official_website_url);
                        return safeUrl ? (
                            <div className="text-xs">
                                Official source:{' '}
                                <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline font-medium hover:text-emerald-700 dark:hover:text-emerald-300"
                                >
                                    {safeUrl}
                                </a>
                            </div>
                        ) : null;
                    })()}
                </div>
            ) : null}

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-3 text-sm text-slate-700 dark:text-slate-200">
                Partner listing  prices shown for reference. BookAddis does not take a
                reservation for this property yet.
            </div>

            <div className="space-y-3 md:hidden">
                {rooms.length === 0 ? (
                    <div className="p-6 text-center text-muted-foreground border border-border rounded-xl">
                        {t('hotelDetail.availability.noRooms')}
                    </div>
                ) : (
                    rooms.map((block, index) => {
                        const details = roomDetails[String(block.room_id)] || {};
                        const roomName =
                            safeRoomName((block as any).room_name) ||
                            safeRoomName((block as any).name_without_policy) ||
                            safeRoomName(details?.room_name) ||
                            t('hotelDetail.availability.standardRoom');
                        const bedSummary = extractBedSummary(details);
                        const blockPricing = extractRapidApiRoomBlockPricing(block);
                        const price = blockPricing.amount;
                        const blockCurrency = blockPricing.currency;
                        const selectionKey = String(block.block_id || block.room_id || index);
                        const selectedCount = selectedRooms[selectionKey] ?? 1;
                        const totalPrice = price * selectedCount;
                        const roomMatch = matchRoomRateOverride({
                            roomId: block.room_id,
                            roomName,
                            bedConfiguration: bedSummary,
                            roomOverrides: rateOverride?.room_overrides,
                            nights: stayNights,
                            selectedRoomsCount: selectedCount,
                            etbPerUsd: effectiveFx,
                        });
                        const partnerNightly = Math.round((price / Math.max(1, stayNights)) * 100) / 100;
                        const rateLabel = (block as any).rate_label;
                        const mealplan =
                            (block as any).mealplan || (block as any).detail_mealplan;
                        const partnerPhotos = extractPartnerRoomPhotos(details, block);
                        return (
                            <div
                                key={block.block_id || index}
                                className="bg-card border border-border rounded-2xl p-3 sm:p-4 shadow-sm"
                            >
                                <div className="flex items-start gap-3">
                                    {partnerPhotos.length > 0 ? (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setLightboxRoom({
                                                    roomName,
                                                    subtitle: [bedSummary, rateLabel, mealplan].filter(Boolean).join(' · ') || undefined,
                                                    images: partnerPhotos,
                                                    initialIndex: 0,
                                                })
                                            }
                                            aria-label={`View ${roomName} photos (${partnerPhotos.length})`}
                                            className="relative w-20 h-16 shrink-0 rounded-xl overflow-hidden bg-muted border border-border"
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={partnerPhotos[0]}
                                                alt={roomName}
                                                className="w-full h-full object-cover"
                                                onError={(e) => {
                                                    e.currentTarget.src = placeholder;
                                                }}
                                            />
                                            {partnerPhotos.length > 1 ? (
                                                <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-full bg-black/70 text-white px-1.5 py-0.5 text-[9px] font-bold">
                                                    <Images className="w-2.5 h-2.5" />
                                                    {partnerPhotos.length}
                                                </span>
                                            ) : null}
                                        </button>
                                    ) : null}
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <div className="font-bold text-sm sm:text-base text-brand-primary">{roomName}</div>
                                            {roomMatch ? (
                                                <span className="rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                                                    Verified Rate
                                                </span>
                                            ) : null}
                                        </div>
                                        {(bedSummary || rateLabel || mealplan) && (
                                            <div className="mt-1 text-[11px] text-muted-foreground flex flex-wrap gap-2">
                                                {bedSummary && (
                                                    <span className="flex items-center gap-1">
                                                        <BedDouble className="w-3 h-3" />
                                                        {bedSummary}
                                                    </span>
                                                )}
                                                {rateLabel && <span>{rateLabel}</span>}
                                                {mealplan && (
                                                    <span className="flex items-center gap-1">
                                                        <UtensilsCrossed className="w-3 h-3" />
                                                        {mealplan}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="mt-2.5 pt-2.5 border-t border-border flex items-center justify-between gap-2">
                                    {roomMatch ? (
                                        <div className="text-base sm:text-lg font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                                            <div>{formatCurrency(roomMatch.stayEtb, 'ETB')}</div>
                                            <div className="text-[11px] font-medium text-muted-foreground">
                                                {formatCurrency(roomMatch.nightlyEtb, 'ETB')} / night · {stayNights} {stayNights === 1 ? 'night' : 'nights'}
                                            </div>
                                            <div className="text-[10px] font-normal text-emerald-700 dark:text-emerald-400">
                                                {roomMatch.vatAndServiceApplied
                                                    ? 'Incl. 10% service + 15% VAT'
                                                    : roomMatch.taxesIncluded
                                                        ? 'Taxes included'
                                                        : 'Plus local hotel VAT & service'}
                                                {' · '}
                                                Partner est. {formatBlockCurrencyAmount(totalPrice, blockCurrency, effectiveFx)}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="text-base sm:text-lg font-bold tabular-nums">
                                            <div>{formatBlockCurrencyAmount(totalPrice, blockCurrency, effectiveFx)}</div>
                                            <div className="text-[11px] font-medium text-muted-foreground">
                                                {formatBlockCurrencyAmount(partnerNightly, blockCurrency, effectiveFx)} / night · {stayNights} {stayNights === 1 ? 'night' : 'nights'}
                                            </div>
                                            {blockPricing.excludedAmount > 0 ? (
                                                <div className="text-[11px] font-normal text-amber-700 dark:text-amber-300">
                                                    +{' '}
                                                    {formatBlockCurrencyAmount(
                                                        blockPricing.excludedAmount * selectedCount,
                                                        blockCurrency,
                                                        effectiveFx,
                                                    )}{' '}
                                                    taxes · Est. total{' '}
                                                    {formatBlockCurrencyAmount(
                                                        totalPrice + blockPricing.excludedAmount * selectedCount,
                                                        blockCurrency,
                                                        effectiveFx,
                                                    )}
                                                </div>
                                            ) : null}
                                        </div>
                                    )}
                                    <Button
                                        disabled
                                        className="h-9 px-3.5 w-auto rounded-xl text-xs opacity-60 cursor-not-allowed shrink-0"
                                    >
                                        Check availability
                                    </Button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            <div className="hidden md:block overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-gray-50/50 dark:bg-slate-800/50 border-b border-border">
                            <th className="px-6 py-4 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                {t('hotelDetail.availability.tableAccommodation')}
                            </th>
                            <th className="px-6 py-4 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                {t('hotelDetail.availability.tablePrice')}
                            </th>
                            <th className="px-6 py-4 bg-brand-primary/5"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {rooms.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={3}
                                    className="px-6 py-12 text-center text-muted-foreground font-medium"
                                >
                                    {t('hotelDetail.availability.noRooms')}
                                </td>
                            </tr>
                        ) : (
                            rooms.map((block, index) => {
                                const details = roomDetails[String(block.room_id)] || {};
                                const roomName =
                                    safeRoomName((block as any).room_name) ||
                                    safeRoomName((block as any).name_without_policy) ||
                                    safeRoomName(details?.room_name) ||
                                    t('hotelDetail.availability.standardRoom');
                                const bedSummary = extractBedSummary(details);
                                const blockPricing = extractRapidApiRoomBlockPricing(block);
                                const price = blockPricing.amount;
                                const blockCurrency = blockPricing.currency;
                                const partnerNightly =
                                    Math.round((price / Math.max(1, stayNights)) * 100) / 100;
                                const roomMatch = matchRoomRateOverride({
                                    roomId: block.room_id,
                                    roomName,
                                    bedConfiguration: bedSummary,
                                    roomOverrides: rateOverride?.room_overrides,
                                    nights: stayNights,
                                    selectedRoomsCount: 1,
                                    etbPerUsd: effectiveFx,
                                });
                                const partnerPhotos = extractPartnerRoomPhotos(details, block);
                                return (
                                    <tr key={block.block_id || index}>
                                        <td className="px-6 py-6 align-top">
                                            <div className="flex items-start gap-3">
                                                {partnerPhotos.length > 0 ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setLightboxRoom({
                                                                roomName,
                                                                subtitle: bedSummary || undefined,
                                                                images: partnerPhotos,
                                                                initialIndex: 0,
                                                            })
                                                        }
                                                        aria-label={`View ${roomName} photos (${partnerPhotos.length})`}
                                                        className="relative w-20 h-14 shrink-0 rounded-lg overflow-hidden bg-muted border border-border hover:opacity-90 transition"
                                                    >
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={partnerPhotos[0]}
                                                            alt={roomName}
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                e.currentTarget.src = placeholder;
                                                            }}
                                                        />
                                                        {partnerPhotos.length > 1 ? (
                                                            <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-full bg-black/70 text-white px-1.5 py-0.5 text-[9px] font-bold">
                                                                <Images className="w-2.5 h-2.5" />
                                                                {partnerPhotos.length}
                                                            </span>
                                                        ) : null}
                                                    </button>
                                                ) : null}
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <div className="font-bold text-brand-primary">
                                                            {roomName}
                                                        </div>
                                                        {roomMatch ? (
                                                            <span className="rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                                                                Verified Official Rate
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                    {bedSummary ? (
                                                        <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                                            <BedDouble className="w-3.5 h-3.5" />
                                                            {bedSummary}
                                                        </div>
                                                    ) : null}
                                                    {(block as any).bundle_extras?.highlighted_text && (
                                                        <div className="mt-1 flex items-center gap-1 text-[11px] text-green-700">
                                                            <Sparkles className="w-3 h-3" />
                                                            {(block as any).bundle_extras.highlighted_text}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-6 font-bold">
                                            {roomMatch ? (
                                                <div className="space-y-0.5">
                                                    <div className="text-emerald-800 dark:text-emerald-300 tabular-nums">
                                                        {formatCurrency(roomMatch.stayEtb, 'ETB')}
                                                    </div>
                                                    <div className="text-xs font-medium text-muted-foreground tabular-nums">
                                                        {formatCurrency(roomMatch.nightlyEtb, 'ETB')} / night · {stayNights}{' '}
                                                        {stayNights === 1 ? 'night' : 'nights'}
                                                    </div>
                                                    <div className="text-[11px] font-normal text-emerald-700 dark:text-emerald-400">
                                                        {roomMatch.vatAndServiceApplied
                                                            ? 'Incl. 10% service + 15% VAT'
                                                            : roomMatch.taxesIncluded
                                                                ? 'Taxes included'
                                                                : 'Plus local VAT & service'}
                                                        {' · '}Partner est.{' '}
                                                        {formatBlockCurrencyAmount(price, blockCurrency, effectiveFx)}
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="space-y-0.5">
                                                    <div className="tabular-nums">
                                                        {formatBlockCurrencyAmount(price, blockCurrency, effectiveFx)}
                                                    </div>
                                                    <div className="text-xs font-medium text-muted-foreground tabular-nums">
                                                        {formatBlockCurrencyAmount(partnerNightly, blockCurrency, effectiveFx)} / night · {stayNights}{' '}
                                                        {stayNights === 1 ? 'night' : 'nights'}
                                                    </div>
                                                    {blockPricing.excludedAmount > 0 ? (
                                                        <div className="text-[11px] font-normal text-amber-700 dark:text-amber-300 mt-1">
                                                            +{' '}
                                                            {formatBlockCurrencyAmount(
                                                                blockPricing.excludedAmount,
                                                                blockCurrency,
                                                                effectiveFx,
                                                            )}{' '}
                                                            taxes · Est. total{' '}
                                                            {formatBlockCurrencyAmount(
                                                                price + blockPricing.excludedAmount,
                                                                blockCurrency,
                                                                effectiveFx,
                                                            )}
                                                        </div>
                                                    ) : null}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-6 py-6">
                                            <Button
                                                disabled
                                                className="w-full opacity-60 cursor-not-allowed"
                                            >
                                                Check availability
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
            {RoomLightboxModal}
        </div>
    );
};
